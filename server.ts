import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';

import {
  DEFAULT_PLANS,
  SUPPORTED_CURRENCIES,
  hasTierAccess,
  isSupportedCurrency,
  type PlanDefinition,
  type SubscriptionTier,
} from './shared/plans.ts';
import {
  WORKOUT_PROGRAMMES,
  summarizeProgramme,
} from './shared/programmes.ts';
import {
  buildCsvReport,
  buildReportSummary,
  buildUserReport,
  buildWeeklyLeaderboard,
  claimOwnerPasscode,
  getOwnerAuthStatus,
  issueOwnerSession,
  recordEvent,
  recordUpgradeInterest,
  revokeOwnerSession,
  updateLeaderboardProfile,
  updateOperatingCosts,
  verifyOwnerPasscode,
  verifyOwnerSession,
  type TrackedEventType,
} from './server/analyticsStore.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.join(__dirname, 'dist');
const port = Number(process.env.PORT) || 3000;

const COACH_MODEL = 'gemini-helium';
const FREE_YEAR_ACCESS = process.env.STAYFIT_FREE_YEAR_ACCESS !== 'false';
const FREE_YEAR_DAILY_COACH_LIMIT = 100;

// Server-side entitlement store (never trusts client-supplied tier values).
// In production, back this with a persistent database updated only by verified payment webhooks.
const userTiers = new Map<string, SubscriptionTier>();
const dailyCoachUsage = new Map<string, number>();

const VALID_TIERS: SubscriptionTier[] = ['free', 'starter', 'plus', 'elite'];

function isValidPlanDefinition(item: unknown): item is PlanDefinition {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const p = item as Record<string, unknown>;
  return (
    typeof p.id === 'string' &&
    VALID_TIERS.includes(p.id as SubscriptionTier) &&
    typeof p.name === 'string' &&
    typeof p.dailyCoachMessages === 'number' &&
    Number.isFinite(p.dailyCoachMessages) &&
    p.dailyCoachMessages > 0 &&
    Boolean(p.provisionalPricing) &&
    typeof p.provisionalPricing === 'object' &&
    !Array.isArray(p.provisionalPricing) &&
    Boolean(p.entitlements) &&
    typeof p.entitlements === 'object' &&
    Array.isArray(p.features)
  );
}

function loadPlansConfig(): PlanDefinition[] {
  const raw = process.env.STAYFIT_PLANS_JSON;
  if (!raw || !raw.trim()) return DEFAULT_PLANS;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_PLANS;
    const valid = parsed.filter(isValidPlanDefinition);
    return valid.length > 0 ? valid : DEFAULT_PLANS;
  } catch {
    return DEFAULT_PLANS;
  }
}

const ACTIVE_PLANS = loadPlansConfig();

function getPlan(tier: SubscriptionTier): PlanDefinition {
  return ACTIVE_PLANS.find(p => p.id === tier) || ACTIVE_PLANS[0] || DEFAULT_PLANS[0];
}

function getCallerId(req: Request): string {
  const headerVal = req.headers['x-stayfit-user'];
  const raw = typeof headerVal === 'string' ? headerVal : '';
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || 'local-user';
}

function getUserTier(userId: string): SubscriptionTier {
  if (FREE_YEAR_ACCESS) return 'elite';
  return userTiers.get(userId) || 'free';
}

function todayKey(userId: string): string {
  const date = new Date().toISOString().slice(0, 10);
  return `${userId}:${date}`;
}

function getCoachQuota(userId: string) {
  const tier = getUserTier(userId);
  const plan = getPlan(tier);
  const used = dailyCoachUsage.get(todayKey(userId)) || 0;
  const limit = FREE_YEAR_ACCESS ? FREE_YEAR_DAILY_COACH_LIMIT : plan.dailyCoachMessages;
  return {
    tier,
    used,
    limit,
    remaining: Math.max(0, limit - used),
  };
}

function consumeCoachQuota(userId: string) {
  const quota = getCoachQuota(userId);
  if (quota.used >= quota.limit) {
    return { allowed: false, quota };
  }
  const key = todayKey(userId);
  dailyCoachUsage.set(key, quota.used + 1);
  return {
    allowed: true,
    quota: {
      ...quota,
      used: quota.used + 1,
      remaining: Math.max(0, quota.limit - (quota.used + 1)),
    },
  };
}

function refundCoachQuota(userId: string) {
  const key = todayKey(userId);
  const current = dailyCoachUsage.get(key) || 0;
  if (current > 0) dailyCoachUsage.set(key, current - 1);
}

