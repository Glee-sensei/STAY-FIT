import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  Crown,
  Dumbbell,
  Lock,
  Sparkles,
} from 'lucide-react';
import type {
  FitnessLevel,
  ProgrammeSummary,
  WorkoutProgramme,
} from '../../shared/programmes';
import type { SubscriptionTier } from '../../shared/plans';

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
  const [currentTier, setCurrentTier] = useState<SubscriptionTier>('free');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tierFilter, setTierFilter] = useState<'all' | 'unlocked'>('all');
  const [selectedLevel, setSelectedLevel] = useState<FitnessLevel>(level);
  const [preview, setPreview] = useState<WorkoutProgramme | null>(null);
  const [lockedNotice, setLockedNotice] = useState<{
    message: string;
    requiredTier: string;
  } | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);

  useEffect(() => {
    setSelectedLevel(level);
  }, [level]);

  useEffect(() => {
    let live = true;
    setLoading(true);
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
        setCurrentTier(data.currentTier || 'free');
        setSummaries(data.programmes || []);
      })
      .catch(err => {
        if (live) {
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
  }, [userId]);

  async function handleSelectProgramme(summary: ProgrammeSummary) {
    setLockedNotice(null);
    setError('');
    setOpeningId(summary.id);
    try {
      const res = await fetch(`/api/programmes/${encodeURIComponent(summary.id)}`, {
        headers: { 'x-stayfit-user': userId },
      });
      const data = await res.json();
      if (res.status === 403) {
        setPreview(null);
        setLockedNotice({
          message:
            data.error ||
            'Upgrade your membership tier to unlock this programme.',
          requiredTier: data.requiredTier || summary.requiredTier,
        });
        return;
      }
      if (!res.ok) {
        throw new Error(data.error || 'Could not open this programme.');
      }
      setPreview(data.programme as WorkoutProgramme);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to open programme.'
      );
    } finally {
      setOpeningId(null);
    }
  }

  const visible =
    tierFilter === 'unlocked'
      ? summaries.filter(item => !item.locked)
      : summaries;

  return (
    <>
      <div className="intro">
        <small>ZERO-EQUIPMENT HOME LIBRARY · 8 CATEGORIES</small>
        <h1>Programmes built for real homes.</h1>
        <p>
          Every session uses only your bodyweight and ordinary floor space — no
          gym, dumbbells, bands, or machines required.
        </p>
      </div>

      <div className="library-toolbar">
        <div className="filter-pills">
          <button
            type="button"
            className={tierFilter === 'all' ? 'filter-pill active' : 'filter-pill'}
            onClick={() => setTierFilter('all')}
          >
            All categories ({summaries.length})
          </button>
          <button
            type="button"
            className={
              tierFilter === 'unlocked' ? 'filter-pill active' : 'filter-pill'
            }
            onClick={() => setTierFilter('unlocked')}
          >
            Unlocked on {currentTier} ({summaries.filter(s => !s.locked).length})
          </button>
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
        <div className="chat-error" role="alert">
          <p>{error}</p>
        </div>
      )}

      {lockedNotice && (
        <div className="locked-banner">
          <div>
            <Lock size={17} />
            <div>
              <b>{lockedNotice.requiredTier.toUpperCase()} tier programme</b>
              <p>{lockedNotice.message}</p>
            </div>
          </div>
          <button
            type="button"
            className="primary compact"
            onClick={onOpenMembership}
          >
            <Crown size={14} /> View membership plans
          </button>
        </div>
      )}

      {loading ? (
        <div className="panel">
          <p className="muted">Loading zero-equipment programme library…</p>
        </div>
      ) : (
        <div className="programme-grid">
          {visible.map(item => {
            const isActive = item.id === activeProgrammeId;
            return (
              <article
                key={item.id}
                className={`programme-card ${item.locked ? 'is-locked' : ''} ${isActive ? 'is-active' : ''}`}
              >
                <div className="programme-card-top">
                  <span className="programme-category">{item.category}</span>
                  <span
                    className={`tier-badge tier-${item.requiredTier}`}
                  >
                    {item.locked && <Lock size={10} />}
                    {item.requiredTier}
                  </span>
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
                  {isActive ? (
                    <span className="programme-active-tag">
                      <CheckCircle2 size={13} /> Active plan
                    </span>
                  ) : (
                    <span className="programme-eq-tag">No equipment</span>
                  )}
                  <button
                    type="button"
                    className={
                      item.locked ? 'outline compact' : 'primary compact'
                    }
                    disabled={openingId === item.id}
                    onClick={() => handleSelectProgramme(item)}
                  >
                    {openingId === item.id
                      ? 'Checking…'
                      : item.locked
                        ? 'Unlock details'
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
                onClick={() => setPreview(null)}
              >
                Close
              </button>
              <button
                type="button"
                className="primary"
                onClick={() => {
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
