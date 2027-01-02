import type { FitnessLevel, WorkoutProgramme } from '../../shared/programmes';

const DRAFT_KEY_PREFIX = 'stayfit_training_draft_v1_';

export interface TrainingDraft {
  programmeId: string;
  programme?: WorkoutProgramme;
  level: FitnessLevel;
  completedExercises: string[];
  setsDoneByExercise: Record<string, number>;
  updatedAt: string;
}

export function isValidProgramme(value: unknown): value is WorkoutProgramme {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const p = value as Record<string, unknown>;
  if (typeof p.id !== 'string' || typeof p.title !== 'string') return false;
  if (!Array.isArray(p.exercises) || p.exercises.length === 0) return false;
  if (!Array.isArray(p.progression)) return false;

  return p.exercises.every(ex => {
    if (!ex || typeof ex !== 'object') return false;
    const item = ex as Record<string, unknown>;
    const rx = item.prescriptionByLevel as Record<string, unknown> | undefined;
    return (
      typeof item.id === 'string' &&
      typeof item.name === 'string' &&
      Array.isArray(item.steps) &&
      Boolean(rx) &&
      typeof rx === 'object' &&
      Boolean(rx?.Beginner) &&
      Boolean(rx?.Intermediate) &&
      Boolean(rx?.Advanced)
    );
  });
}

export function loadTrainingDraft(userId: string): TrainingDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY_PREFIX + userId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TrainingDraft>;
    if (!parsed || typeof parsed.programmeId !== 'string') return null;
    const level: FitnessLevel =
      parsed.level === 'Intermediate' || parsed.level === 'Advanced'
        ? parsed.level
        : 'Beginner';
    return {
      programmeId: parsed.programmeId,
      programme: isValidProgramme(parsed.programme) ? parsed.programme : undefined,
      level,
      completedExercises: Array.isArray(parsed.completedExercises)
        ? parsed.completedExercises.filter((x): x is string => typeof x === 'string')
        : [],
      setsDoneByExercise:
        parsed.setsDoneByExercise &&
        typeof parsed.setsDoneByExercise === 'object' &&
        !Array.isArray(parsed.setsDoneByExercise)
          ? parsed.setsDoneByExercise
          : {},
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return null;
  }
}

export function saveTrainingDraft(userId: string, draft: TrainingDraft): void {
  try {
    window.localStorage.setItem(
      DRAFT_KEY_PREFIX + userId,
      JSON.stringify({ ...draft, updatedAt: new Date().toISOString() })
    );
  } catch {
    // Ignore storage quota or Safari privacy-mode errors.
  }
}

export function clearTrainingDraft(userId: string): void {
  try {
    window.localStorage.removeItem(DRAFT_KEY_PREFIX + userId);
  } catch {
    // Ignore errors.
  }
}