function isBillingConfigured(): boolean {
  return Boolean(
    (process.env.STRIPE_SECRET_KEY && process.env.STRIPE_SECRET_KEY.trim()) ||
      (process.env.PAYSTACK_SECRET_KEY && process.env.PAYSTACK_SECRET_KEY.trim())
  );
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    const err = new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    ) as Error & { status?: number };
    err.status = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cleanStr(value: unknown, maxLen = 120): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function buildCoachSystemInstruction(context: Record<string, unknown>): string {
  const profile = isObject(context.profile) ? context.profile : {};
  const weather = isObject(context.weather) ? context.weather : null;
  const logs = Array.isArray(context.logs) ? context.logs.slice(0, 15) : [];
  const routine = Array.isArray(context.routine) ? context.routine.slice(0, 12) : [];
  const completed = Array.isArray(context.completedExercises)
    ? context.completedExercises.filter((x): x is string => typeof x === 'string').slice(0, 20)
    : [];
  const water =
    typeof context.water === 'number' && Number.isFinite(context.water) && context.water >= 0
      ? Math.round(context.water)
      : 0;

  const liveCity = weather ? cleanStr(weather.city, 100) : '';
  const profileSummary = [
    cleanStr(profile.name) ? `Name: ${cleanStr(profile.name)}` : 'Name: Not provided yet',
    liveCity
      ? `Current location (live weather): ${liveCity}`
      : cleanStr(profile.city)
        ? `Home city (fallback): ${cleanStr(profile.city)}`
        : '',
    cleanStr(profile.goal) ? `Main goal: ${cleanStr(profile.goal)}` : '',
    cleanStr(profile.level) ? `Experience level: ${cleanStr(profile.level)}` : '',
    cleanStr(profile.days) ? `Training days per week: ${cleanStr(profile.days)}` : '',
    cleanStr(profile.minutes) ? `Preferred session length: ${cleanStr(profile.minutes)} min` : '',
    cleanStr(profile.focus) ? `Training focus: ${cleanStr(profile.focus)}` : '',
    cleanStr(profile.age) ? `Age: ${cleanStr(profile.age)}` : '',
    cleanStr(profile.height) ? `Height: ${cleanStr(profile.height)} cm` : '',
    cleanStr(profile.weight) ? `Weight: ${cleanStr(profile.weight)} kg` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const unit = cleanStr(profile.units, 8) || 'cm';
  const measurements = [
    ['Waist', profile.waist],
    ['Chest', profile.chest],
    ['Left arm', profile.leftArm],
    ['Right arm', profile.rightArm],
    ['Left thigh', profile.leftThigh],
    ['Right thigh', profile.rightThigh],
  ]
    .filter(([, val]) => cleanStr(val, 24).length > 0)
    .map(([label, val]) => `${label}: ${cleanStr(val, 24)} ${unit}`);

  const weatherSummary = weather
    ? `${cleanStr(weather.city) || 'Local area'}: ${
        typeof weather.temperature === 'number' ? Math.round(weather.temperature) + '°C' : 'n/a'
      } (feels like ${
        typeof weather.apparentTemperature === 'number'
          ? Math.round(weather.apparentTemperature) + '°C'
          : 'n/a'
      }), humidity ${
        typeof weather.humidity === 'number' ? weather.humidity + '%' : 'n/a'
      }, ${cleanStr(weather.label) || 'current conditions'}`
    : 'No local weather loaded yet.';

  const logLines = logs
    .map(item => {
      if (!isObject(item)) return '';
      const date = cleanStr(item.date, 32).slice(0, 10);
      return `- [${cleanStr(item.kind, 24)}] ${cleanStr(item.label, 80)}: ${cleanStr(item.value, 80)}${date ? ` (${date})` : ''}`;
    })
    .filter(Boolean);

  const routineLines = routine
    .map(item => {
      if (!isObject(item)) return '';
      const id = cleanStr(item.id, 40);
      const name = cleanStr(item.name, 80);
      const prescription = cleanStr(item.prescription, 40);
      if (!name) return '';
      const status = id && completed.includes(id) ? 'done' : 'remaining';
      return `- ${name} (${prescription}) — ${status}`;
    })
    .filter(Boolean);

  const memory = isObject(context.memory) ? context.memory : null;
  const vibe = memory ? cleanStr(memory.vibe, 24) || 'balanced' : 'balanced';
  const roastRaw = memory && typeof memory.roastLevel === 'number' ? Math.round(memory.roastLevel) : 0;
  const roastLevel = Math.max(0, Math.min(3, roastRaw));
  const brevity = memory ? cleanStr(memory.brevity, 24) || 'balanced' : 'balanced';
  const emojiLevel = memory ? cleanStr(memory.emojiLevel, 24) || 'light' : 'light';
  const customStyleNote = memory ? cleanStr(memory.customStyleNote, 400) : '';
  const personaSummary = memory ? cleanStr(memory.personaSummary, 400) : '';
  const learnedTraits =
    memory && Array.isArray(memory.learnedTraits)
      ? memory.learnedTraits.filter((x): x is string => typeof x === 'string').slice(0, 8)
      : [];
  const likedTraits =
    memory && Array.isArray(memory.likedTraits)
      ? memory.likedTraits.filter((x): x is string => typeof x === 'string').slice(0, 6)
      : [];
  const dislikedTraits =
    memory && Array.isArray(memory.dislikedTraits)
      ? memory.dislikedTraits.filter((x): x is string => typeof x === 'string').slice(0, 6)
      : [];
  const avgLen =
    memory && typeof memory.avgUserMsgLength === 'number' ? Math.round(memory.avgUserMsgLength) : 0;
  const totalMsgs =
    memory && typeof memory.totalMessages === 'number' ? Math.round(memory.totalMessages) : 0;
  const topicsAsked =
    memory && isObject(memory.topicsAsked)
      ? Object.entries(memory.topicsAsked)
          .filter(([, count]) => typeof count === 'number' && count > 0)
          .sort((a, b) => Number(b[1]) - Number(a[1]))
          .slice(0, 5)
          .map(([topic, count]) => `${topic} (${count})`)
          .join(', ')
      : '';

  const vibeInstructions: Record<string, string> = {
    supportive:
      'Tone: Warm, calm, genuinely encouraging, reassuring, and zero sarcasm or teasing.',
    balanced:
      'Tone: Straight-talking, practical, respectful, concise, and lightly motivating.',
    witty:
      'Tone: Playful, clever, upbeat, and funny — sprinkle in light teasing and memorable one-liners.',
    sarcastic:
      'Tone: Sharply sarcastic, dryly hilarious, and playfully teasing — like a witty best-friend gym coach who keeps the user laughing while holding them accountable.',
  };

  const roastInstructions: Record<number, string> = {
    0: 'Roast level 0/3 (OFF): Do not tease or roast at all.',
    1: 'Roast level 1/3 (Gentle tease): Slip in one light playful jab about excuses, warm-ups, or couch gravity.',
    2: 'Roast level 2/3 (Cheeky banter): Use snappy sarcastic banter and comedic light roasting tied to their habits, skipped routines, or procrastination — always affectionate and motivating.',
    3: 'Roast level 3/3 (Full playful roast): Go bold with sharp, hilarious, self-aware gym-buddy roasting and dry sarcasm during banter, while still delivering genuinely useful, accurate coaching advice.',
  };

  const brevityInstructions: Record<string, string> = {
    punchy: 'Length: Keep replies very short and snappy (2–4 concise lines or tight bullets, under ~85 words unless asked for more).',
    balanced: 'Length: Keep replies clear and conversational (short paragraphs or 2–5 bullets, typically under ~150 words unless asked for a detailed plan).',
    detailed: 'Length: Give thorough, structured explanations with clear steps and reasoning while staying well-organized.',
  };

  const emojiInstructions: Record<string, string> = {
    none: 'Emojis: Do NOT use any emojis.',
    light: 'Emojis: Use at most 0–2 subtle emojis when they fit naturally.',
    expressive: 'Emojis: Use expressive emojis naturally to enhance humor and energy.',
  };

  return [
    'You are Stay Fit, a deeply personal home-fitness and general wellness coach who adapts over time to each user’s unique personality, humor, and chatting pattern.',
    'Tailor every answer directly to the user profile, training routine progress, logged history, hydration check-in, local weather, and learned persona below.',
    '',
    'PERSONALIZED VOICE & LEARNED PREFERENCES:',
    vibeInstructions[vibe] || vibeInstructions.balanced,
    roastInstructions[roastLevel] || roastInstructions[0],
    brevityInstructions[brevity] || brevityInstructions.balanced,
    emojiInstructions[emojiLevel] || emojiInstructions.light,
    customStyleNote ? `User’s custom style note: "${customStyleNote}"` : '',
    personaSummary ? `Learned persona summary: ${personaSummary}` : '',
    learnedTraits.length > 0 ? `Learned chatting traits: ${learnedTraits.join(' | ')}` : '',
    likedTraits.length > 0 ? `What landed well before: ${likedTraits.join(' | ')}` : '',
    dislikedTraits.length > 0 ? `Avoid repeating (missed before): ${dislikedTraits.join(' | ')}` : '',
    totalMsgs > 0
      ? `Observed chat pattern: ${totalMsgs} messages sent, avg message length ${avgLen} chars${topicsAsked ? `, frequent topics: ${topicsAsked}` : ''}. Match the user’s conversational energy and pacing.`
      : '',
    '',
    'Communication style:',
    '- Sound genuinely human, personal, and tailored — never sound like a generic template.',
    '- Use simple formatting (**bold** sparingly for emphasis, `- ` for bullets).',
    '- Reference the user’s actual name, goal, experience level, session length, completed exercises, recent logs, or weather naturally when relevant.',
    '- Ask a brief, personality-matched follow-up question when it genuinely helps tailor the next step.',
    '',
    'Home-workout-first rule (STRICT):',
    '- Stay Fit is a 100% zero-equipment home workout platform.',
    '- NEVER recommend gym memberships, dumbbells, barbells, resistance bands, gym machines, treadmills, stationary bicycles, or specialized fitness equipment.',
    '- Only recommend bodyweight movements and ordinary available floor space. Household objects (like a sturdy chair, wall, or towel) may only be mentioned as optional alternatives, never requirements.',
    '- Adapt progressions to the user’s level (Beginner, Intermediate, Advanced) safely.',
    '',
    'Safety rules (STRICT — always override humor/roasting):',
    '- NEVER roast, mock, or joke about body weight, body shape, appearance, injuries, pain, dizziness, medical symptoms, eating habits, or mental health.',
    '- NEVER diagnose conditions or claim to be a doctor, physiotherapist, or clinician.',
    '- Do not prescribe fixed/rigid fluid volumes; advise drinking to thirst and adjusting for heat, humidity, and activity.',
    '- Mention heat precautions (cooler time, indoor option, reduced intensity, extra rest) when temperature or humidity is high.',
    '- If the user mentions pain, dizziness, chest discomfort, shortness of breath, injury, unusual fatigue, or feeling genuinely distressed, IMMEDIATELY drop all sarcasm/roasting and respond with calm, caring, serious guidance prioritizing stopping exercise and seeking appropriate medical advice.',
    '',
    'USER PROFILE:',
    profileSummary,
    measurements.length > 0 ? `Measurements:\n${measurements.join(', ')}` : 'Measurements: None recorded',
    '',
    `LOCAL WEATHER:\n${weatherSummary}`,
    '',
    `HYDRATION LOGGED TODAY: ${water} ml (informational only; advise drinking to thirst)`,
    '',
    `TODAY'S ROUTINE (${completed.length} of ${routineLines.length || 6} complete):`,
    routineLines.length > 0 ? routineLines.join('\n') : 'No routine details sent.',
    '',
    'RECENT PROGRESS & WORKOUT LOGS:',
    logLines.length > 0 ? logLines.join('\n') : 'No logs recorded yet.',
  ]
    .filter(line => line !== '')
    .join('\n');
}

function formatErrorResponse(err: unknown): { status: number; message: string } {
  const e = err as { status?: number; statusCode?: number; message?: string };
  const rawMessage = typeof e?.message === 'string' ? e.message : 'Unable to reach your coach right now.';
  const status = typeof e?.status === 'number' ? e.status : typeof e?.statusCode === 'number' ? e.statusCode : 500;

  if (status === 503 && rawMessage.includes('GEMINI_API_KEY')) {
    return { status: 503, message: rawMessage };
  }
  if (status === 401 || status === 403 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(rawMessage)) {
    return {
      status: status === 401 ? 401 : 403,
      message: 'Your Gemini API key could not be verified. Please check your key in Settings > Secrets.',
    };
  }
  if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMessage)) {
    return {
      status: 429,
      message: 'Your coach is momentarily busy (rate limit reached). Please wait a few seconds and try again.',
    };
  }
  return {
    status: status >= 400 && status < 600 ? status : 502,
    message: 'Your coach could not respond right now. Please try again.',
  };
}

