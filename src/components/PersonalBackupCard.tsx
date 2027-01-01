import { useRef, useState } from 'react';
import { Check, Download, ShieldCheck, Upload } from 'lucide-react';
import type { CoachMemory } from '../lib/coach-memory';
import { getTodayKey, type StepsState } from '../lib/steps-store';

interface BackupProfile {
  name: string;
  city: string;
  goal: string;
  level: string;
  days: string;
  minutes: string;
  focus: string;
  weight: string;
  height: string;
  age: string;
  waist: string;
  chest: string;
  leftArm: string;
  rightArm: string;
  leftThigh: string;
  rightThigh: string;
  units: string;
  photoOptIn: boolean;
  hydrationReminders: boolean;
}

interface BackupLog {
  id: string;
  kind: string;
  label: string;
  value: string;
  date: string;
}

function csvCell(value: unknown): string {
  let str = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) str = "'" + str;
  return `"${str.replace(/"/g, '""')}"`;
}

function downloadBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function PersonalBackupCard({
  userId,
  profile,
  logs,
  water,
  coachMemory,
  stepsState,
  onRestoreBackup,
}: {
  userId: string;
  profile: BackupProfile;
  logs: BackupLog[];
  water: number;
  coachMemory: CoachMemory;
  stepsState?: StepsState;
  onRestoreBackup: (restored: {
    profile?: Partial<BackupProfile>;
    logs?: BackupLog[];
    water?: number;
    stepsState?: StepsState;
  }) => void;
}) {
  const [busy, setBusy] = useState<'json' | 'csv' | 'restore' | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  async function fetchServerReport() {
    try {
      const res = await fetch('/api/me/report', {
        headers: { 'x-stayfit-user': userId },
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async function handleExportJson() {
    setBusy('json');
    setStatus('');
    setError('');
    try {
      const serverReport = await fetchServerReport();
      const backup = {
        app: 'Stay Fit',
        formatVersion: 1,
        exportedAt: new Date().toISOString(),
        profile,
        waterMl: water,
        stepsState,
        logs,
        coachPreferences: {
          vibe: coachMemory.vibe,
          roastLevel: coachMemory.roastLevel,
          emojiLevel: coachMemory.emojiLevel,
          brevity: coachMemory.brevity,
          customStyleNote: coachMemory.customStyleNote,
          personaSummary: coachMemory.personaSummary,
          learnedTraits: coachMemory.learnedTraits,
        },
        usageReport: serverReport,
      };
      const stamp = new Date().toISOString().slice(0, 10);
      downloadBlob(
        JSON.stringify(backup, null, 2),
        `stayfit-my-backup-${stamp}.json`,
        'application/json;charset=utf-8'
      );
      setStatus('Backup saved as JSON. Keep this file safe to restore your progress anytime.');
    } catch {
      setError('Could not generate your backup file. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  async function handleExportCsv() {
    setBusy('csv');
    setStatus('');
    setError('');
    try {
      const serverReport = await fetchServerReport();
      const lines: string[] = [];
      lines.push(['Stay Fit — Personal Usage & Progress Report', new Date().toISOString()].map(csvCell).join(','));
      lines.push(['Name', profile.name || 'Member'].map(csvCell).join(','));
      lines.push(['Goal', profile.goal].map(csvCell).join(','));
      lines.push(['Level', profile.level].map(csvCell).join(','));
      lines.push(['Total timeline entries', logs.length].map(csvCell).join(','));
      lines.push(['Workouts logged', logs.filter(l => l.kind === 'workout').length].map(csvCell).join(','));
      lines.push(['Today hydration (ml)', water].map(csvCell).join(','));
      if (stepsState) {
        const todaySteps = stepsState.byDate[getTodayKey()] || 0;
        lines.push(['Today steps', todaySteps].map(csvCell).join(','));
        lines.push(['Daily step target', stepsState.dailyGoal].map(csvCell).join(','));
      }

      if (serverReport?.userSummary) {
        lines.push('');
        lines.push(['USAGE SUMMARY', 'VALUE'].map(csvCell).join(','));
        lines.push(['Total active days', serverReport.userSummary.totalActiveDays].map(csvCell).join(','));
        lines.push(['Workouts started', serverReport.userSummary.workoutsStarted].map(csvCell).join(','));
        lines.push(['Workouts completed', serverReport.userSummary.workoutsCompleted].map(csvCell).join(','));
        lines.push(['Completion rate (%)', serverReport.userSummary.completionRate].map(csvCell).join(','));
        lines.push(['Exercises completed', serverReport.userSummary.exercisesCompleted].map(csvCell).join(','));
        lines.push(['AI coach messages', serverReport.userSummary.coachMessages].map(csvCell).join(','));
        lines.push(['Weekly leaderboard score', serverReport.currentWeek?.score ?? 0].map(csvCell).join(','));
        lines.push(['Weekly leaderboard rank', serverReport.currentWeek?.rank ?? 'Unranked'].map(csvCell).join(','));
      }

      lines.push('');
      lines.push(['DATE', 'TYPE', 'LABEL', 'VALUE'].map(csvCell).join(','));
      for (const entry of logs) {
        lines.push([entry.date.slice(0, 10), entry.kind, entry.label, entry.value].map(csvCell).join(','));
      }

      const stamp = new Date().toISOString().slice(0, 10);
      downloadBlob(
        '\uFEFF' + lines.join('\r\n'),
        `stayfit-my-report-${stamp}.csv`,
        'text/csv;charset=utf-8'
      );
      setStatus('Personal progress report downloaded as CSV.');
    } catch {
      setError('Could not generate your CSV report. Please try again.');
    } finally {
      setBusy(null);
    }
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Backup file is too large (max 2 MB).');
      return;
    }
    setBusy('restore');
    setStatus('');
    setError('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object' || parsed.app !== 'Stay Fit') {
        throw new Error('This does not look like a valid Stay Fit backup file.');
      }

      const allowedProfileKeys: Array<keyof BackupProfile> = [
        'name',
        'city',
        'goal',
        'level',
        'days',
        'minutes',
        'focus',
        'weight',
        'height',
        'age',
        'waist',
        'chest',
        'leftArm',
        'rightArm',
        'leftThigh',
        'rightThigh',
        'units',
        'photoOptIn',
        'hydrationReminders',
      ];
      const safeProfile: Partial<BackupProfile> = {};
      if (parsed.profile && typeof parsed.profile === 'object') {
        const src = parsed.profile as Record<string, unknown>;
        for (const key of allowedProfileKeys) {
          const val = src[key];
          if (typeof val === 'string' && val.length <= 120) {
            (safeProfile as Record<string, unknown>)[key] = val;
          } else if (typeof val === 'boolean') {
            (safeProfile as Record<string, unknown>)[key] = val;
          }
        }
      }

      const safeLogs: BackupLog[] = [];
      if (Array.isArray(parsed.logs)) {
        for (const raw of parsed.logs.slice(0, 100)) {
          if (!raw || typeof raw !== 'object') continue;
          const item = raw as Record<string, unknown>;
          if (
            typeof item.id === 'string' &&
            typeof item.kind === 'string' &&
            ['workout', 'measurement', 'weight', 'strength'].includes(item.kind) &&
            typeof item.label === 'string' &&
            typeof item.value === 'string' &&
            typeof item.date === 'string'
          ) {
            safeLogs.push({
              id: item.id.slice(0, 80),
              kind: item.kind,
              label: item.label.slice(0, 80),
              value: item.value.slice(0, 80),
              date: item.date.slice(0, 40),
            });
          }
        }
      }

      const safeWater =
        typeof parsed.waterMl === 'number' &&
        Number.isFinite(parsed.waterMl) &&
        parsed.waterMl >= 0 &&
        parsed.waterMl <= 20000
          ? Math.round(parsed.waterMl)
          : undefined;

      let safeSteps: StepsState | undefined;
      if (parsed.stepsState && typeof parsed.stepsState === 'object') {
        const st = parsed.stepsState as Record<string, unknown>;
        const goal =
          typeof st.dailyGoal === 'number' &&
          Number.isFinite(st.dailyGoal) &&
          st.dailyGoal >= 1000 &&
          st.dailyGoal <= 50000
            ? Math.round(st.dailyGoal)
            : 8000;
        const safeByDate: Record<string, number> = {};
        if (st.byDate && typeof st.byDate === 'object') {
          for (const [k, v] of Object.entries(st.byDate as Record<string, unknown>).slice(-90)) {
            if (/^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 200000) {
              safeByDate[k] = Math.round(v);
            }
          }
        }
        const safeDailyChallenges: Record<string, string[]> = {};
        if (st.completedChallengesByDate && typeof st.completedChallengesByDate === 'object') {
          for (const [k, v] of Object.entries(st.completedChallengesByDate as Record<string, unknown>).slice(-90)) {
            if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Array.isArray(v)) {
              safeDailyChallenges[k] = v.filter((x): x is string => typeof x === 'string').slice(0, 20);
            }
          }
        }
        const safeWeekly: Record<string, string[]> = {};
        if (st.completedWeeklyByKey && typeof st.completedWeeklyByKey === 'object') {
          for (const [k, v] of Object.entries(st.completedWeeklyByKey as Record<string, unknown>).slice(-52)) {
            if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Array.isArray(v)) {
              safeWeekly[k] = v.filter((x): x is string => typeof x === 'string').slice(0, 20);
            }
          }
        }
        safeSteps = {
          dailyGoal: goal,
          byDate: safeByDate,
          completedChallengesByDate: safeDailyChallenges,
          completedWeeklyByKey: safeWeekly,
          awardedGoalDates: Array.isArray(st.awardedGoalDates)
            ? st.awardedGoalDates.filter((x): x is string => typeof x === 'string').slice(-180)
            : [],
          customChallenges: Array.isArray(st.customChallenges)
            ? st.customChallenges
                .filter(
                  (c): c is StepsState['customChallenges'][number] =>
                    Boolean(c) &&
                    typeof c === 'object' &&
                    typeof (c as Record<string, unknown>).id === 'string' &&
                    typeof (c as Record<string, unknown>).title === 'string' &&
                    typeof (c as Record<string, unknown>).target === 'number' &&
                    typeof (c as Record<string, unknown>).progress === 'number' &&
                    typeof (c as Record<string, unknown>).unit === 'string'
                )
                .slice(0, 20)
            : [],
        };
      }

      onRestoreBackup({
        profile: Object.keys(safeProfile).length > 0 ? safeProfile : undefined,
        logs: safeLogs,
        water: safeWater,
        stepsState: safeSteps,
      });
      setStatus(`Restored ${safeLogs.length} timeline entries from your backup.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not restore backup file.'
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="panel backup-card">
      <div className="style-row-head">
        <div>
          <small>PERSONAL BACKUP &amp; REPORTS</small>
          <h3>Download or restore your progress</h3>
        </div>
        <span className="tier-badge tier-free">Your data</span>
      </div>
      <p className="muted">
        Save a copy of your workouts, measurements, profile, and Stay Fit usage
        stats anytime. If you ever switch phones or clear your browser, restore
        from your JSON backup.
      </p>

      <div className="backup-actions">
        <button
          type="button"
          className="primary compact"
          disabled={busy !== null}
          onClick={() => void handleExportJson()}
        >
          <Download size={14} /> {busy === 'json' ? 'Preparing…' : 'Download backup (JSON)'}
        </button>
        <button
          type="button"
          className="outline compact"
          disabled={busy !== null}
          onClick={() => void handleExportCsv()}
        >
          <Download size={14} /> {busy === 'csv' ? 'Preparing…' : 'Download report (CSV)'}
        </button>
        <button
          type="button"
          className="outline compact"
          disabled={busy !== null}
          onClick={() => fileRef.current?.click()}
        >
          <Upload size={14} /> {busy === 'restore' ? 'Restoring…' : 'Restore backup'}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          style={{ display: 'none' }}
          onChange={e => void handleFileSelected(e)}
        />
      </div>

      {status && (
        <p className="muted cost-saved" style={{ marginTop: 10 }}>
          <Check size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
          {status}
        </p>
      )}
      {error && (
        <p className="interest-error" style={{ marginTop: 10 }}>
          {error}
        </p>
      )}
      <p className="privacy" style={{ marginTop: 10 }}>
        <ShieldCheck size={15} /> Reports only include your own account data.
      </p>
    </section>
  );
}
