export interface WorkoutReminderSchedule {
  enabled: boolean;
  /** HH:MM in 24-hour local time */
  time: string;
  /** 0 = Sun, 1 = Mon, ... 6 = Sat */
  days: number[];
  title: string;
  hydrationCue: boolean;
  lastFiredDate: string;
}

const REMINDER_KEY_PREFIX = 'stayfit_reminders_v1_';

export const DAY_OPTIONS: Array<{ day: number; short: string; ics: string }> = [
  { day: 1, short: 'Mon', ics: 'MO' },
  { day: 2, short: 'Tue', ics: 'TU' },
  { day: 3, short: 'Wed', ics: 'WE' },
  { day: 4, short: 'Thu', ics: 'TH' },
  { day: 5, short: 'Fri', ics: 'FR' },
  { day: 6, short: 'Sat', ics: 'SA' },
  { day: 0, short: 'Sun', ics: 'SU' },
];

export function createDefaultReminder(): WorkoutReminderSchedule {
  return {
    enabled: false,
    time: '07:30',
    days: [1, 3, 5],
    title: 'Stay Fit home workout',
    hydrationCue: true,
    lastFiredDate: '',
  };
}

export function loadReminderSchedule(userId: string): WorkoutReminderSchedule {
  try {
    const raw = window.localStorage.getItem(REMINDER_KEY_PREFIX + userId);
    if (!raw) return createDefaultReminder();
    const parsed = JSON.parse(raw) as Partial<WorkoutReminderSchedule>;
    const validTime =
      typeof parsed.time === 'string' && /^\d{2}:\d{2}$/.test(parsed.time)
        ? parsed.time
        : '07:30';
    const validDays = Array.isArray(parsed.days)
      ? parsed.days.filter(
          (d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6
        )
      : [1, 3, 5];
    return {
      enabled: Boolean(parsed.enabled),
      time: validTime,
      days: validDays.length > 0 ? validDays : [1, 3, 5],
      title:
        typeof parsed.title === 'string' && parsed.title.trim()
          ? parsed.title.trim().slice(0, 60)
          : 'Stay Fit home workout',
      hydrationCue: parsed.hydrationCue !== false,
      lastFiredDate: typeof parsed.lastFiredDate === 'string' ? parsed.lastFiredDate : '',
    };
  } catch {
    return createDefaultReminder();
  }
}

export function saveReminderSchedule(
  userId: string,
  schedule: WorkoutReminderSchedule
): void {
  try {
    window.localStorage.setItem(
      REMINDER_KEY_PREFIX + userId,
      JSON.stringify(schedule)
    );
  } catch {
    // Ignore quota / privacy mode errors.
  }
}

export function getNotificationPermissionState():
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export async function dispatchDeviceNotification(
  title: string,
  body: string
): Promise<'native-sw' | 'native' | 'in-app'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'in-app';
  }
  if (window.Notification.permission !== 'granted') {
    return 'in-app';
  }
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/pwa-192x192.png',
          badge: '/pwa-192x192.png',
          tag: 'stayfit-workout-reminder',
        });
        return 'native-sw';
      }
    }
    new window.Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag: 'stayfit-workout-reminder',
    });
    return 'native';
  } catch {
    return 'in-app';
  }
}

/**
 * Generates a repeating RFC 5545 .ics calendar alert so iPhone (Apple Calendar)
 * and Android (Google Calendar) fire reliable OS lock-screen reminders even when
 * the web app is closed.
 */
export function downloadReminderIcs(
  schedule: WorkoutReminderSchedule,
  durationMinutes: number
): void {
  const [hourStr, minStr] = schedule.time.split(':');
  const hour = Number(hourStr) || 7;
  const min = Number(minStr) || 30;
  const dur = Math.max(10, Math.min(120, Math.round(durationMinutes || 30)));

  const start = new Date();
  start.setHours(hour, min, 0, 0);
  if (start.getTime() < Date.now()) {
    start.setDate(start.getDate() + 1);
  }
  const end = new Date(start.getTime() + dur * 60 * 1000);

  const fmtLocal = (d: Date) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(
      d.getDate()
    ).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}${String(
      d.getMinutes()
    ).padStart(2, '0')}00`;

  const fmtUtc = (d: Date) =>
    d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  const byDay = schedule.days
    .map(dayNum => DAY_OPTIONS.find(o => o.day === dayNum)?.ics)
    .filter(Boolean)
    .join(',');

  const safeSummary = schedule.title.replace(/[\r\n,;]/g, ' ');
  const description = schedule.hydrationCue
    ? 'Zero-equipment session ready in Stay Fit. Bring a glass of water and floor space.'
    : 'Zero-equipment session ready in Stay Fit.';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Stay Fit//Workout Reminders//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:stayfit-${Date.now()}@stayfit.local`,
    `DTSTAMP:${fmtUtc(new Date())}`,
    `DTSTART:${fmtLocal(start)}`,
    `DTEND:${fmtLocal(end)}`,
    byDay ? `RRULE:FREQ=WEEKLY;BYDAY=${byDay}` : 'RRULE:FREQ=DAILY',
    `SUMMARY:${safeSummary}`,
    `DESCRIPTION:${description}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${safeSummary}`,
    'TRIGGER:-PT5M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([lines.join('\r\n')], {
    type: 'text/calendar;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'stayfit-workout-reminders.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