function buildConversationInput(
  history: unknown,
  currentMessage: string
): Array<{ type: 'user_input' | 'model_output'; content: Array<{ type: 'text'; text: string }> }> {
  const items: Array<{
    type: 'user_input' | 'model_output';
    content: Array<{ type: 'text'; text: string }>;
  }> = [];

  if (Array.isArray(history)) {
    const recent = history.slice(-16);
    for (const turn of recent) {
      if (!isObject(turn)) continue;
      const role = turn.role;
      const text = cleanStr(turn.text, 3000);
      if (!text) continue;
      if (role === 'user') {
        items.push({ type: 'user_input', content: [{ type: 'text', text }] });
      } else if (role === 'model') {
        items.push({ type: 'model_output', content: [{ type: 'text', text }] });
      }
    }
  }

  items.push({ type: 'user_input', content: [{ type: 'text', text: currentMessage }] });
  return items;
}

const app = express();
app.use(express.json({ limit: '1mb' }));

app.post('/api/coach/chat', async (req: Request, res: Response) => {
  const body = isObject(req.body) ? req.body : null;
  if (!body) {
    res.status(400).json({ error: 'Invalid chat request.' });
    return;
  }

  const message = cleanStr(body.message, 2000);
  if (!message) {
    res.status(400).json({ error: 'Please type a message for your coach.' });
    return;
  }

  const callerId = getCallerId(req);
  const currentQuota = getCoachQuota(callerId);
  if (currentQuota.used >= currentQuota.limit) {
    res.status(429).json({
      error: `Daily AI coaching limit reached for your ${currentQuota.tier} plan (${currentQuota.limit}/day). Try again tomorrow or explore membership tiers.`,
      quota: currentQuota,
    });
    return;
  }

  let ai: GoogleGenAI;
  try {
    ai = getGeminiClient();
  } catch (err) {
    const info = formatErrorResponse(err);
    res.status(info.status).json({ error: info.message });
    return;
  }

  const consumption = consumeCoachQuota(callerId);
  if (!consumption.allowed) {
    res.status(429).json({
      error: `Daily AI coaching limit reached for your ${consumption.quota.tier} plan (${consumption.quota.limit}/day).`,
      quota: consumption.quota,
    });
    return;
  }

  const systemInstruction = buildCoachSystemInstruction(body);
  const input = buildConversationInput(body.history, message);

  let clientClosed = false;
  req.on('close', () => {
    clientClosed = true;
  });

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const sendEvent = (payload: Record<string, unknown>) => {
    if (clientClosed || res.writableEnded) return;
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const stream = await ai.interactions.create({
      model: COACH_MODEL,
      input,
      system_instruction: systemInstruction,
      generation_config: { thinking_level: 'low' },
      stream: true,
      store: false,
    });

    let emittedAny = false;
    for await (const event of stream) {
      if (clientClosed) break;
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        emittedAny = true;
        sendEvent({ type: 'delta', text: event.delta.text });
      }
    }

    if (!clientClosed) {
      if (!emittedAny) {
        refundCoachQuota(callerId);
        sendEvent({
          type: 'error',
          message: 'Your coach returned an empty response. Please try asking again.',
        });
      } else {
        const weatherObj = isObject(body.weather) ? body.weather : null;
        recordEvent({
          userId: callerId,
          type: 'coach_message',
          city: weatherObj ? cleanStr(weatherObj.city, 80) : undefined,
        });
        sendEvent({ type: 'done', quota: consumption.quota });
      }
    }
  } catch (err) {
    refundCoachQuota(callerId);
    const info = formatErrorResponse(err);
    sendEvent({ type: 'error', message: info.message });
  } finally {
    if (!res.writableEnded) {
      res.end();
    }
  }
});

