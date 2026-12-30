export type CoachVibe = 'supportive' | 'balanced' | 'witty' | 'sarcastic';
export type CoachBrevity = 'punchy' | 'balanced' | 'detailed';
export type CoachEmojiLevel = 'none' | 'light' | 'expressive';
export type CoachFeedbackTag =
  | 'spot_on'
  | 'too_harsh'
  | 'too_soft'
  | 'too_long'
  | 'too_short'
  | 'not_funny';

export interface CoachMemory {
  vibe: CoachVibe;
  roastLevel: 0 | 1 | 2 | 3;
  brevity: CoachBrevity;
  emojiLevel: CoachEmojiLevel;
  autoLearn: boolean;
  customStyleNote: string;
  personaSummary: string;
  learnedTraits: string[];
  likedTraits: string[];
  dislikedTraits: string[];
  topicsAsked: Record<string, number>;
  totalMessages: number;
  avgUserMsgLength: number;
  positiveCount: number;
  negativeCount: number;
  lastUpdated: string;
}

export interface CoachNudge {
  pepTitle: string;
  pepBody: string;
  overviewHeadline: string;
  overviewSubtext: string;
  notificationTitle: string;
  notificationBody: string;
  chatGreeting: string;
  quickPrompts: string[];
  source: 'local' | 'ai';
}

export const VIBE_OPTIONS: Array<{
  id: CoachVibe;
  label: string;
  short: string;
  desc: string;
}> = [
  {
    id: 'supportive',
    label: 'Warm & supportive',
    short: 'Supportive',
    desc: 'Calm encouragement, zero roasting',
  },
  {
    id: 'balanced',
    label: 'Straight-talking',
    short: 'Direct',
    desc: 'Practical, honest, no fluff',
  },
  {
    id: 'witty',
    label: 'Playful & witty',
    short: 'Witty',
    desc: 'Light humor and cheeky nudges',
  },
  {
    id: 'sarcastic',
    label: 'Sarcastic & roast',
    short: 'Sarcastic',
    desc: 'Dry jokes & motivating banter',
  },
];

export const ROAST_LABELS: Record<0 | 1 | 2 | 3, string> = {
  0: 'Off',
  1: 'Gentle tease',
  2: 'Cheeky banter',
  3: 'Full roast',
};

export const BREVITY_OPTIONS: Array<{ id: CoachBrevity; label: string }> = [
  { id: 'punchy', label: 'Punchy' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'detailed', label: 'Detailed' },
];

export const EMOJI_OPTIONS: Array<{ id: CoachEmojiLevel; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'light', label: 'Light' },
  { id: 'expressive', label: 'Expressive' },
];

export function createDefaultMemory(): CoachMemory {
  return {
    vibe: 'balanced',
    roastLevel: 0,
    brevity: 'balanced',
    emojiLevel: 'light',
    autoLearn: true,
    customStyleNote: '',
    personaSummary: '',
    learnedTraits: [],
    likedTraits: [],
    dislikedTraits: [],
    topicsAsked: {},
    totalMessages: 0,
    avgUserMsgLength: 0,
    positiveCount: 0,
    negativeCount: 0,
    lastUpdated: new Date().toISOString(),
  };
}

function memoryKey(userId: string): string {
  const safe = (userId || 'local-user').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `stayfit_coach_memory_${safe}`;
}

function nudgeKey(userId: string): string {
  const safe = (userId || 'local-user').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `stayfit_coach_nudge_${safe}`;
}

