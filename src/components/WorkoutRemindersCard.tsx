import { useState } from 'react';
import { Bell, CalendarPlus, Check, Send, ShieldCheck } from 'lucide-react';
import {
  DAY_OPTIONS,
  dispatchDeviceNotification,
  downloadReminderIcs,
  getNotificationPermissionState,
  type WorkoutReminderSchedule,
} from '../lib/reminders-store';

export default function WorkoutRemindersCard({
  schedule,
  onChange,
  durationMinutes,
  onNotify,
}: {
  schedule: WorkoutReminderSchedule;
  onChange: (next: WorkoutReminderSchedule) => void;
  durationMinutes: number;
  onNotify: (msg: string) => void;
}) {
  const [permState, setPermState] = useState(getNotificationPermissionState);
  const [testing, setTesting] = useState(false);

  async function requestPermissionAndEnable() {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setPermState('unsupported');
      onNotify(
        'Direct browser notifications are unavailable here — download the calendar alert (.ics) below for reliable phone reminders.'
      );
      return;
    }
    try {
      const result = await window.Notification.requestPermission();
      setPermState(result);
      if (result === 'granted') {
        onChange({ ...schedule, enabled: true });
        await dispatchDeviceNotification(
          schedule.title || 'Stay Fit reminder',
          `Reminders are active for ${schedule.time} on your chosen days.`
        );
        onNotify(`Device notifications enabled for ${schedule.time}.`);
      } else {
        onChange({ ...schedule, enabled: false });
        onNotify(
          'Notification permission was blocked. You can still download the calendar reminder (.ics) below.'
        );
      }
    } catch {
      onNotify('Could not enable notifications on this browser.');
    }
  }

  function toggleDay(dayNum: number) {
    const exists = schedule.days.includes(dayNum);
    const nextDays = exists
      ? schedule.days.filter(d => d !== dayNum)
      : [...schedule.days, dayNum];
    if (nextDays.length === 0) return;
    onChange({ ...schedule, days: nextDays });
  }

  async function handleTest() {
    setTesting(true);
    try {
      const mode = await dispatchDeviceNotification(
        schedule.title || 'Stay Fit workout reminder',
        schedule.hydrationCue
          ? 'Zero-equipment session ready — grab water and clear floor space.'
          : 'Your zero-equipment Stay Fit session is ready when you are.'
      );
      if (mode === 'in-app') {
        onNotify(
          `Preview reminder: ${schedule.title} (enable notification permission for phone banners).`
        );
      } else {
        onNotify('Test notification sent to this device.');
      }
    } finally {
      setTesting(false);
    }
  }

  function handleExportCalendar() {
    downloadReminderIcs(schedule, durationMinutes);
    onNotify(
      'Calendar reminder downloaded — open it on iPhone or Android to add lock-screen alerts.'
    );
  }

  const permLabel =
    permState === 'granted'
      ? 'Allowed'
      : permState === 'denied'
        ? 'Blocked'
        : permState === 'unsupported'
          ? 'Use calendar'
          : 'Not set';

  return (
    <section className="panel reminder-card">
      <div className="style-row-head">
        <div>
          <small>NATIVE REMINDERS &amp; NOTIFICATIONS</small>
          <h3>Workout schedule alerts</h3>
        </div>
        <span
          className={`tier-badge ${permState === 'granted' ? 'tier-free' : 'tier-plus'}`}
        >
          <Bell size={11} /> {permLabel}
        </span>
      </div>

      <p className="muted">
        Set the days and time you want Stay Fit to nudge you. Add the repeating
        calendar file (.ics) to Apple Calendar or Google Calendar for reliable
        lock-screen alerts even when the app is closed.
      </p>

      <div className="reminder-grid">
        <label className="field">
          <span>Reminder label</span>
          <input
            type="text"
            maxLength={60}
            value={schedule.title}
            onChange={e => onChange({ ...schedule, title: e.target.value })}
            placeholder="Stay Fit home workout"
          />
        </label>
        <label className="field">
          <span>Preferred time</span>
          <input
            type="time"
            value={schedule.time}
            onChange={e => onChange({ ...schedule, time: e.target.value })}
          />
        </label>
      </div>

      <div className="reminder-days">
        <small>WORKOUT DAYS</small>
        <div className="day-pill-row">
          {DAY_OPTIONS.map(opt => {
            const active = schedule.days.includes(opt.day);
            return (
              <button
                key={opt.day}
                type="button"
                className={active ? 'day-pill active' : 'day-pill'}
                aria-pressed={active}
                onClick={() => toggleDay(opt.day)}
              >
                {opt.short}
              </button>
            );
          })}
        </div>
      </div>

      <label className="check reminder-toggle">
        <input
          type="checkbox"
          checked={schedule.enabled}
          onChange={e => {
            if (e.target.checked && permState !== 'granted') {
              void requestPermissionAndEnable();
            } else {
              onChange({ ...schedule, enabled: e.target.checked });
            }
          }}
        />
        <span>
          <b>Enable in-app &amp; device workout nudges</b>
          <small>
            Checks your schedule automatically while Stay Fit is open.
          </small>
        </span>
      </label>

      <label className="check reminder-toggle">
        <input
          type="checkbox"
          checked={schedule.hydrationCue}
          onChange={e =>
            onChange({ ...schedule, hydrationCue: e.target.checked })
          }
        />
        <span>
          <b>Include hydration cue in reminder text</b>
          <small>Gentle nudge to keep water nearby before you start.</small>
        </span>
      </label>

      <div className="reminder-actions">
        <button
          type="button"
          className="primary compact"
          onClick={() => void requestPermissionAndEnable()}
        >
          {permState === 'granted' ? <Check size={14} /> : <Bell size={14} />}
          {permState === 'granted'
            ? 'Device alerts enabled'
            : 'Allow notifications'}
        </button>
        <button
          type="button"
          className="outline compact"
          disabled={testing}
          onClick={() => void handleTest()}
        >
          <Send size={13} /> {testing ? 'Sending…' : 'Send test'}
        </button>
        <button
          type="button"
          className="outline compact"
          onClick={handleExportCalendar}
        >
          <CalendarPlus size={14} /> Add to phone calendar (.ics)
        </button>
      </div>

      <p className="privacy" style={{ marginTop: 10 }}>
        <ShieldCheck size={15} /> On iPhone Safari, notifications work best after
        adding Stay Fit to your Home Screen — or use the .ics calendar alert for
        guaranteed background alarms.
      </p>
    </section>
  );
}