app.post('/api/coach', async (req: Request, res: Response) => {
  const body = isObject(req.body) ? req.body : {};
  const callerId = getCallerId(req);
  const currentQuota = getCoachQuota(callerId);
  if (currentQuota.used >= currentQuota.limit) {
    res.status(429).json({
      error: `Daily AI coaching limit reached for your ${currentQuota.tier} plan (${currentQuota.limit}/day). Try again tomorrow or explore membership tiers.`,
      quota: currentQuota,
    });
    return;
  }

  let ai: GoogleGenAI;
  try {
    ai = getGeminiClient();
  } catch (err) {
    const info = formatErrorResponse(err);
    res.status(info.status).json({ error: info.message });
    return;
  }

  const consumption = consumeCoachQuota(callerId);
  if (!consumption.allowed) {
    res.status(429).json({
      error: `Daily AI coaching limit reached for your ${consumption.quota.tier} plan (${consumption.quota.limit}/day).`,
      quota: consumption.quota,
    });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: COACH_MODEL,
      input:
        'Give me a practical daily coaching note under 120 words tailored to my profile, routine progress, recent logs, and local weather.',
      system_instruction: buildCoachSystemInstruction(body),
      generation_config: { thinking_level: 'low' },
      store: false,
    });
    const advice = interaction.output_text?.trim();
    if (!advice) {
      refundCoachQuota(callerId);
      res.status(502).json({ error: 'Your coach returned an empty response. Please try again.' });
      return;
    }
    const weatherObj = isObject(body.weather) ? body.weather : null;
    recordEvent({
      userId: callerId,
      type: 'coach_message',
      city: weatherObj ? cleanStr(weatherObj.city, 80) : undefined,
    });
    res.json({ advice, quota: consumption.quota });
  } catch (err) {
    refundCoachQuota(callerId);
    const info = formatErrorResponse(err);
    res.status(info.status).json({ error: info.message });
  }
});