export function loadCoachMemory(userId: string): CoachMemory {
  try {
    const raw = window.localStorage.getItem(memoryKey(userId));
    if (!raw) return createDefaultMemory();
    const parsed = JSON.parse(raw) as Partial<CoachMemory>;
    const defaults = createDefaultMemory();
    const roast =
      parsed.roastLevel === 0 ||
      parsed.roastLevel === 1 ||
      parsed.roastLevel === 2 ||
      parsed.roastLevel === 3
        ? parsed.roastLevel
        : defaults.roastLevel;
    return {
      ...defaults,
      ...parsed,
      roastLevel: roast,
      learnedTraits: Array.isArray(parsed.learnedTraits)
        ? parsed.learnedTraits.filter(x => typeof x === 'string').slice(0, 8)
        : [],
      likedTraits: Array.isArray(parsed.likedTraits)
        ? parsed.likedTraits.filter(x => typeof x === 'string').slice(0, 6)
        : [],
      dislikedTraits: Array.isArray(parsed.dislikedTraits)
        ? parsed.dislikedTraits.filter(x => typeof x === 'string').slice(0, 6)
        : [],
      topicsAsked:
        parsed.topicsAsked && typeof parsed.topicsAsked === 'object'
          ? parsed.topicsAsked
          : {},
    };
  } catch {
    return createDefaultMemory();
  }
}

export function saveCoachMemory(userId: string, memory: CoachMemory): void {
  try {
    window.localStorage.setItem(memoryKey(userId), JSON.stringify(memory));
  } catch {
    // Ignore storage errors.
  }
}

