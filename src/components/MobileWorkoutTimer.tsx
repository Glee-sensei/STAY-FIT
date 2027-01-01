import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FastForward,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
  Sun,
} from 'lucide-react';

export interface FocusExerciseItem {
  id: string;
  name: string;
  phase: string;
  prescription: string;
  sets: number;
  reps: number;
  pace: number;
  restSeconds: number;
  cue: string;
}

type WakeLockSentinelLike = {
  release: () => Promise<void>;
};

function playCueTone(kind: 'tick' | 'switch' | 'done', muted: boolean) {
  if (muted || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    const freq = kind === 'done' ? 784 : kind === 'switch' ? 587 : 440;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
    osc.start();
    osc.stop(ctx.currentTime + 0.19);
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 260);
  } catch {
    // Audio cue unavailable on this device.
  }
}

function vibratePhone(pattern: number | number[]) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Ignore unsupported vibration API.
  }
}

export default function MobileWorkoutTimer({
  open,
  onClose,
  exercises,
  initialExerciseId,
  completedIds,
  onMarkComplete,
}: {
  open: boolean;
  onClose: () => void;
  exercises: FocusExerciseItem[];
  initialExerciseId?: string | null;
  completedIds: string[];
  onMarkComplete: (exerciseId: string, exerciseName: string) => void;
}) {
  const startIndex = (() => {
    if (initialExerciseId) {
      const found = exercises.findIndex(e => e.id === initialExerciseId);
      if (found >= 0) return found;
    }
    const nextTodo = exercises.findIndex(e => !completedIds.includes(e.id));
    return nextTodo >= 0 ? nextTodo : 0;
  })();

  const [exIndex, setExIndex] = useState(startIndex);
  const [phase, setPhase] = useState<'work' | 'rest' | 'done'>('work');
  const [setNum, setSetNum] = useState(1);
  const [secondsLeft, setSecondsLeft] = useState(exercises[startIndex]?.pace || 30);
  const [running, setRunning] = useState(false);
  const [muted, setMuted] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);

  const exercise = exercises[exIndex] || exercises[0];
  const nextExercise = exercises[exIndex + 1] || null;
  const totalDuration =
    phase === 'rest'
      ? Math.max(10, exercise?.restSeconds || 30)
      : Math.max(5, exercise?.pace || 30);

  // Sync starting exercise whenever modal opens
  useEffect(() => {
    if (!open) {
      setRunning(false);
      return;
    }
    const idx = (() => {
      if (initialExerciseId) {
        const found = exercises.findIndex(e => e.id === initialExerciseId);
        if (found >= 0) return found;
      }
      const nextTodo = exercises.findIndex(e => !completedIds.includes(e.id));
      return nextTodo >= 0 ? nextTodo : 0;
    })();
    setExIndex(idx);
    setPhase('work');
    setSetNum(1);
    setSecondsLeft(exercises[idx]?.pace || 30);
    setRunning(false);
  }, [open, initialExerciseId]);

  // Keep phone screen awake while timer is open & running
  useEffect(() => {
    let active = true;
    const nav = navigator as unknown as {
      wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (open && running && nav.wakeLock?.request) {
      nav.wakeLock
        .request('screen')
        .then(sentinel => {
          if (!active) {
            void sentinel.release().catch(() => {});
            return;
          }
          wakeLockRef.current = sentinel;
          setWakeLockActive(true);
        })
        .catch(() => setWakeLockActive(false));
    } else if (wakeLockRef.current) {
      void wakeLockRef.current.release().catch(() => {});
      wakeLockRef.current = null;
      setWakeLockActive(false);
    }
    return () => {
      active = false;
      if (wakeLockRef.current) {
        void wakeLockRef.current.release().catch(() => {});
        wakeLockRef.current = null;
        setWakeLockActive(false);
      }
    };
  }, [open, running]);

  // Main countdown loop
  useEffect(() => {
    if (!open || !running || !exercise) return;
    const id = window.setInterval(() => {
      setSecondsLeft(prev => {
        if (prev > 1) {
          if (prev <= 4) playCueTone('tick', muted);
          return prev - 1;
        }
        // Phase transition
        if (phase === 'work') {
          if (setNum < exercise.sets) {
            const restLen = Math.max(15, exercise.restSeconds || 30);
            playCueTone('switch', muted);
            vibratePhone([120, 80, 120]);
            setPhase('rest');
            return restLen;
          }
          playCueTone('done', muted);
          vibratePhone([180, 80, 260]);
          setPhase('done');
          setRunning(false);
          return 0;
        }
        // Finished rest -> start next set
        playCueTone('switch', muted);
        vibratePhone(150);
        setSetNum(s => Math.min(exercise.sets, s + 1));
        setPhase('work');
        return exercise.pace;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [open, running, phase, setNum, exercise, muted]);

  if (!open || !exercise) return null;

  const pct =
    phase === 'done'
      ? 100
      : Math.max(0, Math.min(100, Math.round(((totalDuration - secondsLeft) / totalDuration) * 100)));
  const radius = 92;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (pct / 100) * circumference;
  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const timeText =
    secondsLeft >= 60 ? `${mins}:${String(secs).padStart(2, '0')}` : String(secondsLeft);
  const isAlreadyDone = completedIds.includes(exercise.id);

  function goToExercise(idx: number) {
    const safeIdx = Math.max(0, Math.min(exercises.length - 1, idx));
    setExIndex(safeIdx);
    setPhase('work');
    setSetNum(1);
    setSecondsLeft(exercises[safeIdx]?.pace || 30);
    setRunning(false);
  }

  function handleSkipPhase() {
    if (phase === 'work' && setNum < exercise.sets) {
      setPhase('rest');
      setSecondsLeft(Math.max(15, exercise.restSeconds || 30));
    } else if (phase === 'rest') {
      setPhase('work');
      setSetNum(s => Math.min(exercise.sets, s + 1));
      setSecondsLeft(exercise.pace);
    } else {
      setPhase('done');
      setSecondsLeft(0);
      setRunning(false);
    }
  }

  function handleCompleteAndNext() {
    if (!isAlreadyDone) {
      onMarkComplete(exercise.id, exercise.name);
      vibratePhone([100, 60, 140]);
    }
    if (exIndex + 1 < exercises.length) {
      goToExercise(exIndex + 1);
    } else {
      onClose();
    }
  }

  return (
    <div
      className={`focus-timer-overlay phase-${phase}`}
      role="dialog"
      aria-modal="true"
      aria-label={`Workout timer: ${exercise.name}`}
    >
      <div className="focus-timer-inner">
        <div className="focus-timer-top">
          <div>
            <small>
              EXERCISE {exIndex + 1} OF {exercises.length} ·{' '}
              {exercise.phase.toUpperCase()}
            </small>
            <h2>{exercise.name}</h2>
          </div>
          <div className="focus-timer-top-actions">
            <button
              type="button"
              className="timer-icon-btn"
              aria-label={muted ? 'Unmute audio cues' : 'Mute audio cues'}
              onClick={() => setMuted(m => !m)}
            >
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <button
              type="button"
              className="timer-icon-btn"
              aria-label="Close focus timer"
              onClick={onClose}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="focus-timer-badges">
          <span className="focus-phase-chip">
            {phase === 'rest'
              ? 'REST & BREATHE'
              : phase === 'done'
                ? 'EXERCISE COMPLETE'
                : `SET ${setNum} OF ${exercise.sets}`}
          </span>
          <span className="focus-rx-chip">{exercise.prescription}</span>
          {wakeLockActive && (
            <span className="focus-wake-chip">
              <Sun size={11} /> Screen awake
            </span>
          )}
        </div>

        <div className="focus-ring-wrap">
          <svg width="224" height="224" viewBox="0 0 224 224">
            <circle
              cx="112"
              cy="112"
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.14)"
              strokeWidth="12"
            />
            <circle
              cx="112"
              cy="112"
              r={radius}
              fill="none"
              stroke={phase === 'rest' ? '#9be0ff' : '#c9ed83'}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              transform="rotate(-90 112 112)"
            />
          </svg>
          <div className="focus-ring-center">
            <small>
              {phase === 'rest' ? 'REST SECONDS' : phase === 'done' ? 'ALL SETS' : 'SECONDS LEFT'}
            </small>
            <strong>{phase === 'done' ? '✓' : timeText}</strong>
            <span>
              {phase === 'done'
                ? 'Nice work!'
                : phase === 'work'
                  ? `Rep target: ${exercise.reps}`
                  : `Next: Set ${Math.min(exercise.sets, setNum + 1)}`}
            </span>
          </div>
        </div>

        <p className="focus-cue">{exercise.cue}</p>

        <div className="focus-adjust-row">
          <button
            type="button"
            className="focus-ghost-btn"
            disabled={phase === 'done'}
            onClick={() => setSecondsLeft(s => Math.max(5, s - 15))}
          >
            <Minus size={14} /> 15s
          </button>
          <button
            type="button"
            className="focus-ghost-btn"
            onClick={() => {
              setPhase('work');
              setSetNum(1);
              setSecondsLeft(exercise.pace);
              setRunning(false);
            }}
          >
            <RotateCcw size={14} /> Reset
          </button>
          <button
            type="button"
            className="focus-ghost-btn"
            disabled={phase === 'done'}
            onClick={() => setSecondsLeft(s => Math.min(600, s + 15))}
          >
            <Plus size={14} /> 15s
          </button>
        </div>

        <div className="focus-primary-controls">
          <button
            type="button"
            className="focus-play-btn"
            onClick={() => {
              if (phase === 'done') {
                setPhase('work');
                setSetNum(1);
                setSecondsLeft(exercise.pace);
                setRunning(true);
              } else {
                setRunning(r => !r);
              }
            }}
          >
            {running ? <Pause size={22} /> : <Play size={22} />}
            {phase === 'done' ? 'Restart' : running ? 'Pause' : 'Start'}
          </button>
          <button
            type="button"
            className="focus-secondary-btn"
            onClick={handleSkipPhase}
          >
            <FastForward size={16} />
            {phase === 'rest' ? 'Start set' : setNum < exercise.sets ? 'Rest now' : 'Finish'}
          </button>
        </div>

        <button
          type="button"
          className="focus-done-btn"
          onClick={handleCompleteAndNext}
        >
          <CheckCircle2 size={18} />
          {isAlreadyDone
            ? nextExercise
              ? `Next: ${nextExercise.name}`
              : 'Close timer'
            : nextExercise
              ? `Done — next: ${nextExercise.name}`
              : 'Mark final exercise complete'}
        </button>

        {nextExercise && (
          <div className="focus-next-preview">
            <small>UP NEXT</small>
            <span>
              {nextExercise.name} · {nextExercise.prescription}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