app.post('/api/coach/learn', async (req: Request, res: Response) => {
  const body = isObject(req.body) ? req.body : {};
  const messages = Array.isArray(body.messages) ? body.messages.slice(-20) : [];
  const memory = isObject(body.memory) ? body.memory : {};

  if (messages.length < 2) {
    res.status(400).json({ error: 'Not enough conversation history to learn from yet.' });
    return;
  }

  let ai: GoogleGenAI;
  try {
    ai = getGeminiClient();
  } catch (err) {
    const info = formatErrorResponse(err);
    res.status(info.status).json({ error: info.message });
    return;
  }

  const transcript = messages
    .map(m => {
      if (!isObject(m)) return '';
      const role = m.role === 'user' ? 'User' : 'Coach';
      const text = cleanStr(m.text, 500);
      return text ? `${role}: ${text}` : '';
    })
    .filter(Boolean)
    .join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: COACH_MODEL,
      system_instruction:
        'You analyze fitness-coaching chat patterns to personalize the coach’s future tone, humor, brevity, and style for this specific user. Be observant and conservative — keep traits concrete and accurate to what the user actually expressed or liked/disliked.',
      input: JSON.stringify({
        currentMemory: {
          vibe: cleanStr(memory.vibe, 24),
          roastLevel: typeof memory.roastLevel === 'number' ? memory.roastLevel : 0,
          brevity: cleanStr(memory.brevity, 24),
          emojiLevel: cleanStr(memory.emojiLevel, 24),
          customStyleNote: cleanStr(memory.customStyleNote, 300),
          likedTraits: Array.isArray(memory.likedTraits) ? memory.likedTraits.slice(0, 6) : [],
          dislikedTraits: Array.isArray(memory.dislikedTraits) ? memory.dislikedTraits.slice(0, 6) : [],
        },
        recentTranscript: transcript,
      }),
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            personaSummary: {
              type: 'string',
              description: '1 short sentence describing the ideal coaching voice for this user.',
            },
            learnedTraits: {
              type: 'array',
              items: { type: 'string' },
              description: '3 to 6 short observed chatting traits or preferences (max 8 words each).',
            },
            suggestedVibe: {
              type: 'string',
              enum: ['supportive', 'balanced', 'witty', 'sarcastic'],
            },
            suggestedRoastLevel: {
              type: 'integer',
              minimum: 0,
              maximum: 3,
            },
            suggestedBrevity: {
              type: 'string',
              enum: ['punchy', 'balanced', 'detailed'],
            },
            suggestedEmojiLevel: {
              type: 'string',
              enum: ['none', 'light', 'expressive'],
            },
          },
          required: [
            'personaSummary',
            'learnedTraits',
            'suggestedVibe',
            'suggestedRoastLevel',
            'suggestedBrevity',
            'suggestedEmojiLevel',
          ],
        },
      },
      store: false,
    });

    const raw = interaction.output_text?.trim() || '{}';
    const parsed = JSON.parse(raw);
    recordEvent({ userId: getCallerId(req), type: 'coach_style_updated' });
    res.json(parsed);
  } catch (err) {
    const info = formatErrorResponse(err);
    res.status(info.status).json({ error: info.message });
  }
});

