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
      programme:
        parsed.programme && typeof parsed.programme === 'object'
          ? parsed.programme
          : undefined,
      level,
      completedExercises: Array.isArray(parsed.completedExercises)
        ? parsed.completedExercises.filter((x): x is string => typeof x === 'string')
        : [],
      setsDoneByExercise:
        parsed.setsDoneByExercise && typeof parsed.setsDoneByExercise === 'object'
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
    // Ignore storage quota errors.
  }
}

export function clearTrainingDraft(userId: string): void {
  try {
    window.localStorage.removeItem(DRAFT_KEY_PREFIX + userId);
  } catch {
    // Ignore errors.
  }
}