export function loadCachedNudge(userId: string): CoachNudge | null {
  try {
    const raw = window.localStorage.getItem(nudgeKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CoachNudge;
    if (
      !parsed ||
      typeof parsed.pepTitle !== 'string' ||
      !Array.isArray(parsed.quickPrompts)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveCachedNudge(userId: string, nudge: CoachNudge): void {
  try {
    window.localStorage.setItem(nudgeKey(userId), JSON.stringify(nudge));
  } catch {
    // Ignore storage errors.
  }
}

function addUnique(list: string[], item: string, max = 8): string[] {
  const trimmed = item.trim();
  if (!trimmed) return list;
  const filtered = list.filter(x => x.toLowerCase() !== trimmed.toLowerCase());
  return [trimmed, ...filtered].slice(0, max);
}

const TOPIC_PATTERNS: Array<[string, RegExp]> = [
  ['form', /\b(squat|push[- ]?up|bridge|dead ?bug|form|posture|rep|set|muscle)\b/i],
  ['workouts', /\b(workout|routine|plan|session|train|exercise|warm[- ]?up|cool[- ]?down)\b/i],
  ['weather', /\b(hot|heat|weather|humid|rain|cold|outdoor|sweat|sun)\b/i],
  ['hydration', /\b(water|hydrat|drink|thirst|electrolyte)\b/i],
  ['recovery', /\b(sleep|rest|sore|recover|stretch|tired|fatigue|pelvic)\b/i],
  ['progress', /\b(weight|waist|chest|arm|thigh|measure|progress|strength|streak)\b/i],
  ['motivation', /\b(lazy|skip|motiv|procrastinat|excuse|bored|consistency|habit)\b/i],
];

/**
 * Lightweight instant pattern detector that updates user chat metrics and
 * explicit style requests immediately after sending a message.
 */
export function observeUserMessage(
  memory: CoachMemory,
  text: string
): { memory: CoachMemory; adaptedNote: string | null } {
  const clean = text.trim();
  if (!clean) return { memory, adaptedNote: null };

  const nextTotal = memory.totalMessages + 1;
  const prevAvg = memory.avgUserMsgLength || clean.length;
  const nextAvg = Math.round(
    (prevAvg * Math.min(memory.totalMessages, 12) + clean.length) /
      (Math.min(memory.totalMessages, 12) + 1)
  );

  const topicsAsked = { ...memory.topicsAsked };
  for (const [topic, regex] of TOPIC_PATTERNS) {
    if (regex.test(clean)) {
      topicsAsked[topic] = (topicsAsked[topic] || 0) + 1;
    }
  }

  let vibe = memory.vibe;
  let roastLevel = memory.roastLevel;
  let brevity = memory.brevity;
  let emojiLevel = memory.emojiLevel;
  let learnedTraits = [...memory.learnedTraits];
  let adaptedNote: string | null = null;

  if (memory.autoLearn) {
    const lower = clean.toLowerCase();

    if (/\b(roast|sarcastic|sarcasm|banter|savag|tease me|be funny)\b/.test(lower)) {
      vibe = 'sarcastic';
      roastLevel = Math.max(roastLevel, 2) as 0 | 1 | 2 | 3;
      learnedTraits = addUnique(learnedTraits, 'Enjoys sarcastic humor & light roasting');
      adaptedNote = 'Got it — dialing up sarcastic banter';
    } else if (/\b(witty|funny|joke|humor|humour|playful)\b/.test(lower) && vibe !== 'sarcastic') {
      vibe = 'witty';
      roastLevel = Math.max(roastLevel, 1) as 0 | 1 | 2 | 3;
      learnedTraits = addUnique(learnedTraits, 'Likes witty, playful coaching');
      adaptedNote = 'Noted — keeping things witty & playful';
    } else if (/\b(stop roasting|no roast|be gentle|softer|kinder|more supportive|no jokes)\b/.test(lower)) {
      vibe = 'supportive';
      roastLevel = 0;
      learnedTraits = addUnique(learnedTraits, 'Prefers warm, gentle encouragement');
      adaptedNote = 'Switched to warm & supportive mode';
    } else if (/\b(more direct|straight|no fluff|tough love)\b/.test(lower)) {
      vibe = 'balanced';
      learnedTraits = addUnique(learnedTraits, 'Prefers direct, no-fluff coaching');
      adaptedNote = 'Noted — keeping feedback straight to the point';
    }

    if (/\b(keep it short|shorter|brief|tldr|tl;dr|quick answer|bullet points)\b/.test(lower)) {
      brevity = 'punchy';
      learnedTraits = addUnique(learnedTraits, 'Prefers short, punchy replies');
      adaptedNote = adaptedNote || 'Noted — keeping replies short & punchy';
    } else if (/\b(more detail|explain more|break it down|in depth)\b/.test(lower)) {
      brevity = 'detailed';
      learnedTraits = addUnique(learnedTraits, 'Likes thorough explanations');
      adaptedNote = adaptedNote || 'Noted — giving more detailed breakdowns';
    }

    if (/\b(no emoji|stop using emoji|without emoji)\b/.test(lower)) {
      emojiLevel = 'none';
      learnedTraits = addUnique(learnedTraits, 'Prefers clean text without emojis');
      adaptedNote = adaptedNote || 'Got it — dropping emojis';
    }

    if (nextTotal >= 4 && nextAvg < 42 && brevity === 'balanced') {
      learnedTraits = addUnique(learnedTraits, 'Sends short, rapid-fire messages');
    } else if (nextTotal >= 4 && nextAvg > 140) {
      learnedTraits = addUnique(learnedTraits, 'Shares detailed context when chatting');
    }
  }

  return {
    memory: {
      ...memory,
      vibe,
      roastLevel,
      brevity,
      emojiLevel,
      topicsAsked,
      totalMessages: nextTotal,
      avgUserMsgLength: nextAvg,
      learnedTraits,
      lastUpdated: new Date().toISOString(),
    },
    adaptedNote,
  };
}

export function applyFeedback(
  memory: CoachMemory,
  rating: 'up' | 'down',
  tag?: CoachFeedbackTag
): { memory: CoachMemory; adaptedNote: string } {
  let vibe = memory.vibe;
  let roastLevel = memory.roastLevel;
  let brevity = memory.brevity;
  let likedTraits = [...memory.likedTraits];
  let dislikedTraits = [...memory.dislikedTraits];
  let learnedTraits = [...memory.learnedTraits];
  let adaptedNote =
    rating === 'up'
      ? 'Coach noted you liked that tone'
      : 'Coach noted to adjust next time';

  if (rating === 'up') {
    const label =
      vibe === 'sarcastic'
        ? `Sarcastic tone (roast ${roastLevel}/3)`
        : vibe === 'witty'
          ? 'Witty, playful replies'
          : vibe === 'supportive'
            ? 'Warm, encouraging tone'
            : 'Direct, practical replies';
    likedTraits = addUnique(likedTraits, label, 6);
    if (tag === 'spot_on') {
      learnedTraits = addUnique(learnedTraits, `Responds great to ${label.toLowerCase()}`);
      adaptedNote = `Locked in — more ${label.toLowerCase()}`;
    }
  } else {
    if (tag === 'too_harsh') {
      roastLevel = Math.max(0, roastLevel - 1) as 0 | 1 | 2 | 3;
      if (roastLevel === 0 && vibe === 'sarcastic') vibe = 'witty';
      dislikedTraits = addUnique(dislikedTraits, 'Roasting went too far', 6);
      adaptedNote = 'Dialed back the roast level';
    } else if (tag === 'too_soft') {
      roastLevel = Math.min(3, roastLevel + 1) as 0 | 1 | 2 | 3;
      if (vibe === 'supportive') vibe = 'witty';
      else if (vibe === 'balanced' || vibe === 'witty') vibe = 'sarcastic';
      dislikedTraits = addUnique(dislikedTraits, 'Too soft or polite', 6);
      adaptedNote = 'Turned up the sass & banter';
    } else if (tag === 'too_long') {
      brevity = brevity === 'detailed' ? 'balanced' : 'punchy';
      dislikedTraits = addUnique(dislikedTraits, 'Replies felt too long', 6);
      adaptedNote = 'Keeping replies shorter from here';
    } else if (tag === 'too_short') {
      brevity = brevity === 'punchy' ? 'balanced' : 'detailed';
      dislikedTraits = addUnique(dislikedTraits, 'Replies felt too brief', 6);
      adaptedNote = 'Adding more depth to replies';
    } else if (tag === 'not_funny') {
      dislikedTraits = addUnique(dislikedTraits, 'Humor didn’t quite land', 6);
      adaptedNote = 'Noted — sharpening the delivery';
    }
  }

  return {
    memory: {
      ...memory,
      vibe,
      roastLevel,
      brevity,
      likedTraits,
      dislikedTraits,
      learnedTraits,
      positiveCount: memory.positiveCount + (rating === 'up' ? 1 : 0),
      negativeCount: memory.negativeCount + (rating === 'down' ? 1 : 0),
      lastUpdated: new Date().toISOString(),
    },
    adaptedNote,
  };
}

export function getVibeBadgeLabel(memory: CoachMemory): string {
  const vibe = VIBE_OPTIONS.find(v => v.id === memory.vibe)?.short || 'Direct';
  if (memory.roastLevel > 0) return `${vibe} · Roast ${memory.roastLevel}/3`;
  return vibe;
}

/**
 * Generates instant voice-matched copy so every prompt, pep card, welcome,
 * and notification reflects the user's personality even before a live AI
 * nudge returns.
 */
export function buildInstantNudge(
  memory: CoachMemory,
  ctx: {
    name: string;
    goal: string;
    minutes: string;
    focus: string;
    completedCount: number;
    totalRoutines: number;
    weatherTemp: number | null;
    city: string;
    nextExercise: string | null;
  }
): CoachNudge {
  const firstName = ctx.name.trim().split(/\s+/)[0] || 'friend';
  const temp = ctx.weatherTemp !== null ? Math.round(ctx.weatherTemp) : null;
  const doneAll = ctx.totalRoutines > 0 && ctx.completedCount >= ctx.totalRoutines;
  const isSassy = memory.vibe === 'sarcastic' || memory.roastLevel >= 2;
  const isWitty = memory.vibe === 'witty' || memory.roastLevel === 1;

  if (isSassy) {
    return {
      pepTitle: doneAll ? 'Look at you,\nactually finished.' : 'Your couch will\nsurvive 30 min.',
      pepBody: doneAll
        ? 'Miracles happen. Take a victory lap and hydrate like a functioning adult.'
        : 'Warm-up first, hero. Scrolling counts as zero reps.',
      overviewHeadline: doneAll
        ? `Wow, ${firstName}. You actually did it.`
        : 'Ready to pretend you enjoy squats?',
      overviewSubtext: doneAll
        ? 'Ask your coach for a smug victory debrief or recovery plan.'
        : `Chat with your sarcastic coach — tailored to your ${ctx.goal.toLowerCase()} goal${temp !== null ? ` and ${temp}°C weather` : ''}.`,
      notificationTitle: doneAll
        ? 'Session done. Gold star earned.'
        : `Hey ${firstName}, those muscles won’t build themselves`,
      notificationBody: doneAll
        ? 'Stretch a bit before your legs file a formal complaint.'
        : `${ctx.completedCount}/${ctx.totalRoutines} done. ${ctx.nextExercise ? `${ctx.nextExercise} is glaring at you.` : 'Time to check in.'}`,
      chatGreeting: doneAll
        ? `Alert the press, ${firstName} — ${ctx.completedCount}/${ctx.totalRoutines} routines finished. Want a sarcastic debrief or actual recovery tips?`
        : `Oh look, ${firstName} actually opened the app. You’re at ${ctx.completedCount}/${ctx.totalRoutines} routines${temp !== null ? ` with ${temp}°C outside` : ''}. Ready to get roasted into doing ${ctx.nextExercise?.toLowerCase() || 'today’s session'}?`,
      quickPrompts: [
        `Roast me into starting my ${ctx.minutes}-min ${ctx.focus.toLowerCase()} workout`,
        temp !== null && temp >= 28
          ? `It’s ${temp}°C — how do I train without melting?`
          : `Judge my pace for ${ctx.nextExercise?.toLowerCase() || 'today’s sets'}`,
        `Give me brutal honesty on my "${ctx.goal}" goal`,
        'Quick recovery tips before I become a statue',
      ],
      source: 'local',
    };
  }

  if (isWitty) {
    return {
      pepTitle: doneAll ? 'Nailed it.\nTake a bow.' : 'Tiny effort.\nBig brag rights.',
      pepBody: doneAll
        ? 'All routines ticked off. Tomorrow’s you sends a high-five.'
        : 'Start small, keep it cheeky, and show up for one clean set.',
      overviewHeadline: doneAll
        ? `Strong work, ${firstName}!`
        : 'Need a cheeky nudge today?',
      overviewSubtext: `Live chat tuned to your witty vibe, ${ctx.goal.toLowerCase()} goal${temp !== null ? `, and ${temp}°C weather` : ''}.`,
      notificationTitle: doneAll
        ? 'Workout complete — nice plot twist!'
        : `Psst, ${firstName} — quick movement check-in`,
      notificationBody: ctx.nextExercise
        ? `${ctx.nextExercise} is queued up whenever you are.`
        : 'Keep your streak rolling today.',
      chatGreeting: `Hey ${firstName}! ${ctx.completedCount}/${ctx.totalRoutines} routines checked off${temp !== null ? ` and ${temp}°C outside` : ''}. Want playful form cues, pacing tips, or a clever pep talk?`,
      quickPrompts: [
        `Give me a fun take on my ${ctx.minutes}-min ${ctx.focus.toLowerCase()} workout`,
        temp !== null && temp >= 28
          ? `Tips for training in ${temp}°C without overheating`
          : `Quick form cues for ${ctx.nextExercise?.toLowerCase() || 'squats'}`,
        `How do I keep "${ctx.goal}" interesting?`,
        'A light, funny recovery tip for later',
      ],
      source: 'local',
    };
  }

  if (memory.vibe === 'supportive') {
    return {
      pepTitle: doneAll ? 'Beautiful\nconsistency.' : 'A little progress\nadds up.',
      pepBody: doneAll
        ? 'Be proud of showing up for yourself today. Rest well.'
        : 'Your pace is the right pace. Keep showing up gently.',
      overviewHeadline: doneAll
        ? `Well done today, ${firstName}.`
        : 'Want a little guidance for today?',
      overviewSubtext: `A calm, supportive live chat tailored to your ${ctx.goal.toLowerCase()} goal and routine.`,
      notificationTitle: doneAll
        ? 'Great work completing your session'
        : `Gentle reminder for you, ${firstName}`,
      notificationBody: ctx.nextExercise
        ? `Take a calm moment for ${ctx.nextExercise} when it feels right.`
        : 'Check in on energy, hydration, and rest today.',
      chatGreeting: `Hi ${firstName}, I’m glad you’re here. You’ve completed ${ctx.completedCount}/${ctx.totalRoutines} routines today. What would feel most helpful right now?`,
      quickPrompts: [
        `Help me ease into my ${ctx.minutes}-min ${ctx.focus.toLowerCase()} workout`,
        temp !== null && temp >= 28
          ? `Safe ways to move in ${temp}°C weather`
          : `Gentle form cues for ${ctx.nextExercise?.toLowerCase() || 'today’s routine'}`,
        `Supportive habits for my "${ctx.goal}" goal`,
        'Simple recovery and sleep tips for tonight',
      ],
      source: 'local',
    };
  }

  return {
    pepTitle: doneAll ? 'Session logged.\nStay consistent.' : 'Show up.\nKeep it clean.',
    pepBody: doneAll
      ? 'Good execution today. Recover well for the next session.'
      : 'Focus on crisp reps and steady progress today.',
    overviewHeadline: doneAll
      ? `Session complete, ${firstName}.`
      : 'Want straight-up guidance today?',
    overviewSubtext: `Live AI coaching shaped by your ${ctx.goal.toLowerCase()} goal, progress, and local weather.`,
    notificationTitle: doneAll
      ? 'Workout complete'
      : `${firstName}, ready for today’s block?`,
    notificationBody: ctx.nextExercise
      ? `Up next: ${ctx.nextExercise} (${ctx.completedCount}/${ctx.totalRoutines} done).`
      : 'Review your timeline or plan your next session.',
    chatGreeting: `Hey ${firstName}. You’re at ${ctx.completedCount}/${ctx.totalRoutines} routines${temp !== null ? ` with ${temp}°C outside` : ''}. What do you want to tackle?`,
    quickPrompts: [
      `Plan my ${ctx.minutes}-min ${ctx.focus.toLowerCase()} session`,
      temp !== null && temp >= 28
        ? `Adjust intensity for ${temp}°C weather`
        : `Key cues for ${ctx.nextExercise?.toLowerCase() || 'today’s workout'}`,
      `Fastest habits to support "${ctx.goal}"`,
      'Best recovery moves after today’s session',
    ],
    source: 'local',
  };
}

export function getActionToast(
  memory: CoachMemory,
  event: 'exercise_done' | 'workout_done' | 'water' | 'profile_saved' | 'reminder_enabled',
  detail?: string
): string {
  const isSassy = memory.vibe === 'sarcastic' || memory.roastLevel >= 2;
  const isWitty = memory.vibe === 'witty' || memory.roastLevel === 1;

  if (isSassy) {
    switch (event) {
      case 'exercise_done':
        return `${detail || 'Routine'} done. Bare minimum? Maybe. Still counts.`;
      case 'workout_done':
        return 'Full workout finished. Someone frame this day on the fridge.';
      case 'water':
        return 'Water logged. Look at you remembering you’re basically a houseplant.';
      case 'profile_saved':
        return 'Profile saved. No more blaming the settings when you skip leg day.';
      case 'reminder_enabled':
        return 'Reminders on. Prepare to be politely roasted on schedule.';
    }
  }
  if (isWitty) {
    switch (event) {
      case 'exercise_done':
        return `${detail || 'Routine'} ticked off — smooth move.`;
      case 'workout_done':
        return 'Workout done! Earning those bragging rights.';
      case 'water':
        return 'Hydration logged — nicely done.';
      case 'profile_saved':
        return 'Profile saved and tuned to your style.';
      case 'reminder_enabled':
        return 'Reminders enabled — friendly nudges incoming.';
    }
  }
  switch (event) {
    case 'exercise_done':
      return `${detail || 'Routine'} marked complete.`;
    case 'workout_done':
      return 'Workout completed. Great work showing up.';
    case 'water':
      return 'Water intake updated.';
    case 'profile_saved':
      return 'Your private coaching profile is saved.';
    case 'reminder_enabled':
      return 'Push reminders enabled on this device.';
  }
}