app.post('/api/coach/nudge', async (req: Request, res: Response) => {
  const body = isObject(req.body) ? req.body : {};
  let ai: GoogleGenAI;
  try {
    ai = getGeminiClient();
  } catch (err) {
    const info = formatErrorResponse(err);
    res.status(info.status).json({ error: info.message });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: COACH_MODEL,
      system_instruction:
        buildCoachSystemInstruction(body) +
        '\n\nGenerate fresh, witty/tailored micro-copy for the app UI (sidebar pep note, overview coach card, notification reminder, chat welcome greeting, and 4 clickable chat starter prompts). Match the user’s exact vibe, roast level, emoji preference, and brevity. Never mock body weight, appearance, pain, or health.',
      input:
        'Generate personalized Stay Fit prompts, sidebar pep note, overview card headline, notification reminder, and chat greeting reflecting my current progress and style.',
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            pepTitle: {
              type: 'string',
              description: 'Very short 2-line sidebar motto (3–6 words total).',
            },
            pepBody: {
              type: 'string',
              description: '1 short punchy sentence under the sidebar motto (max 14 words).',
            },
            overviewHeadline: {
              type: 'string',
              description: 'Short catchy headline for the Overview coach card (4–8 words).',
            },
            overviewSubtext: {
              type: 'string',
              description: '1 short sentence inviting the user to open live chat (max 18 words).',
            },
            notificationTitle: {
              type: 'string',
              description: 'Short notification title in the user’s preferred tone (max 9 words).',
            },
            notificationBody: {
              type: 'string',
              description: 'Short notification body referencing their routine or weather (max 16 words).',
            },
            chatGreeting: {
              type: 'string',
              description: 'Short personal opening greeting when opening the chat drawer (max 28 words).',
            },
            quickPrompts: {
              type: 'array',
              items: { type: 'string' },
              description: 'Exactly 4 short, clickable starter questions written in the user’s style (max 11 words each).',
            },
          },
          required: [
            'pepTitle',
            'pepBody',
            'overviewHeadline',
            'overviewSubtext',
            'notificationTitle',
            'notificationBody',
            'chatGreeting',
            'quickPrompts',
          ],
        },
      },
      store: false,
    });

    const raw = interaction.output_text?.trim() || '{}';
    const parsed = JSON.parse(raw);
    res.json({ ...parsed, source: 'ai' });
  } catch (err) {
    const info = formatErrorResponse(err);
    res.status(info.status).json({ error: info.message });
  }
});

// Configurable membership plans & multi-currency provisional pricing
app.get('/api/plans', (req: Request, res: Response) => {
  const rawCurrency =
    typeof req.query.currency === 'string'
      ? req.query.currency.toUpperCase()
      : 'USD';
  const currency = isSupportedCurrency(rawCurrency) ? rawCurrency : 'USD';
  res.json({
    currency,
    pricingStatus: 'provisional',
    billingConfigured: isBillingConfigured(),
    supportedCurrencies: SUPPORTED_CURRENCIES,
    plans: ACTIVE_PLANS.map(plan => ({
      id: plan.id,
      name: plan.name,
      tagline: plan.tagline,
      badge: plan.badge,
      dailyCoachMessages: plan.dailyCoachMessages,
      maxProgrammesLabel: plan.maxProgrammesLabel,
      features: plan.features,
      entitlements: plan.entitlements,
      price: plan.provisionalPricing[currency] || plan.provisionalPricing.USD,
      currency,
    })),
  });
});

// Server-enforced entitlement snapshot (cannot be overridden by client payload)
app.get('/api/entitlements', (req: Request, res: Response) => {
  const callerId = getCallerId(req);
  const tier = getUserTier(callerId);
  const plan = getPlan(tier);
  const quota = getCoachQuota(callerId);
  const unlockedProgrammeIds = WORKOUT_PROGRAMMES.filter(p =>
    hasTierAccess(tier, p.requiredTier)
  ).map(p => p.id);

  res.json({
    tier,
    planName: FREE_YEAR_ACCESS ? 'Free Access Year (All Features)' : plan.name,
    freeYearAccess: FREE_YEAR_ACCESS,
    entitlements: plan.entitlements,
    coachQuota: quota,
    unlockedProgrammeIds,
    billingConfigured: isBillingConfigured(),
  });
});

