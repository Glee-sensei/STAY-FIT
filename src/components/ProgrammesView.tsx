import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  CloudOff,
  Crown,
  Download,
  Dumbbell,
  Lock,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  FitnessLevel,
  ProgrammeSummary,
  WorkoutProgramme,
} from '../../shared/programmes';
import type { SubscriptionTier } from '../../shared/plans';
import {
  cacheProgrammeSummaries,
  getOfflineProgramme,
  loadCachedProgrammeSummaries,
  loadOfflineProgrammes,
  removeOfflineProgramme,
  saveProgrammeOffline,
  type OfflineProgrammeEntry,
} from '../lib/offline-programmes';
import { ProgrammeSkeletonGrid } from './SkeletonCards';

export default function ProgrammesView({
  userId,
  level,
  activeProgrammeId,
  onStartProgramme,
  onOpenMembership,
}: {
  userId: string;
  level: FitnessLevel;
  activeProgrammeId: string;
  onStartProgramme: (programme: WorkoutProgramme, level: FitnessLevel) => void;
  onOpenMembership: () => void;
}) {
  const [summaries, setSummaries] = useState<ProgrammeSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [offlineMode, setOfflineMode] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [offlineMap, setOfflineMap] = useState<Record<string, OfflineProgrammeEntry>>(
    loadOfflineProgrammes
  );
  const [savingAll, setSavingAll] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [selectedLevel, setSelectedLevel] = useState<FitnessLevel>(level);
  const [preview, setPreview] = useState<WorkoutProgramme | null>(null);
  const [lockedNotice, setLockedNotice] = useState<{
    message: string;
    requiredTier: string;
  } | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    setSelectedLevel(level);
  }, [level]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    setError('');
    fetch('/api/programmes', {
      headers: { 'x-stayfit-user': userId },
    })
      .then(async res => {
        if (!res.ok) throw new Error('Could not load workout programmes.');
        const data = (await res.json()) as {
          currentTier: SubscriptionTier;
          programmes: ProgrammeSummary[];
        };
        if (!live) return;
        const list = data.programmes || [];
        setSummaries(list);
        cacheProgrammeSummaries(list);
        setOfflineMode(false);
      })
      .catch(err => {
        if (!live) return;
        const cached = loadCachedProgrammeSummaries();
        const savedEntries: ProgrammeSummary[] = Object.values(
          loadOfflineProgrammes()
        ).map(entry => {
          const p = entry.programme;
          return {
            id: p.id,
            title: p.title,
            subtitle: p.subtitle,
            category: p.category,
            description: p.description,
            durationMinutes: p.durationMinutes,
            frequencyLabel: p.frequencyLabel,
            equipment: p.equipment,
            exerciseCount: p.exercises.length,
            phases: Array.from(new Set(p.exercises.map(ex => ex.phase))),
            requiredTier: p.requiredTier,
            locked: false,
          };
        });
        if (cached.length > 0 || savedEntries.length > 0) {
          setSummaries(cached.length >= savedEntries.length ? cached : savedEntries);
          setOfflineMode(true);
          setError('');
        } else {
          setError(
            err instanceof Error ? err.message : 'Unable to load library.'
          );
        }
      })
      .finally(() => {
        if (live) setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [userId, reloadTick]);

  async function fetchFullProgramme(summaryId: string): Promise<WorkoutProgramme> {
    const res = await fetch(`/api/programmes/${encodeURIComponent(summaryId)}`, {
      headers: { 'x-stayfit-user': userId },
    });
    const data = await res.json();
    if (res.status === 403) {
      const err = new Error(
        data.error || 'Upgrade your membership tier to unlock this programme.'
      ) as Error & { status?: number; requiredTier?: string };
      err.status = 403;
      err.requiredTier = data.requiredTier;
      throw err;
    }
    if (!res.ok) {
      throw new Error(data.error || 'Could not open this programme.');
    }
    return data.programme as WorkoutProgramme;
  }

  async function handleSelectProgramme(summary: ProgrammeSummary) {
    setLockedNotice(null);
    setError('');
    setOpeningId(summary.id);
    try {
      const programme = await fetchFullProgramme(summary.id);
      setPreview(programme);
      setOfflineMode(false);
    } catch (err) {
      const typed = err as Error & { status?: number; requiredTier?: string };
      if (typed.status === 403) {
        setPreview(null);
        setLockedNotice({
          message: typed.message,
          requiredTier: typed.requiredTier || summary.requiredTier,
        });
        return;
      }
      const saved = getOfflineProgramme(summary.id);
      if (saved) {
        setPreview(saved);
        setOfflineMode(true);
      } else {
        setError(
          err instanceof Error
            ? `${err.message} Save programmes while online for offline workouts.`
            : 'Unable to open programme.'
        );
      }
    } finally {
      setOpeningId(null);
    }
  }

  async function toggleSaveOffline(summaryId: string) {
    if (offlineMap[summaryId]) {
      setOfflineMap(removeOfflineProgramme(summaryId));
      return;
    }
    setSavingId(summaryId);
    setError('');
    try {
      const programme = await fetchFullProgramme(summaryId);
      setOfflineMap(saveProgrammeOffline(programme));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Connect to the internet to save this programme offline.'
      );
    } finally {
      setSavingId(null);
    }
  }

  async function handleSaveAllOffline() {
    if (summaries.length === 0) return;
    setSavingAll(true);
    setError('');
    let nextMap = offlineMap;
    let failed = 0;
    for (const s of summaries) {
      if (nextMap[s.id]) continue;
      try {
        const programme = await fetchFullProgramme(s.id);
        nextMap = saveProgrammeOffline(programme);
        setOfflineMap(nextMap);
      } catch {
        failed += 1;
      }
    }
    if (failed > 0) {
      setError(`Could not save ${failed} programme(s) right now. Check your connection and retry.`);
    }
    setSavingAll(false);
  }

  const savedCount = Object.keys(offlineMap).length;
  const visible = savedOnly
    ? summaries.filter(item => Boolean(offlineMap[item.id]))
    : summaries;

  return (
    <>
      <div className="intro">
        <small>FREE ACCESS YEAR · OFFLINE-READY HOME LIBRARY</small>
        <h1>Programmes built for real homes.</h1>
        <p>
          Every programme is free with zero equipment. Save favourites offline so
          you can train anytime — even with weak signal or airplane mode.
        </p>
      </div>

      {offlineMode && (
        <div className="offline-library-banner" role="status">
          <div>
            <CloudOff size={16} />
            <span>
              Viewing cached offline library ({savedCount} full workout
              {savedCount === 1 ? '' : 's'} saved on this device).
            </span>
          </div>
          <button
            type="button"
            className="outline compact"
            onClick={() => setReloadTick(t => t + 1)}
          >
            <RefreshCw size={13} /> Retry online
          </button>
        </div>
      )}

      <div className="library-toolbar">
        <div className="filter-pills">
          <button
            type="button"
            className={!savedOnly ? 'filter-pill active' : 'filter-pill'}
            onClick={() => setSavedOnly(false)}
          >
            All ({summaries.length})
          </button>
          <button
            type="button"
            className={savedOnly ? 'filter-pill active' : 'filter-pill'}
            onClick={() => setSavedOnly(true)}
          >
            <Download size={12} /> Saved offline ({savedCount})
          </button>
          {summaries.length > savedCount && !offlineMode && (
            <button
              type="button"
              className="outline compact"
              disabled={savingAll}
              onClick={() => void handleSaveAllOffline()}
            >
              <Download size={13} /> {savingAll ? 'Saving all…' : 'Save all offline'}
            </button>
          )}
        </div>

        <div className="level-switch" aria-label="Preview difficulty level">
          {(['Beginner', 'Intermediate', 'Advanced'] as FitnessLevel[]).map(
            lvl => (
              <button
                key={lvl}
                type="button"
                className={
                  selectedLevel === lvl ? 'level-btn active' : 'level-btn'
                }
                onClick={() => setSelectedLevel(lvl)}
              >
                {lvl}
              </button>
            )
          )}
        </div>
      </div>

      {error && (
        <div className="chat-error retry-error-row" role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="outline compact"
            onClick={() => setReloadTick(t => t + 1)}
          >
            <RefreshCw size={13} /> Retry
          </button>
        </div>
      )}

      {lockedNotice && (
        <div className="locked-banner">
          <div>
            <Lock size={17} />
            <div>
              <b>{lockedNotice.requiredTier.toUpperCase()} programme</b>
              <p>{lockedNotice.message}</p>
            </div>
          </div>
          <button
            type="button"
            className="primary compact"
            onClick={onOpenMembership}
          >
            <Crown size={14} /> Share plan interest
          </button>
        </div>
      )}

      {loading ? (
        <ProgrammeSkeletonGrid count={6} />
      ) : visible.length === 0 ? (
        <div className="panel offline-empty">
          <Download size={24} />
          <h3>{savedOnly ? 'No offline programmes saved yet' : 'No programmes found'}</h3>
          <p className="muted">
            {savedOnly
              ? 'Tap “Save offline” on any programme card so it stays ready without internet.'
              : 'Reconnect and tap Retry to reload the Stay Fit library.'}
          </p>
          {savedOnly && (
            <button
              type="button"
              className="primary compact"
              onClick={() => setSavedOnly(false)}
            >
              Browse all programmes
            </button>
          )}
        </div>
      ) : (
        <div className="programme-grid">
          {visible.map(item => {
            const isActive = item.id === activeProgrammeId;
            const isSaved = Boolean(offlineMap[item.id]);
            return (
              <article
                key={item.id}
                className={`programme-card ${item.locked ? 'is-locked' : ''} ${isActive ? 'is-active' : ''}`}
              >
                <div className="programme-card-top">
                  <span className="programme-category">{item.category}</span>
                  <div className="card-badge-group">
                    {isSaved && (
                      <span className="offline-saved-badge">
                        <CheckCircle2 size={10} /> Offline
                      </span>
                    )}
                    <span
                      className={`tier-badge ${item.locked ? `tier-${item.requiredTier}` : 'tier-free'}`}
                    >
                      {item.locked && <Lock size={10} />}
                      {item.locked ? item.requiredTier : 'Free'}
                    </span>
                  </div>
                </div>
                <h3>{item.title}</h3>
                <p className="programme-sub">{item.description}</p>
                <div className="programme-meta">
                  <span>
                    <Clock size={12} /> {item.durationMinutes} min
                  </span>
                  <span>
                    <Dumbbell size={12} /> {item.exerciseCount} exercises
                  </span>
                  <span>{item.frequencyLabel}</span>
                </div>
                <div className="programme-card-foot">
                  <button
                    type="button"
                    className={`offline-save-btn ${isSaved ? 'saved' : ''}`}
                    disabled={savingId === item.id}
                    onClick={() => void toggleSaveOffline(item.id)}
                    aria-label={isSaved ? `Remove ${item.title} from offline` : `Save ${item.title} offline`}
                  >
                    {isSaved ? <Trash2 size={12} /> : <Download size={12} />}
                    {savingId === item.id
                      ? 'Saving…'
                      : isSaved
                        ? 'Saved'
                        : 'Save offline'}
                  </button>
                  <button
                    type="button"
                    className={
                      item.locked ? 'outline compact' : 'primary compact'
                    }
                    disabled={openingId === item.id}
                    onClick={() => handleSelectProgramme(item)}
                  >
                    {openingId === item.id
                      ? 'Opening…'
                      : isActive
                        ? 'Continue'
                        : 'Preview & start'}
                    <ChevronRight size={13} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {preview && (
        <div
          className="backdrop"
          role="presentation"
          onClick={e => {
            if (e.target === e.currentTarget) setPreview(null);
          }}
        >
          <section
            className="modal programme-modal"
            role="dialog"
            aria-modal="true"
            aria-label={preview.title}
          >
            <small>{preview.category.toUpperCase()} · {selectedLevel.toUpperCase()}</small>
            <h2>{preview.title}</h2>
            <p>{preview.description}</p>
            <div className="programme-meta modal-meta">
              <span>
                <Clock size={13} /> {preview.durationMinutes} min
              </span>
              <span>{preview.frequencyLabel}</span>
              <span>{preview.equipment}</span>
            </div>

            <div className="preview-block">
              <small>4-WEEK PROGRESSION ROADMAP</small>
              <div className="progression-grid">
                {preview.progression.map(week => (
                  <div key={week.week} className="progression-item">
                    <b>Week {week.week}: {week.title}</b>
                    <span>{week.guidance}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="preview-block">
              <small>STRUCTURED SESSION ({preview.exercises.length} MOVEMENTS)</small>
              <div className="preview-ex-list">
                {preview.exercises.map(ex => (
                  <div key={ex.id} className="preview-ex-row">
                    <span className={`phase-pill phase-${ex.phase}`}>
                      {ex.phase}
                    </span>
                    <div>
                      <b>{ex.name}</b>
                      <small>{ex.purpose}</small>
                    </div>
                    <strong>{ex.prescriptionByLevel[selectedLevel].label}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="actions modal-actions">
              <button
                type="button"
                className="outline"
                onClick={() => {
                  if (offlineMap[preview.id]) {
                    setOfflineMap(removeOfflineProgramme(preview.id));
                  } else {
                    setOfflineMap(saveProgrammeOffline(preview));
                  }
                }}
              >
                <Download size={15} />
                {offlineMap[preview.id] ? 'Remove offline copy' : 'Save for offline'}
              </button>
              <button
                type="button"
                className="primary"
                onClick={() => {
                  // Auto-cache active workout so it stays available mid-session offline
                  setOfflineMap(saveProgrammeOffline(preview));
                  onStartProgramme(preview, selectedLevel);
                  setPreview(null);
                }}
              >
                <Sparkles size={15} /> Start {selectedLevel} session
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
