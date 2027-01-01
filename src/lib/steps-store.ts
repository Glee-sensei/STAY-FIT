export interface CustomChallenge {
  id: string;
  title: string;
  target: number;
  progress: number;
  unit: string;
  createdAt: string;
}

export interface StepsState {
  dailyGoal: number;
  /** Map of YYYY-MM-DD -> steps */
  byDate: Record<string, number>;
  /** Map of YYYY-MM-DD -> array of completed challenge IDs */
  completedChallengesByDate: Record<string, string[]>;
  /** Map of YYYY-Www -> array of completed weekly challenge IDs */
  completedWeeklyByKey: Record<string, string[]>;
  /** Date strings where daily goal completion bonus was already awarded */
  awardedGoalDates: string[];
  customChallenges: CustomChallenge[];
}

const STORAGE_KEY_PREFIX = 'stayfit_steps_v1_';

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWeekKey(date = new Date()): string {
  const copy = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = copy.getUTCDay();
  const diff = (day + 6) % 7;
  copy.setUTCDate(copy.getUTCDate() - diff);
  return copy.toISOString().slice(0, 10);
}

export function createDefaultStepsState(): StepsState {
  return {
    dailyGoal: 8000,
    byDate: {},
    completedChallengesByDate: {},
    completedWeeklyByKey: {},
    awardedGoalDates: [],
    customChallenges: [],
  };
}

export function loadStepsState(userId: string): StepsState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_PREFIX + userId);
    if (!raw) return createDefaultStepsState();
    const parsed = JSON.parse(raw) as Partial<StepsState>;
    const goal =
      typeof parsed.dailyGoal === 'number' &&
      Number.isFinite(parsed.dailyGoal) &&
      parsed.dailyGoal >= 1000 &&
      parsed.dailyGoal <= 50000
        ? Math.round(parsed.dailyGoal)
        : 8000;
    return {
      dailyGoal: goal,
      byDate: parsed.byDate && typeof parsed.byDate === 'object' ? parsed.byDate : {},
      completedChallengesByDate:
        parsed.completedChallengesByDate &&
        typeof parsed.completedChallengesByDate === 'object'
          ? parsed.completedChallengesByDate
          : {},
      completedWeeklyByKey:
        parsed.completedWeeklyByKey &&
        typeof parsed.completedWeeklyByKey === 'object'
          ? parsed.completedWeeklyByKey
          : {},
      awardedGoalDates: Array.isArray(parsed.awardedGoalDates)
        ? parsed.awardedGoalDates.slice(-180)
        : [],
      customChallenges: Array.isArray(parsed.customChallenges)
        ? parsed.customChallenges.slice(0, 20)
        : [],
    };
  } catch {
    return createDefaultStepsState();
  }
}

export function saveStepsState(userId: string, state: StepsState): void {
  try {
    // Keep last 90 days cleanly
    const dates = Object.keys(state.byDate).sort();
    const trimmedByDate: Record<string, number> = {};
    for (const d of dates.slice(-90)) {
      trimmedByDate[d] = state.byDate[d];
    }
    const next: StepsState = {
      ...state,
      byDate: trimmedByDate,
      awardedGoalDates: state.awardedGoalDates.slice(-180),
      customChallenges: state.customChallenges.slice(0, 20),
    };
    window.localStorage.setItem(
      STORAGE_KEY_PREFIX + userId,
      JSON.stringify(next)
    );
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}

export function getLast7DaysSteps(state: StepsState) {
  const out: Array<{ dateKey: string; label: string; steps: number; hitGoal: boolean }> = [];
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const key = getTodayKey(d);
    const steps = Math.max(0, Math.round(state.byDate[key] || 0));
    out.push({
      dateKey: key,
      label: d.toLocaleDateString(undefined, { weekday: 'short' }),
      steps,
      hitGoal: steps >= state.dailyGoal,
    });
  }
  return out;
}

export function computeStepStreak(state: StepsState): number {
  let streak = 0;
  const today = new Date();
  for (let i = 0; i < 365; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
    const key = getTodayKey(d);
    const steps = state.byDate[key] || 0;
    if (steps >= state.dailyGoal) {
      streak += 1;
    } else if (i === 0) {
      // Allow today to still be in progress without breaking yesterday's streak
      continue;
    } else {
      break;
    }
  }
  return streak;
}

export function estimateDistanceKm(steps: number): number {
  return Math.round(steps * 0.00076 * 100) / 100;
}

export function estimateActiveMinutes(steps: number): number {
  return Math.round(steps / 100);
}