// Programme catalogue summary (exercise prescriptions withheld for locked tiers)
app.get('/api/programmes', (req: Request, res: Response) => {
  const callerId = getCallerId(req);
  const tier = getUserTier(callerId);
  const category =
    typeof req.query.category === 'string' ? req.query.category.trim() : '';

  const filtered = category
    ? WORKOUT_PROGRAMMES.filter(
        p => p.category.toLowerCase() === category.toLowerCase()
      )
    : WORKOUT_PROGRAMMES;

  res.json({
    currentTier: tier,
    programmes: filtered.map(p =>
      summarizeProgramme(p, !hasTierAccess(tier, p.requiredTier))
    ),
  });
});

// Protected full programme detail — enforces tier access on the backend
app.get('/api/programmes/:id', (req: Request, res: Response) => {
  const callerId = getCallerId(req);
  const tier = getUserTier(callerId);
  const id = cleanStr(String(req.params.id || ''), 48);
  const programme = WORKOUT_PROGRAMMES.find(p => p.id === id);

  if (!programme) {
    res.status(404).json({ error: 'Workout programme not found.' });
    return;
  }

  if (!hasTierAccess(tier, programme.requiredTier)) {
    res.status(403).json({
      error: `This programme requires the ${programme.requiredTier.charAt(0).toUpperCase() + programme.requiredTier.slice(1)} plan or higher.`,
      requiredTier: programme.requiredTier,
      currentTier: tier,
    });
    return;
  }

  res.json({ programme, currentTier: tier });
});

// Honest billing route — paid memberships are paused during Free Access Year
app.post('/api/billing/checkout', (req: Request, res: Response) => {
  const body = isObject(req.body) ? req.body : {};
  const tier = cleanStr(body.tier, 24);
  const rawCurrency = cleanStr(body.currency, 8).toUpperCase();
  const interval = body.interval === 'annual' ? 'annual' : 'monthly';
  const currency = isSupportedCurrency(rawCurrency) ? rawCurrency : 'USD';

  if (FREE_YEAR_ACCESS) {
    res.json({
      freeYearAccess: true,
      message:
        'Stay Fit is currently free for everyone — all workouts, live weather guidance, progress analytics, and AI coaching are unlocked with no payment required.',
      requested: { tier, currency, interval },
    });
    return;
  }

  if (!['starter', 'plus', 'elite'].includes(tier)) {
    res.status(400).json({ error: 'Please select a valid paid membership tier.' });
    return;
  }

  if (!isBillingConfigured()) {
    res.status(501).json({
      error:
        'Live checkout is not connected yet. Pricing shown is provisional and configurable — connect a payment provider (such as Stripe or Paystack) with verified server webhooks before accepting real payments.',
      requested: { tier, currency, interval },
    });
    return;
  }

  res.status(501).json({
    error:
      'A payment key is detected, but checkout session and verified webhook handlers must be finalized for your chosen provider before charging users.',
    requested: { tier, currency, interval },
  });
});

// =====================================================
// Usage Tracking & Owner Growth Reporting Routes
// =====================================================
const CLIENT_ALLOWED_EVENTS = new Set<TrackedEventType>([
  'app_open',
  'workout_started',
  'workout_completed',
  'exercise_completed',
  'progress_logged',
  'step_goal_completed',
  'challenge_completed',
  'upgrade_interest_clicked',
]);

app.post('/api/analytics/event', (req: Request, res: Response) => {
  const body = isObject(req.body) ? req.body : {};
  const type = cleanStr(body.type, 40) as TrackedEventType;
  if (!CLIENT_ALLOWED_EVENTS.has(type)) {
    res.status(400).json({ error: 'Invalid event type.' });
    return;
  }
  const callerId = getCallerId(req);
  recordEvent({
    userId: callerId,
    type,
    programmeId: cleanStr(body.programmeId, 48) || undefined,
    programmeTitle: cleanStr(body.programmeTitle, 80) || undefined,
    level: cleanStr(body.level, 24) || undefined,
    city: cleanStr(body.city, 80) || undefined,
  });
  res.json({ ok: true });
});

app.post('/api/analytics/upgrade-interest', (req: Request, res: Response) => {
  const body = isObject(req.body) ? req.body : {};
  const rawTier = cleanStr(body.preferredTier, 24).toLowerCase();
  const preferredTier = (
    ['starter', 'plus', 'elite', 'unsure'].includes(rawTier) ? rawTier : 'unsure'
  ) as 'starter' | 'plus' | 'elite' | 'unsure';
  const willingnessToPay = cleanStr(body.willingnessToPay, 40) || 'Unsure';
  const rawCurrency = cleanStr(body.currency, 8).toUpperCase();
  const currency = isSupportedCurrency(rawCurrency) ? rawCurrency : 'USD';
  const rawEmail = cleanStr(body.email, 120);
  const email =
    rawEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail : undefined;
  const note = cleanStr(body.note, 300) || undefined;

  recordUpgradeInterest({
    userId: getCallerId(req),
    preferredTier,
    willingnessToPay,
    currency,
    email,
    note,
  });
  res.status(201).json({
    saved: true,
    message: 'Thanks! Your feedback helps shape Stay Fit after the free-access year.',
  });
});

