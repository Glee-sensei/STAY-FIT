import { useEffect, useState } from 'react';
import { auth, api, notifications } from '@appdeploy/client';
import {
  Activity,
  ArrowUpRight,
  Bell,
  CalendarDays,
  Check,
  ChevronRight,
  CloudSun,
  Droplets,
  Dumbbell,
  HeartPulse,
  LogOut,
  Moon,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  UserRound,
  Menu,
  X,
  Play,
  Pause,
  RotateCcw,
  Music2,
  CheckCircle2,
} from 'lucide-react';
import { Timer } from 'lucide-react';
type Profile = {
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
};
type Log = {
  id: string;
  kind: string;
  label: string;
  value: string;
  date: string;
};
const initial: Profile = {
  name: '',
  city: 'Kaduna',
  goal: 'Build lean muscle',
  level: 'Beginner',
  days: '4',
  minutes: '30',
  focus: 'Balanced full body',
  weight: '',
  height: '',
  age: '',
  waist: '',
  chest: '',
  leftArm: '',
  rightArm: '',
  leftThigh: '',
  rightThigh: '',
  units: 'cm',
  photoOptIn: false,
  hydrationReminders: true,
};
const nav = [
  ['overview', 'Overview', Activity],
  ['training', 'My training', Dumbbell],
  ['progress', 'Body progress', TrendingUp],
  ['wellness', 'Wellness', HeartPulse],
  ['profile', 'My profile', UserRound],
] as const;

const routine = [
  {
    id: 'warmup',
    name: 'Warm-up & mobility',
    prescription: '4 min',
    focus: 'Joints, shoulders, hips',
    sets: 1,
    reps: 1,
    pace: 240,
    cue: 'March gently in place, roll the shoulders and move the hips through a comfortable range.',
    demo: 'dynamic full body warm up no equipment beginner',
    muscles: 'Whole body preparation',
  },
  {
    id: 'squat',
    name: 'Bodyweight squat',
    prescription: '3 × 10',
    focus: 'Quads, glutes and core',
    sets: 3,
    reps: 10,
    pace: 5,
    cue: 'Keep your feet grounded, sit your hips back and lower only as far as you can control.',
    demo: 'bodyweight squat exercise demonstration proper form',
    muscles: 'Quadriceps and gluteal muscles',
  },
  {
    id: 'pushup',
    name: 'Incline push-up',
    prescription: '3 × 8',
    focus: 'Chest, shoulders and arms',
    sets: 3,
    reps: 8,
    pace: 5,
    cue: 'Use a stable wall or counter, keep your body in one line and lower with control.',
    demo: 'incline push up wall counter beginner demonstration',
    muscles: 'Chest, front shoulders and triceps',
  },
  {
    id: 'bridge',
    name: 'Glute bridge',
    prescription: '3 × 12',
    focus: 'Glutes and posterior chain',
    sets: 3,
    reps: 12,
    pace: 5,
    cue: 'Lie on your back with knees bent. Lift hips gently without arching your lower back.',
    demo: 'glute bridge exercise demonstration proper form',
    muscles: 'Gluteal muscles and hamstrings',
  },
  {
    id: 'deadbug',
    name: 'Dead bug',
    prescription: '2 × 8 each side',
    focus: 'Deep core control',
    sets: 2,
    reps: 8,
    pace: 5,
    cue: 'Move the opposite arm and leg slowly while keeping your lower back comfortably steady.',
    demo: 'dead bug core exercise demonstration beginner',
    muscles: 'Abdominal wall and deep core stabilisers',
  },
  {
    id: 'cooldown',
    name: 'Cool-down',
    prescription: '4 min',
    focus: 'Breathing and gentle mobility',
    sets: 1,
    reps: 1,
    pace: 240,
    cue: 'Walk slowly, breathe comfortably and use easy stretches without forcing range.',
    demo: 'beginner post workout cool down stretches no equipment',
    muscles: 'Whole body recovery',
  },
];

