import { useRef, useState } from 'react';
import {
  Activity,
  Check,
  Copy,
  Download,
  HeartPulse,
  Smartphone,
  Upload,
} from 'lucide-react';
import {
  estimateActiveMinutes,
  estimateDistanceKm,
  getTodayKey,
  type StepsState,
} from '../lib/steps-store';

interface HealthLog {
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

export default function HealthSyncCard({
  stepsState,
  onStepsChange,
  logs,
  waterMl,
  onNotify,
}: {
  stepsState: StepsState;
  onStepsChange: (next: StepsState) => void;
  logs: HealthLog[];
  waterMl: number;
  onNotify: (msg: string) => void;
}) {
  const [platform, setPlatform] = useState<'apple' | 'android'>(() => {
    if (typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent)) {
      return 'android';
    }
    return 'apple';
  });
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  function exportHealthCsv() {
    const dates = new Set<string>([
      getTodayKey(),
      ...Object.keys(stepsState.byDate),
      ...logs.map(l => l.date.slice(0, 10)),
    ]);
    const sorted = Array.from(dates).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
    const lines: string[] = [
      ['DATE', 'STEPS', 'EST_DISTANCE_KM', 'EST_ACTIVE_MINUTES', 'WORKOUTS_LOGGED', 'WATER_ML_TODAY']
        .map(csvCell)
        .join(','),
    ];
    const todayKey = getTodayKey();
    for (const dateKey of sorted) {
      const steps = Math.max(0, Math.round(stepsState.byDate[dateKey] || 0));
      const dayWorkouts = logs.filter(
        l => l.kind === 'workout' && l.date.slice(0, 10) === dateKey
      ).length;
      lines.push(
        [
          dateKey,
          steps,
          estimateDistanceKm(steps),
          estimateActiveMinutes(steps),
          dayWorkouts,
          dateKey === todayKey ? waterMl : '',
        ]
          .map(csvCell)
          .join(',')
      );
    }
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stayfit-health-export-${todayKey}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStatus('Health summary CSV exported — ready for Shortcuts or health tools.');
    onNotify('Health summary CSV downloaded.');
  }

  async function handleImportStepsCsv(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setStatus('');
    if (file.size > 2 * 1024 * 1024) {
      setError('CSV file is too large (max 2 MB).');
      return;
    }
    try {
      const text = await file.text();
      const rows = text.split(/\r?\n/).map(r => r.trim()).filter(Boolean);
      const merged = { ...stepsState.byDate };
      let importedDays = 0;

      for (const row of rows) {
        const cols = row.split(',').map(c => c.replace(/^"|"$/g, '').trim());
        if (cols.length < 2) continue;
        const dateMatch = cols.find(c => /^\d{4}-\d{2}-\d{2}/.test(c));
        if (!dateMatch) continue;
        const dateKey = dateMatch.slice(0, 10);
        const stepCandidates = cols
          .filter(c => c !== dateMatch && /^\d+(\.\d+)?$/.test(c))
          .map(n => Math.round(Number(n)))
          .filter(n => n > 0 && n <= 200000);
        if (stepCandidates.length === 0) continue;
        const value = stepCandidates[0];
        merged[dateKey] = Math.max(merged[dateKey] || 0, value);
        importedDays += 1;
      }

      if (importedDays === 0) {
        setError('No YYYY-MM-DD step rows found. Export a CSV with date and steps columns.');
        return;
      }
      onStepsChange({ ...stepsState, byDate: merged });
      const msg = `Imported step totals for ${importedDays} day${importedDays === 1 ? '' : 's'}.`;
      setStatus(msg);
      onNotify(msg);
    } catch {
      setError('Could not read that CSV file. Please check the format and retry.');
    }
  }

  async function copyShortcutGuide() {
    const text =
      platform === 'apple'
        ? 'Apple Health -> Shortcuts: Create Automation -> Find Health Samples (Type: Steps, Start Date: Today) -> Calculate Sum -> Export CSV (date,steps) -> Open Stay Fit > Wellness > Import steps CSV.'
        : 'Android Health Connect: Open Health Connect settings -> Export / Share data or use a CSV export tool -> Save date,steps CSV -> Open Stay Fit > Wellness > Import steps CSV.';
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('Copy unavailable on this browser — follow the steps shown on screen.');
    }
  }

  return (
    <section className="panel health-sync-card">
      <div className="style-row-head">
        <div>
          <small>OPTIONAL HEALTH ECOSYSTEM</small>
          <h3>Apple Health &amp; Health Connect</h3>
        </div>
        <span className="tier-badge tier-free">
          <HeartPulse size={11} /> Optional
        </span>
      </div>

      <p className="muted">
        Direct background HealthKit and Health Connect sync requires a native
        App Store or Play Store build. Right now, you can exchange real step and
        workout data anytime via Health-ready CSV export and import.
      </p>

      <div className="pwa-platform-tabs" role="tablist" aria-label="Health platform">
        <button
          type="button"
          role="tab"
          aria-selected={platform === 'apple'}
          className={platform === 'apple' ? 'pwa-tab active' : 'pwa-tab'}
          onClick={() => setPlatform('apple')}
        >
          <Smartphone size={13} /> Apple Health (iPhone)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={platform === 'android'}
          className={platform === 'android' ? 'pwa-tab active' : 'pwa-tab'}
          onClick={() => setPlatform('android')}
        >
          <Activity size={13} /> Health Connect (Android)
        </button>
      </div>

      <div className="health-steps-guide">
        {platform === 'apple' ? (
          <ol>
            <li>Open the iPhone <strong>Shortcuts</strong> app and query <strong>Today&apos;s Steps</strong> from Apple Health.</li>
            <li>Save a simple <code>YYYY-MM-DD,steps</code> CSV file to Files (or export from a Health export app).</li>
            <li>Tap <strong>Import steps CSV</strong> below to bring your Apple Health steps into Stay Fit.</li>
          </ol>
        ) : (
          <ol>
            <li>In <strong>Health Connect</strong> (or Google Fit Takeout), export your daily activity as CSV.</li>
            <li>Make sure each row includes a <code>YYYY-MM-DD</code> date and daily step count.</li>
            <li>Tap <strong>Import steps CSV</strong> below to merge those steps into your Stay Fit streak.</li>
          </ol>
        )}
      </div>

      <div className="backup-actions">
        <button
          type="button"
          className="primary compact"
          onClick={exportHealthCsv}
        >
          <Download size={14} /> Export Health CSV
        </button>
        <button
          type="button"
          className="outline compact"
          onClick={() => fileRef.current?.click()}
        >
          <Upload size={14} /> Import steps CSV
        </button>
        <button
          type="button"
          className="outline compact"
          onClick={() => void copyShortcutGuide()}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? 'Copied' : 'Copy setup steps'}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          style={{ display: 'none' }}
          onChange={e => void handleImportStepsCsv(e)}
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
    </section>
  );
}