app.get('/api/reports/status', (_req: Request, res: Response) => {
  res.json(getOwnerAuthStatus());
});

app.post('/api/reports/claim', (req: Request, res: Response) => {
  const body = isObject(req.body) ? req.body : {};
  const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
  const result = claimOwnerPasscode(passcode);
  if (!result.ok) {
    res.status(409).json({ error: result.error });
    return;
  }
  res.status(201).json({ token: result.token });
});

app.post('/api/reports/login', (req: Request, res: Response) => {
  const body = isObject(req.body) ? req.body : {};
  const passcode = typeof body.passcode === 'string' ? body.passcode.trim() : '';
  if (!passcode) {
    res.status(400).json({ error: 'Please enter the owner report passcode.' });
    return;
  }
  if (!verifyOwnerPasscode(passcode)) {
    res.status(401).json({ error: 'Incorrect owner passcode.' });
    return;
  }
  res.json({ token: issueOwnerSession() });
});

app.post('/api/reports/logout', (req: Request, res: Response) => {
  revokeOwnerSession(req.headers.authorization);
  res.json({ ok: true });
});

function requireOwnerReportAuth(req: Request, res: Response): boolean {
  if (!verifyOwnerSession(req.headers.authorization)) {
    res.status(401).json({ error: 'Owner sign-in required to view usage reports.' });
    return false;
  }
  return true;
}

app.get('/api/reports/summary', (req: Request, res: Response) => {
  if (!requireOwnerReportAuth(req, res)) return;
  res.json(buildReportSummary());
});

app.put('/api/reports/costs', (req: Request, res: Response) => {
  if (!requireOwnerReportAuth(req, res)) return;
  const body = isObject(req.body) ? req.body : {};
  const updated = updateOperatingCosts({
    hostingMonthlyUsd: typeof body.hostingMonthlyUsd === 'number' ? body.hostingMonthlyUsd : undefined,
    aiMonthlyBaseUsd: typeof body.aiMonthlyBaseUsd === 'number' ? body.aiMonthlyBaseUsd : undefined,
    otherMonthlyUsd: typeof body.otherMonthlyUsd === 'number' ? body.otherMonthlyUsd : undefined,
    perCoachMessageUsd: typeof body.perCoachMessageUsd === 'number' ? body.perCoachMessageUsd : undefined,
  });
  res.json({ costs: updated, summary: buildReportSummary() });
});

app.get('/api/reports/export', (req: Request, res: Response) => {
  if (!requireOwnerReportAuth(req, res)) return;
  const format = typeof req.query.format === 'string' ? req.query.format.toLowerCase() : 'csv';
  const dateStamp = new Date().toISOString().slice(0, 10);

  if (format === 'json') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="stayfit-usage-report-${dateStamp}.json"`
    );
    res.send(JSON.stringify(buildReportSummary(), null, 2));
    return;
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="stayfit-usage-report-${dateStamp}.csv"`
  );
  res.send('\uFEFF' + buildCsvReport());
});

// =====================================================
// Weekly Leaderboard & Personal User Report Routes
// =====================================================
app.get('/api/leaderboard/weekly', (req: Request, res: Response) => {
  res.json(buildWeeklyLeaderboard(getCallerId(req)));
});

app.put('/api/leaderboard/profile', (req: Request, res: Response) => {
  const body = isObject(req.body) ? req.body : {};
  const displayName =
    typeof body.displayName === 'string' ? body.displayName : undefined;
  const visible =
    typeof body.visible === 'boolean' ? body.visible : undefined;
  const updated = updateLeaderboardProfile({
    userId: getCallerId(req),
    displayName,
    visible,
  });
  res.json({ saved: true, ...updated });
});

app.get('/api/me/report', (req: Request, res: Response) => {
  res.json(buildUserReport(getCallerId(req)));
});

const hasBuiltApp = fs.existsSync(path.join(distDir, 'index.html'));
const useViteMiddleware = process.env.NODE_ENV === 'development' || !hasBuiltApp;

if (useViteMiddleware) {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: {
      middlewareMode: true,
      hmr: false,
      ws: false,
    },
    appType: 'spa',
  });
  app.use(vite.middlewares);
} else {
  app.use(
    express.static(distDir, {
      setHeaders(res, filePath) {
        const lower = filePath.toLowerCase();
        if (
          lower.endsWith('index.html') ||
          lower.endsWith('sw.js') ||
          lower.endsWith('registersw.js') ||
          lower.endsWith('manifest.webmanifest')
        ) {
          res.setHeader(
            'Cache-Control',
            'no-cache, no-store, must-revalidate'
          );
          res.setHeader('Pragma', 'no-cache');
          res.setHeader('Expires', '0');
        }
        if (lower.endsWith('.webmanifest')) {
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        }
      },
    })
  );
  app.use((req: Request, res: Response) => {
    if (req.path.startsWith('/api/')) {
      res.status(404).json({ error: 'API route not found.' });
      return;
    }
    if (req.path.startsWith('/assets/')) {
      res.status(404).type('text/plain').send('Asset not found');
      return;
    }
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(port, '0.0.0.0', () => {
  console.log(`Stay Fit server listening on http://0.0.0.0:${port}`);
});