export default function App() {
  const [user, setUser] = useState<any>(null),
    [loading, setLoading] = useState(true),
    [profile, setProfile] = useState<Profile>(initial),
    [form, setForm] = useState<Profile>(initial),
    [logs, setLogs] = useState<Log[]>([]),
    [page, setPage] = useState('overview'),
    [onboard, setOnboard] = useState(false),
    [weather, setWeather] = useState<any>(null),
    [notice, setNotice] = useState(''),
    [water, setWater] = useState(0),
    [coach, setCoach] = useState(''),
    [busy, setBusy] = useState(false),
    [menu, setMenu] = useState(false),
    [completedExercises, setCompletedExercises] = useState<string[]>([]),
    [timer, setTimer] = useState<{
      exerciseId: string;
      secondsLeft: number;
      repsDone: number;
      setNumber: number;
      running: boolean;
      finished: boolean;
    } | null>(null),
    [sessionLogged, setSessionLogged] = useState(false);
  useEffect(() => {
    let live = true;
    auth
      .getUser()
      .then(async u => {
        if (!live) return;
        setUser(u);
        if (u) {
          try {
            const a = await Promise.all([
              api.get('/api/profile'),
              api.get('/api/logs'),
            ]);
            if (!live) return;
            if (a[0].data.profile) {
              const p = { ...initial, ...a[0].data.profile };
              setProfile(p);
              setForm(p);
            } else {
              setForm({ ...initial, name: u.name || '' });
              setOnboard(true);
            }
            setLogs(a[1].data.logs || []);
          } catch {
            setNotice(
              'Could not load your saved information. Refresh and try again.'
            );
          }
        }
        setLoading(false);
      })
      .catch(() => {
        if (live) {
          setLoading(false);
          setNotice('Sign-in could not be restored. Please try again.');
        }
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (!user) return;
    return notifications.onMessage(p =>
      setNotice(p.notification?.title || 'Stay Fit reminder')
    );
  }, [user]);
  useEffect(() => {
    if (!timer?.running) return;
    const interval = window.setInterval(() => {
      setTimer(current => {
        if (!current || !current.running) return current;
        const exercise = routine.find(item => item.id === current.exerciseId);
        if (!exercise) return { ...current, running: false };
        if (current.secondsLeft > 1) {
          return { ...current, secondsLeft: current.secondsLeft - 1 };
        }
        if (current.repsDone + 1 < exercise.reps) {
          return {
            ...current,
            repsDone: current.repsDone + 1,
            secondsLeft: exercise.pace,
          };
        }
        if (current.setNumber < exercise.sets) {
          return {
            ...current,
            repsDone: 0,
            setNumber: current.setNumber + 1,
            secondsLeft: exercise.pace,
          };
        }
        return { ...current, secondsLeft: 0, running: false, finished: true };
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timer?.running, timer?.exerciseId]);
  useEffect(() => {
    if (user && profile.city) loadWeather();
  }, [user, profile.city]);
  const change = (k: keyof Profile, v: string | boolean) =>
    setForm(p => ({ ...p, [k]: v }));
  async function loadWeather() {
    try {
      const r = await api.get('/api/weather', {
        params: { city: profile.city },
      });
      setWeather(r.data);
    } catch {
      setWeather(null);
    }
  }
  async function save() {
    if (!form.name.trim()) {
      setNotice('Please enter your name.');
      return;
    }
    try {
      await api.put('/api/profile', form);
      setProfile(form);
      setOnboard(false);
      setNotice('Your private coaching profile is saved.');
    } catch {
      setNotice('Profile could not be saved. Please try again.');
    }
  }
  async function log(kind: string, label: string, value: string) {
    const item = {
      id: crypto.randomUUID(),
      kind,
      label,
      value,
      date: new Date().toISOString(),
    };
    try {
      await api.post('/api/logs', item);
      setLogs(p => [item, ...p]);
      setNotice('Progress saved to your private timeline.');
    } catch {
      setNotice('Could not save this entry. Try again.');
    }
  }
  async function ask() {
    setBusy(true);
    try {
      const r = await api.post('/api/coach', {
        profile,
        logs: logs.slice(0, 10),
        weather,
      });
      setCoach(r.data.advice);
    } catch {
      setCoach('Your coach is temporarily unavailable. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  async function enable() {
    try {
      await notifications.subscribe();
      setNotice('Push reminders enabled on this device.');
    } catch {
      setNotice(
        'Notifications could not be enabled. Check browser permissions.'
      );
    }
  }
  if (loading)
    return (
      <div className="loading">
        <b>S.</b>Preparing your coaching space…
      </div>
    );
  if (!user)
    return (
      <main className="auth">
        <section className="auth-hero">
          <div className="brand">
            <b>S</b> stay fit<span>.</span>
          </div>
          <small>YOUR EVERYDAY WELLNESS PARTNER</small>
          <h1>
            Stronger habits.
            <br />
            <i>Stronger you.</i>
          </h1>
          <p>
            Personal home training and thoughtful wellness coaching, built
            around your life.
          </p>
          <div className="orbit">✳</div>
        </section>
        <section className="auth-side">
          <small>A MORE PERSONAL WAY TO FEEL GOOD</small>
          <h2>
            Your coach is
            <br />
            ready when you are.
          </h2>
          <p>
            Sign in to build your private profile, get a tailored plan and track
            your development over time.
          </p>
          <button
            className="primary wide"
            onClick={() =>
              auth
                .signInWithRedirect()
                .catch(() => setNotice('Sign-in could not start. Try again.'))
            }
          >
            Continue to Stay Fit <ChevronRight size={18} />
          </button>
          <div className="privacy">
            <ShieldCheck size={17} /> Your measurements and coaching records are
            private.
          </div>
          {notice && <p>{notice}</p>}
        </section>
      </main>
    );
  const workouts = logs.filter(x => x.kind === 'workout').length;
  return (
    <div className="shell">
      <aside className={menu ? 'sidebar open' : 'sidebar'}>
        <div className="brand">
          <b>S</b> stay fit<span>.</span>
          <button className="close" onClick={() => setMenu(false)}>
            <X />
          </button>
        </div>
        <small className="side-label">YOUR SPACE</small>
        {nav.map(([id, label, Icon]) => (
          <button
            className={page === id ? 'nav active' : 'nav'}
            key={id}
            onClick={() => {
              setPage(id);
              setMenu(false);
            }}
          >
            <Icon size={18} />
            {label}
          </button>
        ))}
        <div className="side-bottom">
          <div className="pep">
            <Sparkles />
            <b>
              A little progress
              <br />
              adds up.
            </b>
            <p>Your pace is the right pace. Keep showing up.</p>
          </div>
          <button
            className="nav"
            onClick={() => auth.signOut().then(() => location.reload())}
          >
            <LogOut size={18} /> Sign out
          </button>
        </div>
      </aside>
      <main className="main">
        <header>
          <button className="hamb" onClick={() => setMenu(true)}>
            <Menu />
          </button>
          <small>YOUR PERSONAL SPACE / {page.toUpperCase()}</small>
          <div className="head-right">
            <span>
              {new Date().toLocaleDateString(undefined, {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              })}
            </span>
            <button className="bell" onClick={enable}>
              <Bell size={18} />
            </button>
            <b className="avatar">
              {(profile.name || 'S').slice(0, 1).toUpperCase()}
            </b>
          </div>
        </header>
        <div className="content">
          {notice && (
            <div className="notice">
              <Check size={15} />
              {notice}
              <button onClick={() => setNotice('')}>×</button>
            </div>
          )}
          {page === 'overview' && (
            <>
              <div className="welcome">
                <div>
                  <small>YOUR DAY, YOUR PACE</small>
                  <h1>
                    Good to see you, {profile.name || 'friend'}
                    <em>.</em>
                  </h1>
                  <p>Small, steady choices make a meaningful difference.</p>
                </div>
                <button className="outline" onClick={() => setPage('profile')}>
                  Personalise profile
                </button>
              </div>
              <section className="hero">
                <div>
                  <small>✦ YOUR PERSONAL COACH</small>
                  <h2>
                    Build strength.
                    <br />
                    <i>Feel your best.</i>
                  </h2>
                  <p>
                    A home-first plan shaped around your goals, energy and
                    everyday routine.
                  </p>
                  <button
                    className="hero-btn"
                    onClick={() => setPage('training')}
                  >
                    Explore today's training <ArrowUpRight size={17} />
                  </button>
                </div>
                <div className="hero-symbol">
                  <div>✳</div>
                  <span>PROGRESS, NOT PERFECTION</span>
                </div>
              </section>
              <div className="section-title">
                <div>
                  <small>YOUR PERSONAL SNAPSHOT</small>
                  <h2>How you're building</h2>
                </div>
                <button className="link" onClick={() => setPage('progress')}>
                  View progress →
                </button>
              </div>
              <div className="metrics">
                <Metric
                  icon={<Dumbbell />}
                  label="Workouts logged"
                  value={String(workouts)}
                  note="Sessions completed"
                />
                <Metric
                  icon={<Droplets />}
                  label="Water logged"
                  value={water ? water + ' ml' : '—'}
                  note="Add 250 ml"
                  click={() => setWater(w => w + 250)}
                />
                <Metric
                  icon={<TrendingUp />}
                  label="Progress entries"
                  value={String(logs.filter(x => x.kind !== 'workout').length)}
                  note="Your timeline"
                />
                <Metric
                  icon={<CalendarDays />}
                  label="Training rhythm"
                  value={Math.min(workouts, 7) + '/7'}
                  note="Sessions logged this week"
                />
              </div>
              <div className="columns">
                <section className="panel">
                  <small> A GOOD PLACE TO BEGIN</small>
                  <h3>Today's focus</h3>
                  <div className="focus">
                    <Dumbbell />
                    <div>
                      <b>{profile.focus}</b>
                      <span>
                        {profile.minutes} minutes · No equipment needed
                      </span>
                    </div>
                  </div>
                  {[
                    ['Warm-up & mobility', '4 min'],
                    ['Bodyweight squat', '3 × 10'],
                    ['Incline push-up', '3 × 8'],
                    ['Glute bridge', '3 × 12'],
                    ['Dead bug', '2 × 8'],
                    ['Cool-down', '4 min'],
                  ].map(x => (
                    <div className="exercise" key={x[0]}>
                      <span>✓</span>
                      <b>{x[0]}</b>
                      <strong>{x[1]}</strong>
                    </div>
                  ))}
                  <button
                    className="primary"
                    onClick={() => setPage('training')}
                  >
                    Open workout <ChevronRight size={16} />
                  </button>
                </section>
                <section className="panel soft">
                  <small>LOOK AFTER YOURSELF</small>
                  <h3>Wellness, today</h3>
                  <div className="weather">
                    <CloudSun />
                    <div>
                      <b>
                        {weather
                          ? Math.round(weather.temperature) +
                            '°C · ' +
                            weather.label
                          : 'Local conditions'}
                      </b>
                      <span>
                        {weather
                          ? weather.city +
                            ' · humidity ' +
                            weather.humidity +
                            '%'
                          : 'Add your city to check weather'}
                      </span>
                    </div>
                    <button onClick={loadWeather}>↻</button>
                  </div>
                  <Tip
                    icon={<Droplets />}
                    title="Hydration check-in"
                    text="Drink regularly, and adjust for heat, thirst and activity. Avoid forcing a fixed amount."
                  />
                  <Tip
                    icon={<Moon />}
                    title="Make room for recovery"
                    text="Gentle movement and enough rest help you return ready for your next session."
                  />
                  <button
                    className="outline full"
                    onClick={() => setPage('wellness')}
                  >
                    Open wellness centre →
                  </button>
                </section>
              </div>
              <section className="coach">
                <Sparkles />
                <div>
                  <small>A NOTE FROM YOUR COACH</small>
                  <b>Want a little guidance for today?</b>
                  <p>
                    Get a suggestion based on your goals, recent activity and
                    local conditions.
                  </p>
                </div>
                <button className="primary" disabled={busy} onClick={ask}>
                  {busy ? 'Thinking…' : 'Ask my coach'}
                </button>
              </section>
              {coach && <div className="coach-answer">{coach}</div>}
            </>
          )}
          {page === 'training' && (
            <>
              <Intro
                small="YOUR TRAINING SPACE"
                title="Move with purpose."
                text="Watch the movement, learn the target muscles and work through each rep at a steady pace."
              />
              <div className="workout-progress">
                <div>
                  <small>SESSION CHECKLIST</small>
                  <b>{completedExercises.length} of {routine.length} routines complete</b>
                </div>
                <div className="progress-track">
                  <span style={{ width: (completedExercises.length / routine.length) * 100 + '%' }} />
                </div>
              </div>
              <div className="training-layout">
                <section className="routine-list">
                  {routine.map((exercise, index) => {
                    const done = completedExercises.includes(exercise.id);
                    const activeTimer = timer?.exerciseId === exercise.id ? timer : null;
                    const timerLabel = exercise.pace >= 60
                      ? Math.floor((activeTimer?.secondsLeft ?? exercise.pace) / 60) + ':' + String((activeTimer?.secondsLeft ?? exercise.pace) % 60).padStart(2, '0')
                      : (activeTimer?.secondsLeft ?? exercise.pace) + 's';
                    return (
                      <article className={done ? 'routine-card is-done' : 'routine-card'} key={exercise.id}>
                        <div className="routine-heading">
                          <span className="routine-number">{String(index + 1).padStart(2, '0')}</span>
                          <div className="routine-name">
                            <h3>{exercise.name}</h3>
                            <p>{exercise.focus} · {exercise.prescription}</p>
                          </div>
                          {done ? <CheckCircle2 className="done-icon" /> : <span className="routine-status">TO DO</span>}
                        </div>
                        <div className="routine-detail">
                          <div className="routine-media-column">
                            <ExerciseDemo exerciseId={exercise.id} name={exercise.name} />
                            <div className="anatomy-panel">
                              <MuscleSketch focus={exercise.id} />
                              <small>ILLUSTRATIVE MUSCLE MAP · {exercise.muscles}</small>
                            </div>
                          </div>
                          <div className="routine-coaching">
                            <b>How to move</b>
                            <p>{exercise.cue}</p>
                            <div className="rep-timer">
                              <div className="timer-readout">
                                <Timer size={17} />
                                <strong>{timerLabel}</strong>
                                <span>{exercise.pace >= 60 ? 'guided block' : 'per controlled rep'}</span>
                              </div>
                              {activeTimer && (
                                <small className="timer-count">Set {Math.min(activeTimer.setNumber, exercise.sets)} / {exercise.sets} · Rep {activeTimer.finished ? exercise.reps : activeTimer.repsDone + 1} / {exercise.reps}</small>
                              )}
                              <div className="timer-actions">
                                {!activeTimer || activeTimer.finished ? (
                                  <button className="primary compact" disabled={done} onClick={() => setTimer({ exerciseId: exercise.id, secondsLeft: exercise.pace, repsDone: 0, setNumber: 1, running: true, finished: false })}>
                                    <Play size={14} /> {activeTimer?.finished ? 'Run timer again' : 'Start rep timer'}
                                  </button>
                                ) : (
                                  <button className="outline compact" onClick={() => setTimer(current => current ? { ...current, running: !current.running } : current)}>
                                    {activeTimer.running ? <Pause size={14} /> : <Play size={14} />} {activeTimer.running ? 'Pause' : 'Resume'}
                                  </button>
                                )}
                                {activeTimer && (
                                  <button className="timer-reset" onClick={() => setTimer({ exerciseId: exercise.id, secondsLeft: exercise.pace, repsDone: 0, setNumber: 1, running: false, finished: false })}>
                                    <RotateCcw size={14} /> Reset
                                  </button>
                                )}
                              </div>
                              {activeTimer?.finished && <p className="timer-finished">Timer sequence complete. Check how you feel, then mark this routine complete.</p>}
                            </div>
                            <button className={done ? 'complete-routine done' : 'complete-routine'} disabled={done} onClick={() => {
                              setCompletedExercises(current => current.includes(exercise.id) ? current : [...current, exercise.id]);
                              setTimer(null);
                              setNotice(exercise.name + ' marked complete.');
                            }}>
                              {done ? <><CheckCircle2 size={16} /> Routine completed</> : <>Mark this routine complete <Check size={16} /></>}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </section>
                <aside className="training-aside">
                  <section className="panel">
                    <small>YOUR TRAINING SETTINGS</small>
                    <h3>Built around you</h3>
                    {[
                      ['Goal', profile.goal],
                      ['Experience', profile.level],
                      ['Days per week', profile.days],
                      ['Session length', profile.minutes + ' min'],
                    ].map(x => (
                      <div className="setting" key={x[0]}>
                        <span>{x[0]}</span>
                        <b>{x[1]}</b>
                      </div>
                    ))}
                    <button className="outline full" onClick={() => setPage('profile')}>Adjust preferences</button>
                    <p className="safety">Choose manageable variations. Progress gradually and allow recovery between demanding sessions.</p>
                  </section>
                  <section className="panel music-panel">
                    <div className="music-title"><Music2 /><small>TRAINING SOUNDTRACK</small></div>
                    <h3>Find your workout rhythm.</h3>
                    <p className="muted">Choose a soundtrack mood for each part of your session. These are in-app recommendations; playback and Spotify account linking are not connected yet.</p>
                    <div className="music-choice"><b>Upbeat pop</b><span>Warm-up · steady movement</span></div>
                    <div className="music-choice"><b>Afrobeats energy</b><span>Full-body strength · feel-good pace</span></div>
                    <div className="music-choice"><b>Hip-hop focus</b><span>Strength sets · confident rhythm</span></div>
                    <div className="music-choice"><b>Lo-fi calm</b><span>Cool-down · stretching and breathing</span></div>
                  </section>
                  <button className="finish-workout" disabled={completedExercises.length !== routine.length || sessionLogged} onClick={async () => {
                    await log('workout', 'Home strength session', profile.minutes + ' minutes');
                    setSessionLogged(true);
                    setNotice('Workout completed. Great work showing up.');
                  }}>
                    <CheckCircle2 size={18} /> {sessionLogged ? 'Workout saved' : 'Finish workout · all routines done'}
                  </button>
                  {completedExercises.length !== routine.length && <p className="finish-hint">Complete each routine above to unlock the final workout check-off.</p>}
                  <p className="safety">Stop if you feel pain, dizziness or unwell. Use a stable surface for incline push-ups. Adjust or skip any movement that does not feel right.</p>
                </aside>
              </div>
            </>
          )}
          {page === 'progress' && (
            <>
              <Intro
                small="YOUR DEVELOPMENT, OVER TIME"
                title="Progress has many forms."
                text="Track changes that matter to you — strength, measurements, consistency and how you feel."
              />
              <div className="metrics three">
                <Metric
                  icon={<TrendingUp />}
                  label="Weight entries"
                  value={String(logs.filter(x => x.kind === 'weight').length)}
                  note="Trend, not judgement"
                />
                <Metric
                  icon={<Activity />}
                  label="Strength records"
                  value={String(logs.filter(x => x.kind === 'strength').length)}
                  note="Performance history"
                />
                <Metric
                  icon={<CalendarDays />}
                  label="Sessions completed"
                  value={String(workouts)}
                  note="Consistency builds"
                />
              </div>
              <div className="columns">
                <section className="panel">
                  <small>YOUR TIMELINE</small>
                  <h3>Recent progress</h3>
                  {logs.length ? (
                    logs.slice(0, 20).map(l => (
                      <div className="timeline" key={l.id}>
                        <span />
                        <div>
                          <b>{l.label}</b>
                          <small>
                            {new Date(l.date).toLocaleDateString()} · {l.kind}
                          </small>
                        </div>
                        <strong>{l.value}</strong>
                      </div>
                    ))
                  ) : (
                    <p className="muted">
                      Your story starts here. Add a measurement or strength
                      result to begin.
                    </p>
                  )}
                </section>
                <section className="panel">
                  <small>QUICK PROGRESS ENTRY</small>
                  <h3>Record a change</h3>
                  <ProgressForm save={log} />
                  <p className="privacy">
                    <ShieldCheck size={15} /> Your progress is private to your
                    account.
                  </p>
                </section>
              </div>
            </>
          )}
          {page === 'wellness' && (
            <>
              <Intro
                small="YOUR EVERYDAY CARE"
                title="Feel good, from the inside out."
                text="Weather-aware habits, hydration, recovery and gentle check-ins."
              />
              <div className="columns">
                <section className="panel">
                  <small>LOCAL CONDITIONS</small>
                  <h3>Weather-aware guidance</h3>
                  <div className="weather-big">
                    {weather ? Math.round(weather.temperature) + '°' : '—'}{' '}
                    <span>
                      {weather ? weather.label : 'Check local weather'}
                    </span>
                  </div>
                  <p className="muted">
                    {weather
                      ? weather.city +
                        ' · feels like ' +
                        Math.round(weather.apparentTemperature) +
                        '°C · humidity ' +
                        weather.humidity +
                        '%'
                      : 'Add your city in your profile to check conditions.'}
                  </p>
                  <button className="outline full" onClick={loadWeather}>
                    Refresh local weather
                  </button>
                  <p className="safety">
                    On very hot or humid days, reduce intensity, choose a cooler
                    time or indoor session, take breaks and drink to thirst.
                    This is not a medical assessment.
                  </p>
                </section>
                <section className="panel">
                  <small>HYDRATION HABITS</small>
                  <h3>Keep water within reach.</h3>
                  <p className="muted">
                    Log your habits. Needs vary with activity, heat and health.
                  </p>
                  <div className="water-total">
                    <Droplets />
                    <b>{water} ml</b>
                  </div>
                  <div className="actions">
                    <button
                      className="outline"
                      onClick={() => setWater(w => w + 150)}
                    >
                      +150 ml
                    </button>
                    <button
                      className="primary"
                      onClick={() => setWater(w => w + 250)}
                    >
                      +250 ml
                    </button>
                  </div>
                  <p className="safety">
                    Do not force fluids or follow a universal temperature-based
                    target. Follow clinician advice if you have a fluid
                    restriction.
                  </p>
                </section>
              </div>
              <div className="columns wellness-bottom">
                <section className="panel">
                  <small>RECOVERY & PELVIC HEALTH</small>
                  <h3>Care is part of training.</h3>
                  <Tip
                    icon={<Moon />}
                    title="Recovery basics"
                    text="Make time for sleep, easy movement and rest days when needed."
                  />
                  <Tip
                    icon={<HeartPulse />}
                    title="Daily check-in"
                    text="Notice energy, soreness, sleep and unusual symptoms before choosing intensity."
                  />
                  <Tip
                    icon={<Activity />}
                    title="Pelvic floor practice"
                    text="Gentle coordination and full relaxation matter. Stop if contractions cause pain or tension."
                  />
                </section>
                <section className="panel">
                  <small>DEVICE REMINDERS</small>
                  <h3>Gentle reminders, on your terms.</h3>
                  <p className="muted">
                    Enable push notifications on this device. Permission is
                    managed by your browser.
                  </p>
                  <button className="primary full" onClick={enable}>
                    <Bell size={16} /> Enable reminders
                  </button>
                </section>
              </div>
            </>
          )}
          {page === 'profile' && (
            <>
              <Intro
                small="YOUR PERSONAL COACHING PROFILE"
                title="Your starting point."
                text="Your preferences shape your plan. Update them as life and goals change."
              />
              <section className="panel profile-form">
                <Group title="ABOUT YOU">
                  <div className="form-grid">
                    <Field
                      label="Name"
                      value={form.name}
                      set={v => change('name', v)}
                    />
                    <Field
                      label="City"
                      value={form.city}
                      set={v => change('city', v)}
                    />
                    <Field
                      label="Age (optional)"
                      value={form.age}
                      set={v => change('age', v)}
                    />
                    <Field
                      label="Height (cm)"
                      value={form.height}
                      set={v => change('height', v)}
                    />
                    <Field
                      label="Weight (kg)"
                      value={form.weight}
                      set={v => change('weight', v)}
                    />
                  </div>
                </Group>
                <Group title="YOUR TRAINING DIRECTION">
                  <div className="form-grid">
                    <Select
                      label="Main goal"
                      value={form.goal}
                      set={v => change('goal', v)}
                      options={[
                        'Build lean muscle',
                        'Sleeper build',
                        'Build strength',
                        'Improve fitness',
                        'Fat loss and strength',
                        'Mobility and wellbeing',
                      ]}
                    />
                    <Select
                      label="Experience"
                      value={form.level}
                      set={v => change('level', v)}
                      options={['Beginner', 'Intermediate', 'Advanced']}
                    />
                    <Select
                      label="Days per week"
                      value={form.days}
                      set={v => change('days', v)}
                      options={['2', '3', '4', '5', '6']}
                    />
                    <Select
                      label="Session duration"
                      value={form.minutes}
                      set={v => change('minutes', v)}
                      options={['15', '20', '30', '45', '60']}
                    />
                    <Select
                      label="Training focus"
                      value={form.focus}
                      set={v => change('focus', v)}
                      options={[
                        'Balanced full body',
                        'Upper body',
                        'Core and stability',
                        'Lower body',
                        'Mobility and conditioning',
                      ]}
                    />
                  </div>
                </Group>
                <Group title="BODY MEASUREMENTS · OPTIONAL">
                  <p className="muted">
                    Record a baseline if comfortable. Use the same units and
                    method each time.
                  </p>
                  <div className="form-grid">
                    {[
                      ['waist', 'Waist'],
                      ['chest', 'Chest'],
                      ['leftArm', 'Left arm'],
                      ['rightArm', 'Right arm'],
                      ['leftThigh', 'Left thigh'],
                      ['rightThigh', 'Right thigh'],
                    ].map(([k, l]) => (
                      <Field
                        key={k}
                        label={l + ' (' + form.units + ')'}
                        value={form[k as keyof Profile] as string}
                        set={v => change(k as keyof Profile, v)}
                      />
                    ))}
                  </div>
                  <Select
                    label="Measurement unit"
                    value={form.units}
                    set={v => change('units', v)}
                    options={['cm', 'in']}
                  />
                </Group>
                <Group title="PRIVACY & PREFERENCES">
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={form.photoOptIn}
                      onChange={e => change('photoOptIn', e.target.checked)}
                    />{' '}
                    <span>
                      <b>I'm interested in monthly progress photos</b>
                      <small>
                        Photos are optional and private to your account.
                      </small>
                    </span>
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={form.hydrationReminders}
                      onChange={e =>
                        change('hydrationReminders', e.target.checked)
                      }
                    />{' '}
                    <span>
                      <b>I'd like hydration reminders</b>
                      <small>
                        Availability depends on device and notification
                        permissions.
                      </small>
                    </span>
                  </label>
                </Group>
                <button className="primary" onClick={save}>
                  Save my profile <Check size={16} />
                </button>
              </section>
            </>
          )}
        </div>
      </main>
      {onboard && (
        <div className="backdrop">
          <section className="modal">
            <small>LET'S MAKE THIS PERSONAL · YOUR BASELINE</small>
            <h2>
              First, tell us
              <br />a little about you.
            </h2>
            <p>
              This helps Stay Fit shape a starting programme. Measurements are
              optional and can be added later.
            </p>
            <div className="form-grid">
              <Field
                label="What should we call you?"
                value={form.name}
                set={v => change('name', v)}
              />
              <Field
                label="Your city"
                value={form.city}
                set={v => change('city', v)}
              />
              <Select
                label="Main goal"
                value={form.goal}
                set={v => change('goal', v)}
                options={[
                  'Build lean muscle',
                  'Sleeper build',
                  'Build strength',
                  'Improve fitness',
                  'Fat loss and strength',
                  'Mobility and wellbeing',
                ]}
              />
              <Select
                label="Experience"
                value={form.level}
                set={v => change('level', v)}
                options={['Beginner', 'Intermediate', 'Advanced']}
              />
            </div>
            <p className="privacy">
              <ShieldCheck size={16} /> Your information is private.
              Measurements are optional.
            </p>
            <button className="primary full" onClick={save}>
              Create my personal plan <ChevronRight size={16} />
            </button>
            <button
              className="skip"
              onClick={() => {
                setOnboard(false);
                setPage('profile');
              }}
            >
              Complete profile later
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
function ExerciseDemo({ exerciseId, name }: { exerciseId: string; name: string }) {
  const [playing, setPlaying] = useState(true);
  return (
    <div className={`demo-player demo-${exerciseId} ${playing ? 'is-playing' : 'is-paused'}`}>
      <div className="demo-screen">
        <span className="demo-screen-label">STAY FIT · MOVEMENT PREVIEW</span>
        <svg viewBox="0 0 240 150" role="img" aria-label={name + ' animated movement preview'}>
          <path d="M18 126 H222" stroke="#b9c9b2" strokeWidth="2" strokeLinecap="round" />
          {exerciseId === 'squat' && (
            <g className="demo-squat-figure" fill="none" stroke="#315d43" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="120" cy="22" r="10" fill="#d4e5c6" strokeWidth="2" />
              <path d="M120 34 L120 79 M120 46 L91 64 L83 54 M120 46 L149 64 L157 54 M120 79 L99 118 L88 118 M120 79 L141 118 L152 118" />
              <path d="M108 51 Q120 58 132 51" stroke="#8fb75e" strokeWidth="4" />
            </g>
          )}
          {exerciseId === 'pushup' && (
            <g className="demo-pushup-figure" fill="none" stroke="#315d43" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="194" cy="66" r="10" fill="#d4e5c6" strokeWidth="2" />
              <path d="M181 72 L79 82 L43 90 M91 81 L79 119 M115 79 L110 119 M79 82 L53 119" />
              <path d="M82 83 L120 76" stroke="#8fb75e" strokeWidth="4" />
            </g>
          )}
          {exerciseId === 'bridge' && (
            <g className="demo-bridge-figure" fill="none" stroke="#315d43" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="35" cy="105" r="10" fill="#d4e5c6" strokeWidth="2" />
              <path d="M47 106 Q76 106 103 77 Q126 60 153 86 L177 106 M153 86 L168 124 M177 106 L196 124" />
              <path d="M91 87 Q119 66 148 85" stroke="#8fb75e" strokeWidth="5" />
            </g>
          )}
          {exerciseId === 'deadbug' && (
            <g className="demo-deadbug-figure" fill="none" stroke="#315d43" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="34" cy="105" r="10" fill="#d4e5c6" strokeWidth="2" />
              <path d="M46 105 L105 105 M70 103 L70 48 M70 48 L53 32 M70 48 L87 32 M105 105 L128 58 L151 43 M105 105 L126 121 L150 121" />
              <path d="M92 101 L106 101" stroke="#8fb75e" strokeWidth="5" />
            </g>
          )}
          {(exerciseId === 'warmup' || exerciseId === 'cooldown') && (
            <g className="demo-mobility-figure" fill="none" stroke="#315d43" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="120" cy="22" r="10" fill="#d4e5c6" strokeWidth="2" />
              <path d="M120 34 L120 82 M120 47 L85 61 L75 48 M120 47 L155 61 L165 48 M120 82 L101 119 L91 119 M120 82 L139 119 L149 119" />
              <path d="M110 48 Q120 54 130 48" stroke="#8fb75e" strokeWidth="4" />
            </g>
          )}
        </svg>
        <span className="demo-motion-tag">{playing ? 'LOOPING TECHNIQUE PREVIEW' : 'PREVIEW PAUSED'}</span>
      </div>
      <div className="demo-controls">
        <button type="button" className="demo-toggle" onClick={() => setPlaying(value => !value)}>
          {playing ? <Pause size={14} /> : <Play size={14} />}
          {playing ? 'Pause movement' : 'Play movement'}
        </button>
        <span>Original animated guide</span>
      </div>
      <p className="demo-caption">Illustrative motion guide, not a substitute for coaching or pain-free range of motion.</p>
    </div>
  );
}

function MuscleSketch({ focus }: { focus: string }) {
  const highlights: Record<string, { x: number; y: number; label: string }> = {
    warmup: { x: 48, y: 42, label: 'Full body' },
    squat: { x: 48, y: 74, label: 'Legs and glutes' },
    pushup: { x: 48, y: 39, label: 'Chest and arms' },
    bridge: { x: 48, y: 70, label: 'Glutes' },
    deadbug: { x: 48, y: 53, label: 'Core' },
    cooldown: { x: 48, y: 42, label: 'Full body' },
  };
  const point = highlights[focus] || highlights.warmup;
  return (
    <svg className="muscle-sketch" viewBox="0 0 96 112" role="img" aria-label={point.label + ' focus illustration'}>
      <circle cx="48" cy="13" r="8" fill="#e8eee4" stroke="#55715e" strokeWidth="1.5" />
      <path d="M38 25 Q48 20 58 25 L63 48 L58 65 L57 91 L52 91 L48 66 L43 91 L38 91 L38 65 L33 48 Z" fill="#e8eee4" stroke="#55715e" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M36 28 L25 53 L29 56 L41 39 M60 28 L71 53 L67 56 L55 39" fill="none" stroke="#55715e" strokeWidth="4" strokeLinecap="round" />
      <path d="M43 91 L40 106 M53 91 L56 106" fill="none" stroke="#55715e" strokeWidth="4" strokeLinecap="round" />
      <ellipse cx={point.x} cy={point.y} rx="12" ry="9" fill="#b9df70" fillOpacity=".9" stroke="#47744d" strokeWidth="1.2" />
      <path d="M48 22 L48 87" stroke="#55715e" strokeOpacity=".35" strokeDasharray="2 3" />
      <text x="48" y="110" textAnchor="middle" fontSize="5" fill="#42634b">{point.label}</text>
    </svg>
  );
}

function Metric({
  icon,
  label,
  value,
  note,
  click,
}: {
  icon: any;
  label: string;
  value: string;
  note: string;
  click?: () => void;
}) {
  return (
    <button className="metric" onClick={click}>
      <span>{icon}</span>
      <small>{label}</small>
      <b>{value}</b>
      <i>{note}</i>
    </button>
  );
}
function Intro({
  small,
  title,
  text,
}: {
  small: string;
  title: string;
  text: string;
}) {
  return (
    <div className="intro">
      <small>{small}</small>
      <h1>{title}</h1>
      <p>{text}</p>
    </div>
  );
}
function Tip({
  icon,
  title,
  text,
}: {
  icon: any;
  title: string;
  text: string;
}) {
  return (
    <div className="tip">
      <span>{icon}</span>
      <div>
        <b>{title}</b>
        <p>{text}</p>
      </div>
    </div>
  );
}
function Field({
  label,
  value,
  set,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        value={value || ''}
        onChange={e => set(e.target.value)}
        placeholder="Optional"
      />
    </label>
  );
}
function Select({
  label,
  value,
  set,
  options,
}: {
  label: string;
  value: string;
  set: (v: string) => void;
  options: string[];
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={e => set(e.target.value)}>
        {options.map(o => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  );
}
function Group({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="group">
      <small>{title}</small>
      {children}
    </div>
  );
}
function ProgressForm({
  save,
}: {
  save: (kind: string, label: string, value: string) => Promise<void>;
}) {
  const [kind, setKind] = useState('measurement'),
    [label, setLabel] = useState('Waist'),
    [value, setValue] = useState('');
  const options =
    kind === 'measurement'
      ? ['Waist', 'Chest', 'Left arm', 'Right arm', 'Left thigh', 'Right thigh']
      : kind === 'weight'
        ? ['Weight']
        : ['Push-ups', 'Squat reps', 'Plank hold (seconds)'];
  return (
    <div className="progress-form">
      <Select
        label="Entry type"
        value={kind}
        set={v => {
          setKind(v);
          setLabel(
            v === 'measurement'
              ? 'Waist'
              : v === 'weight'
                ? 'Weight'
                : 'Push-ups'
          );
        }}
        options={['measurement', 'weight', 'strength']}
      />
      <Select
        label="What are you recording?"
        value={label}
        set={setLabel}
        options={options}
      />
      <Field label="Value" value={value} set={setValue} />
      <button
        className="primary full"
        onClick={async () => {
          if (value.trim()) {
            await save(kind, label, value);
            setValue('');
          }
        }}
      >
        Save progress +
      </button>
    </div>
  );
}
