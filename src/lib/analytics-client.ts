export type ClientEventType =
  | 'app_open'
  | 'workout_started'
  | 'workout_completed'
  | 'exercise_completed'
  | 'progress_logged'
  | 'step_goal_completed'
  | 'challenge_completed'
  | 'upgrade_interest_clicked';

export function trackEvent(
  userId: string,
  type: ClientEventType,
  meta?: {
    programmeId?: string;
    programmeTitle?: string;
    level?: string;
    city?: string;
  }
): void {
  if (!userId) return;
  try {
    void fetch('/api/analytics/event', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-stayfit-user': userId,
      },
      body: JSON.stringify({
        type,
        programmeId: meta?.programmeId,
        programmeTitle: meta?.programmeTitle,
        level: meta?.level,
        city: meta?.city,
      }),
      keepalive: true,
    }).catch(() => {
      // Never block workouts if offline or analytics request fails.
    });
  } catch {
    // Ignore errors when offline.
  }
}
