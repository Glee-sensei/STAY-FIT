import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Flame,
  Footprints,
  Pause,
  Play,
  Plus,
  Target,
  Trash2,
  Trophy,
  Zap,
} from 'lucide-react';
import {
  computeStepStreak,
  estimateActiveMinutes,
  estimateDistanceKm,
  getLast7DaysSteps,
  getTodayKey,
  getWeekKey,
  type CustomChallenge,
  type StepsState,
} from '../lib/steps-store';
import { trackEvent } from '../lib/analytics-client';

const PRESET_GOALS = [4000, 6000, 8000, 10000, 12000];

interface BuiltInChallenge {
  id: string;
  title: string;
  description: string;
  cadence: 'daily' | 'weekly';
  target: number;
  current: number;
  unit: string;
  manualCheck?: boolean;
  bonusSteps?: number;
}

export default function StepsChallengesView({
  userId,
  state,
  onChange,
  waterMl,
  workoutsThisWeek,
  onNotify,
}: {
  userId: string;
  state: StepsState;
  onChange: (next: StepsState) => void;
  waterMl: number;
  workoutsThisWeek: number;
  onNotify: (msg: string) => void;
}) {
  const todayKey = getTodayKey();
  const weekKey = getWeekKey();
  const todaySteps = Math.max(0, Math.round(state.byDate[todayKey] || 0));
  const goal = state.dailyGoal;
  const pct = Math.min(100, goal > 0 ? Math.round((todaySteps / goal) * 100) : 0);
  const streak = computeStepStreak(state);
  const last7 = getLast7DaysSteps(state);
  const activeStepDaysThisWeek = last7.filter(d => d.steps >= 1000).length;

  const [manualInput, setManualInput] = useState('');
  const [goalInput, setGoalInput] = useState(String(goal));
  const [motionActive, setMotionActive] = useState(false);
  const [motionStatus, setMotionStatus] = useState('');

  // Custom challenge form state
  const [cTitle, setCTitle] = useState('');
  const [cTarget, setCTarget] = useState('100');
  const [cUnit, setCUnit] = useState('steps');

  const lastStepTsRef = useRef(0);
  const prevMagRef = useRef(9.8);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    setGoalInput(String(state.dailyGoal));
  }, [state.dailyGoal]);

  function updateSteps(newTotal: number) {
    const safeTotal = Math.max(0, Math.min(200000, Math.round(newTotal)));
    const prev = stateRef.current;
    const hitNow = safeTotal >= prev.dailyGoal;
    const alreadyAwarded = prev.awardedGoalDates.includes(todayKey);

    const next: StepsState = {
      ...prev,
      byDate: { ...prev.byDate, [todayKey]: safeTotal },
      awardedGoalDates:
        hitNow && !alreadyAwarded
          ? [...prev.awardedGoalDates, todayKey]
          : prev.awardedGoalDates,
    };
    onChange(next);

    if (hitNow && !alreadyAwarded) {
      trackEvent(userId, 'step_goal_completed');
      onNotify(
        `Daily step target crushed (${safeTotal.toLocaleString()} steps)! +15 leaderboard pts.`
      );
    }
  }

  function addSteps(amount: number) {
    const cur = stateRef.current.byDate[todayKey] || 0;
    updateSteps(cur + amount);
  }

  // Live DeviceMotion accelerometer step counter (with iOS 13+ permission request)
  useEffect(() => {
    if (!motionActive) return;

    const handleMotion = (event: DeviceMotionEvent) => {
      const acc = event.accelerationIncludingGravity || event.acceleration;
      if (!acc) return;
      const x = acc.x ?? 0;
      const y = acc.y ?? 0;
      const z = acc.z ?? 0;
      const mag = Math.sqrt(x * x + y * y + z * z);
      const delta = mag - prevMagRef.current;
      prevMagRef.current = mag;

      const now = Date.now();
      // Threshold tuned for normal walking cadence without excessive false positives
      if (delta > 2.6 && now - lastStepTsRef.current > 330) {
        lastStepTsRef.current = now;
        addSteps(1);
      }
    };

    window.addEventListener('devicemotion', handleMotion);
    return () => window.removeEventListener('devicemotion', handleMotion);
  }, [motionActive, todayKey]);

  async function toggleMotionCounter() {
    if (motionActive) {
      setMotionActive(false);
      setMotionStatus('Live step counter paused.');
      return;
    }
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      setMotionStatus(
        'Motion sensor not available on this device — use the quick-add buttons below.'
      );
      return;
    }
    const DM = DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof DM.requestPermission === 'function') {
      try {
        const perm = await DM.requestPermission();
        if (perm !== 'granted') {
          setMotionStatus(
            'Motion permission was declined. You can still log steps manually below.'
          );
          return;
        }
      } catch {
        setMotionStatus(
          'Motion permission could not be requested. Log steps manually below.'
        );
        return;
      }
    }
    setMotionActive(true);
    setMotionStatus(
      'Counting steps while Stay Fit stays open. Put your phone in your pocket or walk around home.'
    );
  }

  function applyCustomGoal(nextGoal: number) {
    if (!Number.isFinite(nextGoal) || nextGoal < 1000 || nextGoal > 50000) {
      onNotify('Choose a daily step goal between 1,000 and 50,000.');
      return;
    }
    onChange({ ...state, dailyGoal: Math.round(nextGoal) });
    onNotify(`Daily step target set to ${Math.round(nextGoal).toLocaleString()} steps.`);
  }

  const dailyDoneIds = state.completedChallengesByDate[todayKey] || [];
  const weeklyDoneIds = state.completedWeeklyByKey[weekKey] || [];

  const builtInChallenges: BuiltInChallenge[] = [
    {
      id: 'morning_walk',
      title: '5-minute morning walk',
      description: 'Take a brisk walk around your room, yard, or street.',
      cadence: 'daily',
      target: 1,
      current: dailyDoneIds.includes('morning_walk') ? 1 : 0,
      unit: 'done',
      manualCheck: true,
      bonusSteps: 500,
    },
    {
      id: 'indoor_march',
      title: 'Living-room march (200 steps)',
      description: 'Rain-friendly mini boost — march in place with high energy.',
      cadence: 'daily',
      target: 1,
      current: dailyDoneIds.includes('indoor_march') ? 1 : 0,
      unit: 'done',
      manualCheck: true,
      bonusSteps: 200,
    },
    {
      id: 'hit_step_goal',
      title: `Daily target (${goal.toLocaleString()} steps)`,
      description: 'Hit your personal daily step goal before midnight.',
      cadence: 'daily',
      target: goal,
      current: Math.min(goal, todaySteps),
      unit: 'steps',
    },
    {
      id: 'ten_k_day',
      title: '10,000-step day',
      description: 'Classic all-day movement milestone — zero equipment.',
      cadence: 'daily',
      target: 10000,
      current: Math.min(10000, todaySteps),
      unit: 'steps',
    },
    {
      id: 'hydration_hero',
      title: 'Hydration hero',
      description: 'Log at least 2,000 ml of water alongside your steps today.',
      cadence: 'daily',
      target: 2000,
      current: Math.min(2000, waterMl),
      unit: 'ml',
    },
    {
      id: 'streak_spark',
      title: '3-day step streak',
      description: 'Hit your daily step target 3 days in a row.',
      cadence: 'weekly',
      target: 3,
      current: Math.min(3, streak),
      unit: 'days',
    },
    {
      id: 'three_workout_week',
      title: '3-workout week',
      description: 'Complete 3 home workouts this week to build consistency.',
      cadence: 'weekly',
      target: 3,
      current: Math.min(3, workoutsThisWeek),
      unit: 'workouts',
    },
    {
      id: 'five_day_mover',
      title: '5-day active mover',
      description: 'Log at least 1,000 steps on 5 different days this week.',
      cadence: 'weekly',
      target: 5,
      current: Math.min(5, activeStepDaysThisWeek),
      unit: 'days',
    },
  ];

  function completeBuiltIn(ch: BuiltInChallenge) {
    if (ch.cadence === 'daily') {
      if (dailyDoneIds.includes(ch.id)) return;
      const nextByDate = {
        ...state.completedChallengesByDate,
        [todayKey]: [...dailyDoneIds, ch.id],
      };
      const updatedSteps = ch.bonusSteps ? todaySteps + ch.bonusSteps : todaySteps;
      const hitGoal = updatedSteps >= state.dailyGoal;
      const alreadyAwarded = state.awardedGoalDates.includes(todayKey);
      onChange({
        ...state,
        byDate: ch.bonusSteps
          ? { ...state.byDate, [todayKey]: updatedSteps }
          : state.byDate,
        completedChallengesByDate: nextByDate,
        awardedGoalDates:
          hitGoal && !alreadyAwarded
            ? [...state.awardedGoalDates, todayKey]
            : state.awardedGoalDates,
      });
      trackEvent(userId, 'challenge_completed', { programmeTitle: ch.title });
      onNotify(
        `Challenge complete: ${ch.title}!${ch.bonusSteps ? ` +${ch.bonusSteps} steps logged.` : ''} +20 leaderboard pts.`
      );
    } else {
      if (weeklyDoneIds.includes(ch.id)) return;
      onChange({
        ...state,
        completedWeeklyByKey: {
          ...state.completedWeeklyByKey,
          [weekKey]: [...weeklyDoneIds, ch.id],
        },
      });
      trackEvent(userId, 'challenge_completed', { programmeTitle: ch.title });
      onNotify(`Weekly challenge complete: ${ch.title}! +20 leaderboard pts.`);
    }
  }

  function addCustomChallenge(e: React.FormEvent) {
    e.preventDefault();
    const title = cTitle.trim().slice(0, 60);
    const target = Math.max(1, Math.min(100000, Math.round(Number(cTarget) || 0)));
    const unit = cUnit.trim().slice(0, 16) || 'reps';
    if (!title) return;
    const item: CustomChallenge = {
      id: 'cc_' + Date.now().toString(36),
      title,
      target,
      progress: 0,
      unit,
      createdAt: new Date().toISOString(),
    };
    onChange({
      ...state,
      customChallenges: [item, ...state.customChallenges].slice(0, 20),
    });
    setCTitle('');
    onNotify(`Custom challenge added: ${title}`);
  }

  function bumpCustomChallenge(id: string, delta: number) {
    let justCompletedTitle = '';
    const next = state.customChallenges.map(item => {
      if (item.id !== id) return item;
      const wasDone = item.progress >= item.target;
      const progress = Math.max(0, Math.min(item.target, item.progress + delta));
      if (!wasDone && progress >= item.target) {
        justCompletedTitle = item.title;
      }
      return { ...item, progress };
    });
    onChange({ ...state, customChallenges: next });
    if (justCompletedTitle) {
      trackEvent(userId, 'challenge_completed', { programmeTitle: justCompletedTitle });
      onNotify(`Challenge crushed: ${justCompletedTitle}! +20 leaderboard pts.`);
    }
  }

  function deleteCustomChallenge(id: string) {
    onChange({
      ...state,
      customChallenges: state.customChallenges.filter(c => c.id !== id),
    });
  }

  // SVG progress ring metrics
  const radius = 64;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (pct / 100) * circumference;
  const maxBar = Math.max(goal, ...last7.map(d => d.steps), 1000);
  const completedCount =
    builtInChallenges.filter(c => c.current >= c.target).length +
    state.customChallenges.filter(c => c.progress >= c.target).length;

  return (
    <>
      <div className="intro">
        <small>DAILY MOVEMENT · ZERO-EQUIPMENT CHALLENGES</small>
        <h1>Steps, targets &amp; fun challenges.</h1>
        <p>
          Build a daily movement habit at home or outdoors. Track steps live on
          mobile or log totals in one tap, and turn consistency into weekly
          leaderboard points.
        </p>
      </div>

      <div className="columns">
        {/* Daily Steps Ring + Live Motion Counter */}
        <section className="panel steps-hero-panel">
          <div className="style-row-head">
            <div>
              <small>TODAY&apos;S STEPS</small>
              <h3>{todaySteps >= goal ? 'Daily target crushed!' : 'Keep moving'}</h3>
            </div>
            <span className="streak-pill">
              <Flame size={13} /> {streak}-day streak
            </span>
          </div>

          <div className="steps-ring-row">
            <div className="steps-ring-wrap">
              <svg width="160" height="160" viewBox="0 0 160 160" aria-label={`Steps progress: ${pct}%`}>
                <circle
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="none"
                  stroke="#e7ece2"
                  strokeWidth="12"
                />
                <circle
                  cx="80"
                  cy="80"
                  r={radius}
                  fill="none"
                  stroke={todaySteps >= goal ? '#286648' : '#172e23'}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  transform="rotate(-90 80 80)"
                />
              </svg>
              <div className="steps-ring-center">
                <Footprints size={16} />
                <strong>{todaySteps.toLocaleString()}</strong>
                <span>/ {goal.toLocaleString()}</span>
              </div>
            </div>

            <div className="steps-stats-stack">
              <div>
                <small>PROGRESS</small>
                <b>{pct}%</b>
              </div>
              <div>
                <small>EST. DISTANCE</small>
                <b>{estimateDistanceKm(todaySteps)} km</b>
              </div>
              <div>
                <small>ACTIVE TIME</small>
                <b>~{estimateActiveMinutes(todaySteps)} min</b>
              </div>
            </div>
          </div>

          <div className="steps-motion-row">
            <button
              type="button"
              className={motionActive ? 'outline compact' : 'primary compact'}
              onClick={() => void toggleMotionCounter()}
            >
              {motionActive ? <Pause size={14} /> : <Play size={14} />}
              {motionActive ? 'Pause live counter' : 'Start live phone counter'}
            </button>
            <div className="steps-quick-btns">
              {[250, 500, 1000, 2500].map(amt => (
                <button
                  key={amt}
                  type="button"
                  className="outline compact"
                  onClick={() => addSteps(amt)}
                >
                  +{amt.toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          {motionStatus && (
            <p className="muted" style={{ fontSize: 11, marginTop: 8, marginBottom: 0 }}>
              {motionStatus}
            </p>
          )}

          <form
            className="steps-manual-form"
            onSubmit={e => {
              e.preventDefault();
              const val = Number(manualInput);
              if (!Number.isFinite(val) || val < 0) return;
              updateSteps(val);
              setManualInput('');
            }}
          >
            <input
              type="number"
              min="0"
              max="200000"
              placeholder="Set exact today total (e.g. 5400)"
              value={manualInput}
              onChange={e => setManualInput(e.target.value)}
            />
            <button type="submit" className="outline compact">
              Set total
            </button>
          </form>
        </section>

        {/* Daily Target & 7-Day History */}
        <section className="panel">
          <div className="style-row-head">
            <div>
              <small>7-DAY HISTORY &amp; GOAL</small>
              <h3>Your step rhythm</h3>
            </div>
            <span className="free-year-pill">
              <Trophy size={12} /> {completedCount} completed
            </span>
          </div>

          <div className="steps-week-bars">
            {last7.map(day => {
              const h = Math.max(6, Math.round((day.steps / maxBar) * 100));
              return (
                <div className="steps-day-col" key={day.dateKey}>
                  <small className="steps-day-val">
                    {day.steps >= 1000
                      ? `${(day.steps / 1000).toFixed(1)}k`
                      : day.steps}
                  </small>
                  <div className="steps-day-track">
                    <span
                      className={day.hitGoal ? 'hit' : ''}
                      style={{ height: `${h}%` }}
                      title={`${day.label}: ${day.steps.toLocaleString()} steps`}
                    />
                  </div>
                  <span className="steps-day-lbl">{day.label}</span>
                </div>
              );
            })}
          </div>

          <div className="goal-picker-block">
            <small>DAILY STEP TARGET</small>
            <div className="filter-pills">
              {PRESET_GOALS.map(g => (
                <button
                  key={g}
                  type="button"
                  className={goal === g ? 'filter-pill active' : 'filter-pill'}
                  onClick={() => applyCustomGoal(g)}
                >
                  {(g / 1000).toFixed(0)}k
                </button>
              ))}
            </div>
            <form
              className="steps-manual-form"
              onSubmit={e => {
                e.preventDefault();
                applyCustomGoal(Number(goalInput));
              }}
            >
              <input
                type="number"
                min="1000"
                max="50000"
                step="500"
                value={goalInput}
                onChange={e => setGoalInput(e.target.value)}
                aria-label="Custom daily step goal"
              />
              <button type="submit" className="outline compact">
                <Target size={13} /> Save goal
              </button>
            </form>
          </div>
          <p className="muted" style={{ fontSize: 11, marginTop: 10 }}>
            Distance and active time are estimated from average stride length
            (~0.76m/step).
          </p>
        </section>
      </div>

      {/* Fun Daily & Weekly Challenges */}
      <div className="section-title" style={{ marginTop: 22 }}>
        <div>
          <small>STAY FIT CHALLENGES · +20 LEADERBOARD PTS EACH</small>
          <h2>Daily &amp; weekly targets</h2>
        </div>
      </div>

      <div className="challenge-grid">
        {builtInChallenges.map(ch => {
          const isReached = ch.current >= ch.target;
          const alreadyClaimed =
            ch.cadence === 'daily'
              ? dailyDoneIds.includes(ch.id)
              : weeklyDoneIds.includes(ch.id);
          const progPct = Math.min(100, Math.round((ch.current / Math.max(1, ch.target)) * 100));
          return (
            <article
              key={ch.id}
              className={`challenge-card ${isReached ? 'is-done' : ''}`}
            >
              <div className="programme-card-top">
                <span className="programme-category">
                  {ch.cadence === 'daily' ? 'Daily challenge' : 'Weekly target'}
                </span>
                <span className={`tier-badge ${isReached ? 'tier-free' : 'tier-plus'}`}>
                  {isReached ? <CheckCircle2 size={10} /> : <Zap size={10} />}
                  {isReached ? 'Done' : '+20 pts'}
                </span>
              </div>
              <h3>{ch.title}</h3>
              <p className="programme-sub">{ch.description}</p>
              <div className="progress-track" style={{ marginTop: 8 }}>
                <span style={{ width: `${progPct}%` }} />
              </div>
              <div className="challenge-foot">
                <small>
                  {ch.current.toLocaleString()} / {ch.target.toLocaleString()} {ch.unit}
                </small>
                {ch.manualCheck && !isReached && (
                  <button
                    type="button"
                    className="primary compact"
                    onClick={() => completeBuiltIn(ch)}
                  >
                    Mark done {ch.bonusSteps ? `(+${ch.bonusSteps})` : ''}
                  </button>
                )}
                {!ch.manualCheck && isReached && !alreadyClaimed && (
                  <button
                    type="button"
                    className="primary compact"
                    onClick={() => completeBuiltIn(ch)}
                  >
                    Claim +20 pts
                  </button>
                )}
                {isReached && alreadyClaimed && (
                  <span className="programme-active-tag">
                    <CheckCircle2 size={13} /> Claimed
                  </span>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Custom Challenges */}
      <section className="panel" style={{ marginTop: 18 }}>
        <div className="style-row-head">
          <div>
            <small>MAKE IT YOURS</small>
            <h3>Create a personal challenge</h3>
          </div>
        </div>
        <form className="custom-challenge-form" onSubmit={addCustomChallenge}>
          <input
            type="text"
            placeholder="e.g., Afternoon stairs walk or 50 squats"
            maxLength={60}
            value={cTitle}
            onChange={e => setCTitle(e.target.value)}
            required
          />
          <input
            type="number"
            min="1"
            max="100000"
            value={cTarget}
            onChange={e => setCTarget(e.target.value)}
            aria-label="Challenge target number"
          />
          <input
            type="text"
            placeholder="Unit (steps, reps…)"
            maxLength={16}
            value={cUnit}
            onChange={e => setCUnit(e.target.value)}
          />
          <button type="submit" className="primary compact">
            <Plus size={14} /> Add challenge
          </button>
        </form>

        {state.customChallenges.length > 0 && (
          <div className="custom-challenge-list">
            {state.customChallenges.map(item => {
              const done = item.progress >= item.target;
              const stepAmt = item.target >= 500 ? 250 : item.target >= 50 ? 10 : 1;
              return (
                <div
                  key={item.id}
                  className={`custom-ch-row ${done ? 'is-done' : ''}`}
                >
                  <div>
                    <b>{item.title}</b>
                    <small>
                      {item.progress.toLocaleString()} / {item.target.toLocaleString()}{' '}
                      {item.unit}
                    </small>
                    <div className="progress-track" style={{ marginTop: 5 }}>
                      <span
                        style={{
                          width: `${Math.min(100, (item.progress / Math.max(1, item.target)) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                  <div className="custom-ch-btns">
                    <button
                      type="button"
                      className="outline compact"
                      disabled={done}
                      onClick={() => bumpCustomChallenge(item.id, stepAmt)}
                    >
                      +{stepAmt}
                    </button>
                    <button
                      type="button"
                      className="outline compact"
                      aria-label={`Delete ${item.title}`}
                      onClick={() => deleteCustomChallenge(item.id)}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
