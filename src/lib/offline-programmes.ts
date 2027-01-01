import type {
  ProgrammeSummary,
  WorkoutProgramme,
} from '../../shared/programmes';

const SAVED_PROGRAMMES_KEY = 'stayfit_offline_programmes_v1';
const CACHED_SUMMARIES_KEY = 'stayfit_offline_summaries_v1';

export interface OfflineProgrammeEntry {
  programme: WorkoutProgramme;
  savedAt: string;
}

export function loadOfflineProgrammes(): Record<string, OfflineProgrammeEntry> {
  try {
    const raw = window.localStorage.getItem(SAVED_PROGRAMMES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, OfflineProgrammeEntry>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed;
  } catch {
    return {};
  }
}

export function saveProgrammeOffline(programme: WorkoutProgramme): Record<string, OfflineProgrammeEntry> {
  const map = loadOfflineProgrammes();
  const next: Record<string, OfflineProgrammeEntry> = {
    ...map,
    [programme.id]: {
      programme,
      savedAt: new Date().toISOString(),
    },
  };
  try {
    window.localStorage.setItem(SAVED_PROGRAMMES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors.
  }
  return next;
}

export function removeOfflineProgramme(id: string): Record<string, OfflineProgrammeEntry> {
  const map = loadOfflineProgrammes();
  if (!(id in map)) return map;
  const next = { ...map };
  delete next[id];
  try {
    window.localStorage.setItem(SAVED_PROGRAMMES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors.
  }
  return next;
}

export function getOfflineProgramme(id: string): WorkoutProgramme | null {
  return loadOfflineProgrammes()[id]?.programme ?? null;
}

export function cacheProgrammeSummaries(summaries: ProgrammeSummary[]): void {
  try {
    window.localStorage.setItem(CACHED_SUMMARIES_KEY, JSON.stringify(summaries));
  } catch {
    // Ignore storage quota errors.
  }
}

export function loadCachedProgrammeSummaries(): ProgrammeSummary[] {
  try {
    const raw = window.localStorage.getItem(CACHED_SUMMARIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ProgrammeSummary[]) : [];
  } catch {
    return [];
  }
}

export function getOfflineSavedCount(): number {
  return Object.keys(loadOfflineProgrammes()).length;
}
