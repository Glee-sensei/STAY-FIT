import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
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
  SESSION_COOKIE_NAME,
  SPOTIFY_API_BASE,
  SPOTIFY_AUTHORIZE_URL,
  SPOTIFY_SCOPES,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteSpotifySession,
  exchangeSpotifyCode,
  fetchSpotifyProfile,
  getRedirectUri,
  getSpotifyClientId,
  getSpotifyClientSecret,
  getSpotifySession,
  getValidSpotifyAccessToken,
  isAllowedRequestOrigin,
  isSpotifyConfigured,
  isValidSpotifyUri,
  renderOAuthCallbackHtml,
  saveSpotifySession,
} from './server/spotifyOAuth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.join(__dirname, 'dist');
const port = Number(process.env.PORT) || 3000;

const COACH_MODEL = 'gemini-helium';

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
  const limit = plan.dailyCoachMessages;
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

  const profileSummary = [
    cleanStr(profile.name) ? `Name: ${cleanStr(profile.name)}` : 'Name: Not provided yet',
    cleanStr(profile.city) ? `City: ${cleanStr(profile.city)}` : '',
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
// Required so Express emits Secure cookies behind the TLS-terminating Nginx proxy.
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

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
    planName: plan.name,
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

// Honest billing route — never fakes payment success or grants unpaid tiers
app.post('/api/billing/checkout', (req: Request, res: Response) => {
  const body = isObject(req.body) ? req.body : {};
  const tier = cleanStr(body.tier, 24);
  const rawCurrency = cleanStr(body.currency, 8).toUpperCase();
  const interval = body.interval === 'annual' ? 'annual' : 'monthly';

  if (!['starter', 'plus', 'elite'].includes(tier)) {
    res.status(400).json({ error: 'Please select a valid paid membership tier.' });
    return;
  }
  const currency = isSupportedCurrency(rawCurrency) ? rawCurrency : 'USD';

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

// --- Spotify OAuth 2.0 + In-App Playback Controller ---
const SPOTIFY_SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const SPOTIFY_STATE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

function requireSpotifyOrigin(req: Request, res: Response): boolean {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return false;
  }
  return true;
}

async function requireSpotifyToken(
  req: Request,
  res: Response
): Promise<{ accessToken: string; sessionId: string; product: string } | null> {
  const sessionId =
    typeof req.cookies?.[SESSION_COOKIE_NAME] === 'string'
      ? req.cookies[SESSION_COOKIE_NAME]
      : undefined;
  const result = await getValidSpotifyAccessToken(sessionId);
  if (!result || !sessionId) {
    res.status(401).json({ error: 'Connect your Spotify account to control playback.' });
    return null;
  }
  return {
    accessToken: result.accessToken,
    sessionId,
    product: result.session.user.product,
  };
}

async function callSpotifyApi(
  accessToken: string,
  apiPath: string,
  init: RequestInit = {}
): Promise<globalThis.Response> {
  return fetch(`${SPOTIFY_API_BASE}${apiPath}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });
}

function sendSpotifyError(res: Response, status: number, fallback: string): void {
  if (status === 401) {
    res.status(401).json({ error: 'Your Spotify session expired. Please reconnect.' });
    return;
  }
  if (status === 403) {
    res.status(403).json({
      error:
        'Spotify requires a Premium account for direct in-app playback control. You can still use previews below.',
      reason: 'PREMIUM_REQUIRED',
    });
    return;
  }
  if (status === 404) {
    res.status(404).json({
      error:
        'No active Spotify device found. Open the Stay Fit Web Player or start Spotify on your phone/laptop first.',
      reason: 'NO_ACTIVE_DEVICE',
    });
    return;
  }
  if (status === 429) {
    res.status(429).json({
      error: 'Spotify is rate-limiting requests right now. Wait a moment and try again.',
    });
    return;
  }
  res.status(status >= 400 && status < 600 ? status : 500).json({ error: fallback });
}

app.get('/api/spotify/auth/url', (_req: Request, res: Response) => {
  const clientId = getSpotifyClientId();
  const clientSecret = getSpotifyClientSecret();
  if (!clientId || !clientSecret) {
    res.status(500).json({
      error:
        'SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET are not configured in Settings > Secrets yet.',
      redirectUri: getRedirectUri('/auth/callback'),
    });
    return;
  }

  const { state, nonce, codeChallenge } = createOAuthState();
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...SPOTIFY_STATE_COOKIE_OPTIONS,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: getRedirectUri('/auth/callback'),
    scope: SPOTIFY_SCOPES,
    state,
    code_challenge_method: 'S256',
    code_challenge: codeChallenge,
    show_dialog: 'true',
  });

  res.json({ url: `${SPOTIFY_AUTHORIZE_URL}?${params.toString()}` });
});

app.get(['/auth/callback', '/auth/callback/'], async (req: Request, res: Response) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce =
    typeof req.cookies?.[STATE_COOKIE_NAME] === 'string'
      ? req.cookies[STATE_COOKIE_NAME]
      : undefined;

  res.clearCookie(STATE_COOKIE_NAME, SPOTIFY_STATE_COOKIE_OPTIONS);

  const verified = !error && code ? consumeOAuthState(state, stateNonce) : null;
  if (!verified || !code) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(false, error || 'Invalid or expired Spotify authorization state.'));
    return;
  }

  try {
    const tokens = await exchangeSpotifyCode(code, verified.codeVerifier);
    const user = await fetchSpotifyProfile(tokens.accessToken);
    const sessionId = crypto.randomBytes(32).toString('hex');

    saveSpotifySession(sessionId, {
      ...tokens,
      user,
    });

    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...SPOTIFY_SESSION_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.status(200).type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('Spotify OAuth callback error:', err);
    // Avoid 502/503/504 so AI Studio's proxy does not intercept callback HTML with warmup.html.
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml(false, 'Could not complete Spotify sign-in. Please try again.'));
  }
});

app.get('/api/spotify/status', (req: Request, res: Response) => {
  const sessionId =
    typeof req.cookies?.[SESSION_COOKIE_NAME] === 'string'
      ? req.cookies[SESSION_COOKIE_NAME]
      : undefined;
  const session = getSpotifySession(sessionId);
  res.json({
    configured: isSpotifyConfigured(),
    connected: Boolean(session),
    redirectUri: getRedirectUri('/auth/callback'),
    user: session
      ? {
          displayName: session.user.displayName,
          product: session.user.product,
          imageUrl: session.user.imageUrl,
        }
      : null,
  });
});

app.post('/api/spotify/logout', (req: Request, res: Response) => {
  if (!requireSpotifyOrigin(req, res)) return;
  const sessionId =
    typeof req.cookies?.[SESSION_COOKIE_NAME] === 'string'
      ? req.cookies[SESSION_COOKIE_NAME]
      : undefined;
  deleteSpotifySession(sessionId);
  res.clearCookie(SESSION_COOKIE_NAME, SPOTIFY_SESSION_COOKIE_OPTIONS);
  res.json({ ok: true });
});

// Returns a short-lived Spotify access token ONLY for the official Web Playback SDK (Premium users).
// Kept strictly in client memory — never persisted in localStorage.
app.post('/api/spotify/sdk-token', async (req: Request, res: Response) => {
  if (!requireSpotifyOrigin(req, res)) return;
  const authInfo = await requireSpotifyToken(req, res);
  if (!authInfo) return;
  if (authInfo.product !== 'premium') {
    res.status(403).json({
      error: 'In-browser Spotify playback requires Spotify Premium.',
      reason: 'PREMIUM_REQUIRED',
    });
    return;
  }
  const session = getSpotifySession(authInfo.sessionId);
  res.json({
    accessToken: authInfo.accessToken,
    expiresAt: session?.tokenExpiresAt || Date.now() + 30 * 60 * 1000,
  });
});

app.get('/api/spotify/player/state', async (req: Request, res: Response) => {
  const authInfo = await requireSpotifyToken(req, res);
  if (!authInfo) return;
  try {
    const resp = await callSpotifyApi(authInfo.accessToken, '/me/player');
    if (resp.status === 204) {
      res.json({ active: false });
      return;
    }
    if (!resp.ok) {
      sendSpotifyError(res, resp.status, 'Could not read current Spotify playback.');
      return;
    }
    const data = (await resp.json()) as {
      is_playing?: boolean;
      progress_ms?: number;
      shuffle_state?: boolean;
      repeat_state?: string;
      context?: { uri?: string } | null;
      device?: {
        id?: string;
        name?: string;
        type?: string;
        volume_percent?: number;
        is_active?: boolean;
      };
      item?: {
        id?: string;
        name?: string;
        uri?: string;
        duration_ms?: number;
        artists?: Array<{ name?: string }>;
        album?: { name?: string; images?: Array<{ url?: string }> };
      } | null;
    };
    const imgUrl =
      data.item?.album?.images?.[0]?.url &&
      /^https:\/\//i.test(data.item.album.images[0].url)
        ? data.item.album.images[0].url
        : null;
    res.json({
      active: true,
      isPlaying: Boolean(data.is_playing),
      progressMs: typeof data.progress_ms === 'number' ? data.progress_ms : 0,
      durationMs: typeof data.item?.duration_ms === 'number' ? data.item.duration_ms : 0,
      shuffleState: Boolean(data.shuffle_state),
      repeatState:
        data.repeat_state === 'track' || data.repeat_state === 'context'
          ? data.repeat_state
          : 'off',
      contextUri: data.context?.uri || null,
      device: data.device
        ? {
            id: data.device.id || '',
            name: data.device.name || 'Spotify Device',
            type: data.device.type || 'Speaker',
            volumePercent:
              typeof data.device.volume_percent === 'number'
                ? data.device.volume_percent
                : 70,
            isActive: Boolean(data.device.is_active),
          }
        : null,
      track: data.item
        ? {
            id: data.item.id || '',
            name: data.item.name || 'Unknown Track',
            artists: (data.item.artists || [])
              .map(a => a.name)
              .filter(Boolean)
              .join(', '),
            album: data.item.album?.name || '',
            imageUrl: imgUrl,
            uri: data.item.uri || '',
          }
        : null,
    });
  } catch {
    res.status(500).json({ error: 'Unable to reach Spotify playback service.' });
  }
});

app.get('/api/spotify/devices', async (req: Request, res: Response) => {
  const authInfo = await requireSpotifyToken(req, res);
  if (!authInfo) return;
  try {
    const resp = await callSpotifyApi(authInfo.accessToken, '/me/player/devices');
    if (!resp.ok) {
      sendSpotifyError(res, resp.status, 'Could not load Spotify devices.');
      return;
    }
    const data = (await resp.json()) as {
      devices?: Array<{
        id?: string;
        name?: string;
        type?: string;
        is_active?: boolean;
        volume_percent?: number;
      }>;
    };
    res.json({
      devices: (data.devices || [])
        .filter(d => typeof d.id === 'string' && d.id.length > 0)
        .map(d => ({
          id: d.id as string,
          name: d.name || 'Spotify Device',
          type: d.type || 'Speaker',
          isActive: Boolean(d.is_active),
          volumePercent:
            typeof d.volume_percent === 'number' ? d.volume_percent : 70,
        })),
    });
  } catch {
    res.status(500).json({ error: 'Unable to load Spotify devices.' });
  }
});

app.get('/api/spotify/playlists', async (req: Request, res: Response) => {
  const authInfo = await requireSpotifyToken(req, res);
  if (!authInfo) return;
  try {
    const resp = await callSpotifyApi(
      authInfo.accessToken,
      '/me/playlists?limit=15'
    );
    if (!resp.ok) {
      sendSpotifyError(res, resp.status, 'Could not load your Spotify playlists.');
      return;
    }
    const data = (await resp.json()) as {
      items?: Array<{
        id?: string;
        name?: string;
        uri?: string;
        tracks?: { total?: number };
        images?: Array<{ url?: string }>;
        owner?: { display_name?: string };
      }>;
    };
    res.json({
      playlists: (data.items || [])
        .filter(p => p && typeof p.id === 'string' && isValidSpotifyUri(p.uri))
        .map(p => ({
          id: p.id as string,
          name: p.name || 'Untitled Playlist',
          uri: p.uri as string,
          trackCount: typeof p.tracks?.total === 'number' ? p.tracks.total : 0,
          owner: p.owner?.display_name || 'Spotify',
          imageUrl:
            Array.isArray(p.images) &&
            p.images[0]?.url &&
            /^https:\/\//i.test(p.images[0].url)
              ? p.images[0].url
              : null,
        })),
    });
  } catch {
    res.status(500).json({ error: 'Unable to load your Spotify playlists.' });
  }
});

app.put('/api/spotify/player/play', async (req: Request, res: Response) => {
  if (!requireSpotifyOrigin(req, res)) return;
  const authInfo = await requireSpotifyToken(req, res);
  if (!authInfo) return;
  const body = isObject(req.body) ? req.body : {};
  const deviceId = cleanStr(body.deviceId, 80);
  const query = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : '';

  const payload: Record<string, unknown> = {};
  if (body.contextUri !== undefined) {
    if (!isValidSpotifyUri(body.contextUri)) {
      res.status(400).json({ error: 'Invalid Spotify playlist or album URI.' });
      return;
    }
    payload['context_uri'] = body.contextUri.trim();
  }
  if (typeof body.positionMs === 'number' && Number.isFinite(body.positionMs) && body.positionMs >= 0) {
    payload['position_ms'] = Math.round(body.positionMs);
  }

  try {
    const resp = await callSpotifyApi(authInfo.accessToken, `/me/player/play${query}`, {
      method: 'PUT',
      body: Object.keys(payload).length > 0 ? JSON.stringify(payload) : undefined,
    });
    if (resp.status === 204 || resp.ok) {
      res.json({ ok: true });
      return;
    }
    sendSpotifyError(res, resp.status, 'Could not start Spotify playback.');
  } catch {
    res.status(500).json({ error: 'Unable to start Spotify playback.' });
  }
});

app.put('/api/spotify/player/pause', async (req: Request, res: Response) => {
  if (!requireSpotifyOrigin(req, res)) return;
  const authInfo = await requireSpotifyToken(req, res);
  if (!authInfo) return;
  const body = isObject(req.body) ? req.body : {};
  const deviceId = cleanStr(body.deviceId, 80);
  const query = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : '';
  try {
    const resp = await callSpotifyApi(authInfo.accessToken, `/me/player/pause${query}`, {
      method: 'PUT',
    });
    if (resp.status === 204 || resp.ok) {
      res.json({ ok: true });
      return;
    }
    sendSpotifyError(res, resp.status, 'Could not pause Spotify playback.');
  } catch {
    res.status(500).json({ error: 'Unable to pause Spotify playback.' });
  }
});

app.post('/api/spotify/player/next', async (req: Request, res: Response) => {
  if (!requireSpotifyOrigin(req, res)) return;
  const authInfo = await requireSpotifyToken(req, res);
  if (!authInfo) return;
  try {
    const resp = await callSpotifyApi(authInfo.accessToken, '/me/player/next', {
      method: 'POST',
    });
    if (resp.status === 204 || resp.ok) {
      res.json({ ok: true });
      return;
    }
    sendSpotifyError(res, resp.status, 'Could not skip to next track.');
  } catch {
    res.status(500).json({ error: 'Unable to skip to next track.' });
  }
});

app.post('/api/spotify/player/previous', async (req: Request, res: Response) => {
  if (!requireSpotifyOrigin(req, res)) return;
  const authInfo = await requireSpotifyToken(req, res);
  if (!authInfo) return;
  try {
    const resp = await callSpotifyApi(authInfo.accessToken, '/me/player/previous', {
      method: 'POST',
    });
    if (resp.status === 204 || resp.ok) {
      res.json({ ok: true });
      return;
    }
    sendSpotifyError(res, resp.status, 'Could not return to previous track.');
  } catch {
    res.status(500).json({ error: 'Unable to return to previous track.' });
  }
});

app.put('/api/spotify/player/seek', async (req: Request, res: Response) => {
  if (!requireSpotifyOrigin(req, res)) return;
  const authInfo = await requireSpotifyToken(req, res);
  if (!authInfo) return;
  const body = isObject(req.body) ? req.body : {};
  const pos = body.positionMs;
  if (typeof pos !== 'number' || !Number.isFinite(pos) || pos < 0) {
    res.status(400).json({ error: 'Invalid seek position.' });
    return;
  }
  try {
    const resp = await callSpotifyApi(
      authInfo.accessToken,
      `/me/player/seek?position_ms=${Math.round(pos)}`,
      { method: 'PUT' }
    );
    if (resp.status === 204 || resp.ok) {
      res.json({ ok: true });
      return;
    }
    sendSpotifyError(res, resp.status, 'Could not seek track.');
  } catch {
    res.status(500).json({ error: 'Unable to seek track.' });
  }
});

app.put('/api/spotify/player/volume', async (req: Request, res: Response) => {
  if (!requireSpotifyOrigin(req, res)) return;
  const authInfo = await requireSpotifyToken(req, res);
  if (!authInfo) return;
  const body = isObject(req.body) ? req.body : {};
  const vol = body.volumePercent;
  if (typeof vol !== 'number' || !Number.isFinite(vol)) {
    res.status(400).json({ error: 'Invalid volume level.' });
    return;
  }
  const clamped = Math.max(0, Math.min(100, Math.round(vol)));
  try {
    const resp = await callSpotifyApi(
      authInfo.accessToken,
      `/me/player/volume?volume_percent=${clamped}`,
      { method: 'PUT' }
    );
    if (resp.status === 204 || resp.ok) {
      res.json({ ok: true, volumePercent: clamped });
      return;
    }
    sendSpotifyError(res, resp.status, 'Could not change volume.');
  } catch {
    res.status(500).json({ error: 'Unable to change volume.' });
  }
});

app.put('/api/spotify/player/shuffle', async (req: Request, res: Response) => {
  if (!requireSpotifyOrigin(req, res)) return;
  const authInfo = await requireSpotifyToken(req, res);
  if (!authInfo) return;
  const body = isObject(req.body) ? req.body : {};
  if (typeof body.state !== 'boolean') {
    res.status(400).json({ error: 'Shuffle state must be true or false.' });
    return;
  }
  try {
    const resp = await callSpotifyApi(
      authInfo.accessToken,
      `/me/player/shuffle?state=${body.state ? 'true' : 'false'}`,
      { method: 'PUT' }
    );
    if (resp.status === 204 || resp.ok) {
      res.json({ ok: true, shuffleState: body.state });
      return;
    }
    sendSpotifyError(res, resp.status, 'Could not update shuffle mode.');
  } catch {
    res.status(500).json({ error: 'Unable to update shuffle mode.' });
  }
});

app.put('/api/spotify/player/repeat', async (req: Request, res: Response) => {
  if (!requireSpotifyOrigin(req, res)) return;
  const authInfo = await requireSpotifyToken(req, res);
  if (!authInfo) return;
  const body = isObject(req.body) ? req.body : {};
  const mode = body.state;
  if (mode !== 'off' && mode !== 'context' && mode !== 'track') {
    res.status(400).json({ error: 'Invalid repeat mode.' });
    return;
  }
  try {
    const resp = await callSpotifyApi(
      authInfo.accessToken,
      `/me/player/repeat?state=${encodeURIComponent(mode)}`,
      { method: 'PUT' }
    );
    if (resp.status === 204 || resp.ok) {
      res.json({ ok: true, repeatState: mode });
      return;
    }
    sendSpotifyError(res, resp.status, 'Could not update repeat mode.');
  } catch {
    res.status(500).json({ error: 'Unable to update repeat mode.' });
  }
});

app.put('/api/spotify/player/transfer', async (req: Request, res: Response) => {
  if (!requireSpotifyOrigin(req, res)) return;
  const authInfo = await requireSpotifyToken(req, res);
  if (!authInfo) return;
  const body = isObject(req.body) ? req.body : {};
  const deviceId = cleanStr(body.deviceId, 80);
  if (!deviceId) {
    res.status(400).json({ error: 'Please select a valid Spotify device.' });
    return;
  }
  const play = Boolean(body.play);
  try {
    const resp = await callSpotifyApi(authInfo.accessToken, '/me/player', {
      method: 'PUT',
      body: JSON.stringify({ device_ids: [deviceId], play }),
    });
    if (resp.status === 204 || resp.ok) {
      res.json({ ok: true });
      return;
    }
    sendSpotifyError(res, resp.status, 'Could not switch Spotify playback device.');
  } catch {
    res.status(500).json({ error: 'Unable to switch Spotify playback device.' });
  }
});

const hasBuiltApp = fs.existsSync(path.join(distDir, 'index.html'));
const useViteMiddleware = process.env.NODE_ENV === 'development' || !hasBuiltApp;

if (useViteMiddleware) {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa',
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static(distDir));
  app.use((req: Request, res: Response) => {
    if (req.path.startsWith('/api/')) {
      res.status(404).json({ error: 'API route not found.' });
      return;
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(port, '0.0.0.0', () => {
  console.log(`Stay Fit server listening on http://0.0.0.0:${port}`);
});
