import { useEffect, useState } from 'react';
import { auth, api, fetchWeatherByCoords, notifications } from './lib/appdeploy-client';
import { trackEvent } from './lib/analytics-client';
import CoachChat, { type ChatMessage } from './components/CoachChat';
import { ExerciseDemo, MuscleSketch } from './components/ExerciseMedia';
import ProgrammesView from './components/ProgrammesView';
import { type EntitlementSnapshot } from './components/MembershipView';
import UpgradeInterestCard from './components/UpgradeInterestCard';
import OwnerReportsView from './components/OwnerReportsView';
import LeaderboardView from './components/LeaderboardView';
import StepsChallengesView from './components/StepsChallengesView';
import PersonalBackupCard from './components/PersonalBackupCard';
import WorkoutRemindersCard from './components/WorkoutRemindersCard';
import HealthSyncCard from './components/HealthSyncCard';
import MobileWorkoutTimer from './components/MobileWorkoutTimer';
import MobileBottomNav from './components/MobileBottomNav';
import QuickTrackBar from './components/QuickTrackBar';
import { AppBootSkeleton } from './components/SkeletonCards';
import PWAInstallButton from './components/PWAInstallButton';
import OfflineIndicator from './components/OfflineIndicator';
import {
  createDefaultStepsState,
  getTodayKey,
  loadStepsState,
  saveStepsState,
  type StepsState,
} from './lib/steps-store';
import {
  createDefaultReminder,
  dispatchDeviceNotification,
  loadReminderSchedule,
  saveReminderSchedule,
  type WorkoutReminderSchedule,
} from './lib/reminders-store';
import {
  clearTrainingDraft,
  isValidProgramme,
  loadTrainingDraft,
  saveTrainingDraft,
} from './lib/training-draft';
import { saveProgrammeOffline } from './lib/offline-programmes';
import { safeRandomId } from './lib/safe-id';
import {
  getDefaultProgramme,
  type FitnessLevel,
  type WorkoutProgramme,
} from '../shared/programmes';
import {
  buildInstantNudge,
  createDefaultMemory,
  getActionToast,
  getVibeBadgeLabel,
  loadCachedNudge,
  loadCoachMemory,
  saveCachedNudge,
  saveCoachMemory,
  type CoachMemory,
  type CoachNudge,
} from './lib/coach-memory';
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
  Footprints,
  HeartPulse,
  LogOut,
  Moon,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserRound,
  Menu,
  X,
  Play,
  Pause,
  RotateCcw,
  Music2,
  CheckCircle2,
  MessageCircle,
  LayoutGrid,
  BarChart3,
  MapPin,
  Trophy,
  ChevronDown,
  ChevronUp,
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
  ['programmes', 'Programmes', LayoutGrid],
  ['training', 'My training', Dumbbell],
  ['progress', 'Body progress', TrendingUp],
  ['challenges', 'Challenges', Footprints],
  ['leaderboard', 'Leaderboard', Trophy],
  ['wellness', 'Wellness', HeartPulse],
  ['reports', 'Usage reports', BarChart3],
  ['profile', 'My profile', UserRound],
] as const;

function normalizeLevel(value: string): FitnessLevel {
  if (value === 'Intermediate' || value === 'Advanced') return value;
  return 'Beginner';
}

export default function App() {
  const [user, setUser] = useState<any>(null),
    [loading, setLoading] = useState(true),
    [profile, setProfile] = useState<Profile>(initial),
    [form, setForm] = useState<Profile>(initial),
    [logs, setLogs] = useState<Log[]>([]),
    [page, setPage] = useState('overview'),
    [onboard, setOnboard] = useState(false),
    [weather, setWeather] = useState<any>(null),
    [weatherLoading, setWeatherLoading] = useState(false),
    [weatherHint, setWeatherHint] = useState(''),
    [notice, setNotice] = useState(''),
    [water, setWater] = useState(0),
    [coachOpen, setCoachOpen] = useState(false),
    [coachTab, setCoachTab] = useState<'chat' | 'style'>('chat'),
    [coachCount, setCoachCount] = useState(0),
    [lastCoachReply, setLastCoachReply] = useState(''),
    [coachMemory, setCoachMemory] = useState<CoachMemory>(createDefaultMemory),
    [aiNudge, setAiNudge] = useState<CoachNudge | null>(null),
    [menu, setMenu] = useState(false),
    [completedExercises, setCompletedExercises] = useState<string[]>([]),
    [activeProgramme, setActiveProgramme] = useState<WorkoutProgramme>(
      getDefaultProgramme
    ),
    [activeLevel, setActiveLevel] = useState<FitnessLevel>('Beginner'),
    [expandedExerciseId, setExpandedExerciseId] = useState<string | null>(null),
    [entitlements, setEntitlements] = useState<EntitlementSnapshot | null>(
      null
    ),
    [timer, setTimer] = useState<{
      exerciseId: string;
      secondsLeft: number;
      repsDone: number;
      setNumber: number;
      running: boolean;
      finished: boolean;
    } | null>(null),
    [sessionLogged, setSessionLogged] = useState(false),
    [stepsState, setStepsState] = useState<StepsState>(createDefaultStepsState),
    [setsDoneByExercise, setSetsDoneByExercise] = useState<Record<string, number>>({}),
    [focusTimerOpen, setFocusTimerOpen] = useState(false),
    [focusTimerExId, setFocusTimerExId] = useState<string | null>(null),
    [reminderSchedule, setReminderSchedule] = useState<WorkoutReminderSchedule>(
      createDefaultReminder
    ),
    [signingIn, setSigningIn] = useState(false);

  const safeProgramme = isValidProgramme(activeProgramme)
    ? activeProgramme
    : getDefaultProgramme();
  const routine = safeProgramme.exercises.map(ex => {
    const rx =
      ex.prescriptionByLevel?.[activeLevel] ||
      ex.prescriptionByLevel?.Beginner || {
        label: 'Controlled pace',
        sets: 3,
        reps: 10,
        pace: 30,
        restSeconds: 30,
      };
    return {
      ...ex,
      prescription: rx.label,
      sets: rx.sets,
      reps: rx.reps,
      pace: rx.pace,
      restSeconds: rx.restSeconds,
    };
  });

  async function hydrateUserSession(u: { userId: string; name?: string }) {
    setUser(u);
    try {
      const a = await Promise.all([
        api.get('/api/profile'),
        api.get('/api/logs'),
      ]);
      if (a[0]?.data?.profile) {
        const p = { ...initial, ...a[0].data.profile };
        setProfile(p);
        setForm(p);
        setActiveLevel(normalizeLevel(p.level));
      } else {
        setProfile({ ...initial, name: u.name || '' });
        setForm({ ...initial, name: u.name || '' });
        setOnboard(true);
      }
      setLogs(Array.isArray(a[1]?.data?.logs) ? a[1].data.logs : []);
      trackEvent(u.userId, 'app_open');
      const loadedMemory = loadCoachMemory(u.userId);
      setCoachMemory(loadedMemory);
      setStepsState(loadStepsState(u.userId));
      setReminderSchedule(loadReminderSchedule(u.userId));
      const draft = loadTrainingDraft(u.userId);
      if (draft) {
        if (draft.programme && isValidProgramme(draft.programme)) {
          setActiveProgramme(draft.programme);
        }
        setActiveLevel(draft.level);
        setCompletedExercises(draft.completedExercises);
        setSetsDoneByExercise(draft.setsDoneByExercise);
      }
      const cached = loadCachedNudge(u.userId);
      if (cached) setAiNudge(cached);
      void loadEntitlements(u.userId);
    } catch {
      setNotice(
        'Could not load your saved information. You can keep using Stay Fit or retry.'
      );
    }
  }

  useEffect(() => {
    let live = true;
    const safetyTimer = window.setTimeout(() => {
      if (live) setLoading(false);
    }, 6000);
    auth
      .getUser()
      .then(async u => {
        if (!live) return;
        if (u) {
          await hydrateUserSession(u);
        }
        if (live) setLoading(false);
      })
      .catch(() => {
        if (live) {
          setLoading(false);
          setNotice('Sign-in could not be restored. Please try again.');
        }
      })
      .finally(() => {
        window.clearTimeout(safetyTimer);
      });
    return () => {
      live = false;
      window.clearTimeout(safetyTimer);
    };
  }, []);
  useEffect(() => {
    if (!user) return;
    return notifications.onMessage(p =>
      setNotice(p.notification?.title || 'Stay Fit reminder')
    );
  }, [user]);
  // Check scheduled workout reminders while Stay Fit is open
  useEffect(() => {
    if (!user || !reminderSchedule.enabled) return;
    const checkDue = () => {
      const now = new Date();
      const todayKey = getTodayKey(now);
      if (reminderSchedule.lastFiredDate === todayKey) return;
      if (!reminderSchedule.days.includes(now.getDay())) return;
      const [hStr, mStr] = reminderSchedule.time.split(':');
      const hh = Number(hStr);
      const mm = Number(mStr);
      if (!Number.isFinite(hh) || !Number.isFinite(mm)) return;
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const targetMins = hh * 60 + mm;
      if (nowMins >= targetMins && nowMins - targetMins <= 15) {
        const nextSched = { ...reminderSchedule, lastFiredDate: todayKey };
        setReminderSchedule(nextSched);
        saveReminderSchedule(user.userId, nextSched);
        const body = reminderSchedule.hydrationCue
          ? 'Your zero-equipment Stay Fit session is ready — bring water and floor space.'
          : 'Your zero-equipment Stay Fit session is ready when you are.';
        void dispatchDeviceNotification(reminderSchedule.title, body);
        setNotice(`Reminder: ${reminderSchedule.title}`);
      }
    };
    checkDue();
    const timerId = window.setInterval(checkDue, 30_000);
    return () => window.clearInterval(timerId);
  }, [user, reminderSchedule]);
  // Persist active workout draft locally so phone locks/refreshes never lose progress
  useEffect(() => {
    if (!user) return;
    saveTrainingDraft(user.userId, {
      programmeId: activeProgramme.id,
      programme: activeProgramme,
      level: activeLevel,
      completedExercises,
      setsDoneByExercise,
      updatedAt: new Date().toISOString(),
    });
  }, [user, activeProgramme, activeLevel, completedExercises, setsDoneByExercise]);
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
  }, [timer?.running, timer?.exerciseId, activeProgramme.id, activeLevel]);
  useEffect(() => {
    if (!user) return;
    void loadWeather();
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const last = weather?.updatedAt ? new Date(weather.updatedAt).getTime() : 0;
      if (!last || Date.now() - last > 15 * 60 * 1000) {
        void loadWeather();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [user]);
  const change = (k: keyof Profile, v: string | boolean) =>
    setForm(p => ({ ...p, [k]: v }));
  function getDevicePosition(): Promise<GeolocationPosition> {
    return new Promise((resolve, reject) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        reject(new Error('Geolocation unavailable'));
        return;
      }
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        enableHighAccuracy: false,
        timeout: 9000,
        maximumAge: 300000,
      });
    });
  }
  async function loadWeather() {
    setWeatherLoading(true);
    setWeatherHint('');
    try {
      try {
        const pos = await getDevicePosition();
        const live = await fetchWeatherByCoords(
          pos.coords.latitude,
          pos.coords.longitude
        );
        setWeather(live);
        return;
      } catch {
        setWeatherHint(
          'Location access is off — showing your saved profile city instead.'
        );
      }
      if (profile.city) {
        try {
          const r = await api.get('/api/weather', {
            params: { city: profile.city },
          });
          setWeather(r.data);
        } catch {
          setWeather(null);
        }
      } else {
        setWeather(null);
      }
    } finally {
      setWeatherLoading(false);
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
      setActiveLevel(normalizeLevel(form.level));
      setOnboard(false);
      setNotice(getActionToast(coachMemory, 'profile_saved'));
    } catch {
      setNotice('Profile could not be saved. Please try again.');
    }
  }
  async function log(kind: string, label: string, value: string) {
    const item = {
      id: safeRandomId(),
      kind,
      label,
      value,
      date: new Date().toISOString(),
    };
    try {
      await api.post('/api/logs', item);
      setLogs(p => [item, ...p]);
      if (kind !== 'workout') {
        trackEvent(user?.userId || 'local-user', 'progress_logged', {
          city: weather?.city || profile.city || undefined,
        });
      }
      setNotice('Progress saved to your private timeline.');
    } catch {
      setNotice('Could not save this entry. Try again.');
    }
  }
  function handleRestoreBackup(restored: {
    profile?: Partial<Profile>;
    logs?: Log[];
    water?: number;
    stepsState?: StepsState;
  }) {
    if (restored.profile) {
      const merged = { ...profile, ...restored.profile };
      setProfile(merged);
      setForm(merged);
      setActiveLevel(normalizeLevel(merged.level));
      try {
        window.localStorage.setItem('stayfit_profile', JSON.stringify(merged));
      } catch {
        // Ignore storage quota errors.
      }
    }
    if (Array.isArray(restored.logs)) {
      setLogs(restored.logs);
      try {
        window.localStorage.setItem(
          'stayfit_logs',
          JSON.stringify(restored.logs)
        );
      } catch {
        // Ignore storage quota errors.
      }
    }
    if (typeof restored.water === 'number') {
      setWater(restored.water);
    }
    if (restored.stepsState) {
      setStepsState(restored.stepsState);
      saveStepsState(user?.userId || 'local-user', restored.stepsState);
    }
    setNotice('Your backup has been restored to this device.');
  }
  const userId = user?.userId || 'local-user';
  function handleStepsChange(next: StepsState) {
    setStepsState(next);
    saveStepsState(userId, next);
  }
  const nextExercise =
    routine.find(item => !completedExercises.includes(item.id))?.name || null;
  const instantNudge = buildInstantNudge(coachMemory, {
    name: profile.name || user?.name || '',
    goal: profile.goal,
    minutes: profile.minutes,
    focus: profile.focus,
    completedCount: completedExercises.length,
    totalRoutines: routine.length,
    weatherTemp: weather && typeof weather.temperature === 'number' ? weather.temperature : null,
    city: weather?.city || profile.city,
    nextExercise,
  });
  const activeNudge = aiNudge || instantNudge;

  function handleMemoryChange(next: CoachMemory) {
    setCoachMemory(next);
    saveCoachMemory(userId, next);
    if (
      next.vibe !== coachMemory.vibe ||
      next.roastLevel !== coachMemory.roastLevel ||
      next.emojiLevel !== coachMemory.emojiLevel ||
      next.brevity !== coachMemory.brevity
    ) {
      setAiNudge(null);
    }
  }

  async function loadEntitlements(uid?: string) {
    const id = uid || user?.userId || 'local-user';
    try {
      const res = await fetch('/api/entitlements', {
        headers: { 'x-stayfit-user': id },
      });
      if (!res.ok) return;
      const data = (await res.json()) as EntitlementSnapshot;
      setEntitlements(data);
    } catch {
      // Leave current entitlement state intact if request fails.
    }
  }

  function handleStartProgramme(
    programme: WorkoutProgramme,
    level: FitnessLevel
  ) {
    saveProgrammeOffline(programme);
    setActiveProgramme(programme);
    setActiveLevel(level);
    setCompletedExercises([]);
    setSetsDoneByExercise({});
    setSessionLogged(false);
    setTimer(null);
    setExpandedExerciseId(null);
    setPage('training');
    trackEvent(userId, 'workout_started', {
      programmeId: programme.id,
      programmeTitle: programme.title,
      level,
      city: weather?.city || profile.city || undefined,
    });
    setNotice(`${programme.title} loaded for ${level} level (saved offline).`);
  }
  function handleReminderChange(next: WorkoutReminderSchedule) {
    setReminderSchedule(next);
    saveReminderSchedule(userId, next);
  }
  function openFocusTimer(exerciseId?: string | null) {
    setFocusTimerExId(exerciseId || null);
    setFocusTimerOpen(true);
  }
  function markExerciseCompleteById(exerciseId: string, exerciseName: string) {
    setCompletedExercises(current =>
      current.includes(exerciseId) ? current : [...current, exerciseId]
    );
    setTimer(null);
    trackEvent(userId, 'exercise_completed', {
      programmeId: activeProgramme.id,
      programmeTitle: activeProgramme.title,
      level: activeLevel,
    });
    setNotice(getActionToast(coachMemory, 'exercise_done', exerciseName));
  }

  async function refreshCoachNudge(memoryOverride?: CoachMemory) {
    if (!user) return;
    const mem = memoryOverride || coachMemory;
    try {
      const response = await fetch('/api/coach/nudge', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-stayfit-user': userId,
        },
        body: JSON.stringify({
          profile,
          logs: logs.slice(0, 12),
          weather,
          water,
          completedExercises,
          routine,
          memory: mem,
        }),
      });
      if (!response.ok) return;
      const data = (await response.json()) as Partial<CoachNudge>;
      if (
        typeof data.pepTitle === 'string' &&
        typeof data.chatGreeting === 'string' &&
        Array.isArray(data.quickPrompts) &&
        data.quickPrompts.length > 0
      ) {
        const nextNudge: CoachNudge = {
          pepTitle: data.pepTitle,
          pepBody: data.pepBody || instantNudge.pepBody,
          overviewHeadline: data.overviewHeadline || instantNudge.overviewHeadline,
          overviewSubtext: data.overviewSubtext || instantNudge.overviewSubtext,
          notificationTitle: data.notificationTitle || instantNudge.notificationTitle,
          notificationBody: data.notificationBody || instantNudge.notificationBody,
          chatGreeting: data.chatGreeting,
          quickPrompts: data.quickPrompts.slice(0, 4).map(String),
          source: 'ai',
        };
        setAiNudge(nextNudge);
        saveCachedNudge(userId, nextNudge);
      }
    } catch {
      // Silently keep voice-matched local nudges if offline or unconfigured.
    }
  }

  function sendPersonalizedNotification() {
    const title = activeNudge.notificationTitle;
    const body = activeNudge.notificationBody;
    setNotice(`${title} — ${body}`);
    try {
      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        window.Notification.permission === 'granted'
      ) {
        new window.Notification(title, { body });
      }
    } catch {
      // In-app notice already shown.
    }
  }

  function openCoachChat(tab: 'chat' | 'style' = 'chat') {
    setMenu(false);
    setCoachTab(tab);
    setCoachOpen(true);
    if (!aiNudge) {
      void refreshCoachNudge();
    }
  }
  function handleCoachMessagesChange(list: ChatMessage[]) {
    setCoachCount(list.length);
    const latestModel = [...list]
      .reverse()
      .find(m => m.role === 'model' && m.text.trim().length > 0);
    setLastCoachReply(latestModel ? latestModel.text : '');
  }
  async function enable() {
    try {
      await notifications.subscribe();
      sendPersonalizedNotification();
    } catch {
      setNotice(
        `${activeNudge.notificationTitle} — ${activeNudge.notificationBody}`
      );
    }
  }
  if (loading) return <AppBootSkeleton />;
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
            type="button"
            className="primary wide"
            disabled={signingIn}
            onClick={async () => {
              setSigningIn(true);
              setNotice('');
              try {
                const signedInUser = await auth.signIn();
                await hydrateUserSession(signedInUser);
              } catch {
                setNotice('Sign-in could not start. Please tap to try again.');
              } finally {
                setSigningIn(false);
              }
            }}
          >
            {signingIn ? 'Opening Stay Fit…' : 'Continue to Stay Fit'}{' '}
            <ChevronRight size={18} />
          </button>
          <PWAInstallButton variant="auth" />
          <div className="privacy">
            <ShieldCheck size={17} /> Your measurements and coaching records are
            private.
          </div>
          {notice && <p>{notice}</p>}
        </section>
        <OfflineIndicator />
      </main>
    );
  const workouts = logs.filter(x => x && x.kind === 'workout').length;
  const todaySteps = Math.max(0, Math.round(stepsState.byDate[getTodayKey()] || 0));
  const nowDate = new Date();
  const weekStartUtc = new Date(
    Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate())
  );
  weekStartUtc.setUTCDate(weekStartUtc.getUTCDate() - ((weekStartUtc.getUTCDay() + 6) % 7));
  const weekStartMs = weekStartUtc.getTime();
  const workoutsThisWeek = logs.filter(x => {
    if (!x || x.kind !== 'workout') return false;
    const t = Date.parse(x.date);
    return Number.isFinite(t) && t >= weekStartMs;
  }).length;
  return (
    <div className="shell">
      {menu && (
        <button
          type="button"
          className="sidebar-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setMenu(false)}
        />
      )}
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
            <b style={{ whiteSpace: 'pre-line' }}>{activeNudge.pepTitle}</b>
            <p>{activeNudge.pepBody}</p>
            <button
              type="button"
              className="pep-tune-link"
              onClick={() => openCoachChat('style')}
            >
              {getVibeBadgeLabel(coachMemory)} →
            </button>
          </div>
          <PWAInstallButton variant="sidebar" />
          <button
            type="button"
            className="nav"
            onClick={async () => {
              await auth.signOut();
              setMenu(false);
              setOnboard(false);
              setPage('overview');
              setUser(null);
              setNotice('');
            }}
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
            <PWAInstallButton variant="header" />
            <button
              type="button"
              className="header-coach-btn"
              onClick={() => openCoachChat('chat')}
              aria-label="Open live AI coach chat"
            >
              <Sparkles size={14} />
              <span>Coach</span>
              {coachCount > 0 && <i className="coach-dot-indicator" />}
            </button>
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
                  <div className="hero-actions">
                    <button
                      className="hero-btn"
                      onClick={() => setPage('training')}
                    >
                      Explore today's training <ArrowUpRight size={17} />
                    </button>
                    <PWAInstallButton variant="hero" />
                  </div>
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
              <div className="metrics five">
                <Metric
                  icon={<Dumbbell />}
                  label="Workouts logged"
                  value={String(workouts)}
                  note="Sessions completed"
                />
                <Metric
                  icon={<Footprints />}
                  label="Daily steps"
                  value={todaySteps.toLocaleString()}
                  note={`of ${stepsState.dailyGoal.toLocaleString()} goal`}
                  click={() => setPage('challenges')}
                />
                <Metric
                  icon={<Droplets />}
                  label="Water logged"
                  value={water ? water + ' ml' : '—'}
                  note="Add 250 ml"
                  click={() => {
                    setWater(w => w + 250);
                    setNotice(getActionToast(coachMemory, 'water'));
                  }}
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
                  value={Math.min(workoutsThisWeek, 7) + '/7'}
                  note="Sessions logged this week"
                />
              </div>
              <QuickTrackBar
                onAddWater={() => {
                  setWater(w => w + 250);
                  setNotice(getActionToast(coachMemory, 'water'));
                }}
                onAddSteps={amt => {
                  const todayKey = getTodayKey();
                  const cur = stepsState.byDate[todayKey] || 0;
                  const nextTotal = cur + amt;
                  const hitNow = nextTotal >= stepsState.dailyGoal;
                  const alreadyAwarded = stepsState.awardedGoalDates.includes(todayKey);
                  handleStepsChange({
                    ...stepsState,
                    byDate: { ...stepsState.byDate, [todayKey]: nextTotal },
                    awardedGoalDates:
                      hitNow && !alreadyAwarded
                        ? [...stepsState.awardedGoalDates, todayKey]
                        : stepsState.awardedGoalDates,
                  });
                  if (hitNow && !alreadyAwarded) {
                    trackEvent(userId, 'step_goal_completed');
                    setNotice(`Daily step target reached (${nextTotal.toLocaleString()} steps)! +15 leaderboard pts.`);
                  } else {
                    setNotice(`+${amt} steps logged (${nextTotal.toLocaleString()} today).`);
                  }
                }}
                onOpenTimer={() => {
                  setPage('training');
                  openFocusTimer(null);
                }}
                onQuickLog={log}
              />
              <div className="columns">
                <section className="panel">
                  <small> A GOOD PLACE TO BEGIN</small>
                  <h3>Today's focus</h3>
                  <div className="focus">
                    <Dumbbell />
                    <div>
                      <b>{activeProgramme.title}</b>
                      <span>
                        {activeLevel} · {activeProgramme.durationMinutes} minutes · No equipment needed
                      </span>
                    </div>
                  </div>
                  {routine.slice(0, 6).map(item => (
                    <div className="exercise" key={item.id}>
                      <span>{completedExercises.includes(item.id) ? '✓' : '○'}</span>
                      <b>{item.name}</b>
                      <strong>{item.prescription}</strong>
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
                          : weatherLoading
                            ? 'Checking live location…'
                            : 'Local conditions'}
                      </b>
                      <span>
                        {weather ? (
                          <>
                            <MapPin size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 3 }} />
                            {weather.city}
                            {weather.source === 'gps' ? ' (Live GPS)' : ' (Saved city)'}
                            {' · humidity ' + weather.humidity + '%'}
                          </>
                        ) : (
                          'Allow location access for live travel weather'
                        )}
                      </span>
                    </div>
                    <button
                      onClick={() => void loadWeather()}
                      title="Refresh weather from current location"
                      disabled={weatherLoading}
                    >
                      ↻
                    </button>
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
                  <div className="coach-card-eyebrow">
                    <small>LIVE AI COACH</small>
                    <button
                      type="button"
                      className="coach-vibe-chip"
                      onClick={() => openCoachChat('style')}
                    >
                      {getVibeBadgeLabel(coachMemory)}
                    </button>
                  </div>
                  <b>{activeNudge.overviewHeadline}</b>
                  <p>{activeNudge.overviewSubtext}</p>
                </div>
                <button
                  type="button"
                  className="primary coach-cta-btn"
                  onClick={() => openCoachChat('chat')}
                >
                  <MessageCircle size={15} />
                  {coachCount > 0 ? 'Continue coach chat' : 'Ask my coach'}
                </button>
              </section>
              {lastCoachReply && (
                <button
                  type="button"
                  className="coach-answer coach-preview-btn"
                  onClick={() => openCoachChat('chat')}
                >
                  <span className="coach-preview-label">LATEST FROM COACH</span>
                  <span className="coach-preview-text">
                    {lastCoachReply.length > 220
                      ? lastCoachReply.slice(0, 220).trimEnd() + '…'
                      : lastCoachReply}
                  </span>
                  <span className="coach-preview-action">
                    Open conversation →
                  </span>
                </button>
              )}
              <UpgradeInterestCard userId={userId} />
            </>
          )}
          {page === 'programmes' && (
            <>
              <ProgrammesView
                userId={userId}
                level={activeLevel}
                activeProgrammeId={activeProgramme.id}
                onStartProgramme={handleStartProgramme}
                onOpenMembership={() => setPage('overview')}
              />
              <UpgradeInterestCard userId={userId} compact />
            </>
          )}
          {page === 'challenges' && (
            <StepsChallengesView
              userId={userId}
              state={stepsState}
              onChange={handleStepsChange}
              waterMl={water}
              workoutsThisWeek={workoutsThisWeek}
              onNotify={setNotice}
            />
          )}
          {page === 'leaderboard' && (
            <LeaderboardView
              userId={userId}
              profileName={profile.name || user?.name || ''}
            />
          )}
          {page === 'reports' && <OwnerReportsView />}
          {page === 'training' && (
            <>
              <Intro
                small={`${activeProgramme.category.toUpperCase()} · NO EQUIPMENT`}
                title={activeProgramme.title}
                text={activeProgramme.description}
              />
              <div className="library-toolbar training-toolbar">
                <div className="level-switch" aria-label="Select fitness level">
                  {(['Beginner', 'Intermediate', 'Advanced'] as FitnessLevel[]).map(
                    lvl => (
                      <button
                        key={lvl}
                        type="button"
                        className={
                          activeLevel === lvl ? 'level-btn active' : 'level-btn'
                        }
                        onClick={() => {
                          setActiveLevel(lvl);
                          setTimer(null);
                        }}
                      >
                        {lvl}
                      </button>
                    )
                  )}
                </div>
                <button
                  type="button"
                  className="outline compact"
                  onClick={() => setPage('programmes')}
                >
                  <LayoutGrid size={14} /> Browse 8 categories
                </button>
              </div>
              <div className="workout-progress">
                <div>
                  <small>SESSION CHECKLIST · {activeLevel.toUpperCase()} · SAVED OFFLINE</small>
                  <b>{completedExercises.length} of {routine.length} exercises complete</b>
                </div>
                <div className="progress-track">
                  <span style={{ width: (completedExercises.length / Math.max(1, routine.length)) * 100 + '%' }} />
                </div>
                <button
                  type="button"
                  className="primary compact focus-launch-btn"
                  onClick={() => openFocusTimer(null)}
                >
                  <Timer size={14} /> Open mobile focus timer
                </button>
              </div>
              <div className="training-layout">
                <section className="routine-list">
                  {routine.map((exercise, index) => {
                    const done = completedExercises.includes(exercise.id);
                    const activeTimer = timer?.exerciseId === exercise.id ? timer : null;
                    const expanded = expandedExerciseId === exercise.id;
                    const timerLabel = exercise.pace >= 60
                      ? Math.floor((activeTimer?.secondsLeft ?? exercise.pace) / 60) + ':' + String((activeTimer?.secondsLeft ?? exercise.pace) % 60).padStart(2, '0')
                      : (activeTimer?.secondsLeft ?? exercise.pace) + 's';
                    return (
                      <article className={done ? 'routine-card is-done' : 'routine-card'} key={exercise.id}>
                        <div className="routine-heading">
                          <span className="routine-number">{String(index + 1).padStart(2, '0')}</span>
                          <div className="routine-name">
                            <div className="routine-title-meta">
                              <span className={`phase-pill phase-${exercise.phase}`}>
                                {exercise.phase}
                              </span>
                              <span className="rest-chip">
                                {exercise.restSeconds > 0
                                  ? `Rest ${exercise.restSeconds}s`
                                  : 'Final cooldown'}
                              </span>
                            </div>
                            <h3>{exercise.name}</h3>
                            <p>{exercise.purpose} · <strong>{exercise.prescription}</strong></p>
                          </div>
                          {done ? <CheckCircle2 className="done-icon" /> : <span className="routine-status">TO DO</span>}
                        </div>
                        <div className="routine-detail">
                          <div className="routine-media-column">
                            <ExerciseDemo animation={exercise.animation} name={exercise.name} />
                            <div className="anatomy-panel">
                              <MuscleSketch zone={exercise.muscleZone} />
                              <small>TARGET MUSCLES · {exercise.muscles}</small>
                            </div>
                          </div>
                          <div className="routine-coaching">
                            <b>Step-by-step cue</b>
                            <p>{exercise.steps[0]}</p>
                            <button
                              type="button"
                              className="details-toggle-btn"
                              onClick={() =>
                                setExpandedExerciseId(expanded ? null : exercise.id)
                              }
                            >
                              {expanded ? (
                                <>
                                  Hide form guide &amp; modifications <ChevronUp size={14} />
                                </>
                              ) : (
                                <>
                                  Full steps, modifications &amp; safety <ChevronDown size={14} />
                                </>
                              )}
                            </button>
                            {expanded && (
                              <div className="exercise-details-drawer">
                                <div className="detail-block">
                                  <small>INSTRUCTIONS</small>
                                  <ol>
                                    {exercise.steps.map(step => (
                                      <li key={step}>{step}</li>
                                    ))}
                                  </ol>
                                </div>
                                <div className="mod-grid">
                                  <div>
                                    <small>BEGINNER OPTION</small>
                                    <p>{exercise.modifications.beginner}</p>
                                  </div>
                                  <div>
                                    <small>ADVANCED OPTION</small>
                                    <p>{exercise.modifications.advanced}</p>
                                  </div>
                                </div>
                                <div className="detail-block">
                                  <small>COMMON MISTAKES TO AVOID</small>
                                  <ul>
                                    {exercise.commonMistakes.map(m => (
                                      <li key={m}>{m}</li>
                                    ))}
                                  </ul>
                                </div>
                                <p className="safety-inline">
                                  <strong>Safety:</strong> {exercise.safetyNote}
                                  {exercise.optionalHouseholdNote
                                    ? ` ${exercise.optionalHouseholdNote}`
                                    : ''}
                                </p>
                              </div>
                            )}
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
                                    <Play size={14} /> {activeTimer?.finished ? 'Run timer again' : 'Start timer'}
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
                              {activeTimer?.finished && <p className="timer-finished">Timer sequence complete. Rest {exercise.restSeconds}s if needed, then mark this exercise complete.</p>}
                            </div>
                            <div className="set-tracker-row">
                              <small>
                                SETS LOGGED: {setsDoneByExercise[exercise.id] || 0} / {exercise.sets}
                              </small>
                              <div className="set-tracker-btns">
                                <button
                                  type="button"
                                  className="outline compact"
                                  disabled={(setsDoneByExercise[exercise.id] || 0) === 0}
                                  onClick={() =>
                                    setSetsDoneByExercise(prev => ({
                                      ...prev,
                                      [exercise.id]: Math.max(0, (prev[exercise.id] || 0) - 1),
                                    }))
                                  }
                                >
                                  −1 set
                                </button>
                                <button
                                  type="button"
                                  className="outline compact"
                                  disabled={(setsDoneByExercise[exercise.id] || 0) >= exercise.sets}
                                  onClick={() =>
                                    setSetsDoneByExercise(prev => ({
                                      ...prev,
                                      [exercise.id]: Math.min(
                                        exercise.sets,
                                        (prev[exercise.id] || 0) + 1
                                      ),
                                    }))
                                  }
                                >
                                  +1 set
                                </button>
                                <button
                                  type="button"
                                  className="outline compact"
                                  onClick={() => openFocusTimer(exercise.id)}
                                >
                                  <Timer size={13} /> Focus timer
                                </button>
                              </div>
                            </div>
                            <button className={done ? 'complete-routine done' : 'complete-routine'} disabled={done} onClick={() => markExerciseCompleteById(exercise.id, exercise.name)}>
                              {done ? <><CheckCircle2 size={16} /> Completed</> : <>Mark exercise complete <Check size={16} /></>}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </section>
                <aside className="training-aside">
                  <section className="panel">
                    <small>4-WEEK PROGRESSION</small>
                    <h3>{activeProgramme.category}</h3>
                    {activeProgramme.progression.map(w => (
                      <div className="setting" key={w.week}>
                        <span>Week {w.week}</span>
                        <b>{w.title}</b>
                      </div>
                    ))}
                    <button className="outline full" onClick={() => setPage('programmes')}>Switch programme</button>
                  </section>
                  <section className="panel music-panel">
                    <div className="music-title"><Music2 /><small>TRAINING SOUNDTRACK</small></div>
                    <h3>Find your workout rhythm.</h3>
                    <p className="muted">Choose a soundtrack mood for each part of your session. These are in-app suggestions; external playback is not connected yet.</p>
                    <div className="music-choice"><b>Upbeat pop</b><span>Warm-up · steady movement</span></div>
                    <div className="music-choice"><b>Afrobeats energy</b><span>Full-body strength · feel-good pace</span></div>
                    <div className="music-choice"><b>Hip-hop focus</b><span>Strength sets · confident rhythm</span></div>
                    <div className="music-choice"><b>Lo-fi calm</b><span>Cool-down · stretching and breathing</span></div>
                  </section>
                  <button className="finish-workout" disabled={completedExercises.length !== routine.length || sessionLogged} onClick={async () => {
                    await log('workout', activeProgramme.title, `${activeLevel} · ${activeProgramme.durationMinutes} min`);
                    trackEvent(userId, 'workout_completed', {
                      programmeId: activeProgramme.id,
                      programmeTitle: activeProgramme.title,
                      level: activeLevel,
                      city: weather?.city || profile.city || undefined,
                    });
                    clearTrainingDraft(userId);
                    setSessionLogged(true);
                    setNotice(getActionToast(coachMemory, 'workout_done'));
                  }}>
                    <CheckCircle2 size={18} /> {sessionLogged ? 'Workout saved' : 'Finish workout · all exercises done'}
                  </button>
                  {completedExercises.length !== routine.length && <p className="finish-hint">Complete each exercise above to unlock the final workout check-off.</p>}
                  <p className="safety">Stop if you feel pain, dizziness or unwell. Every Stay Fit movement is equipment-free; household supports are strictly optional.</p>
                </aside>
              </div>
              <div className="mobile-sticky-timer-bar">
                <div>
                  <small>{completedExercises.length}/{routine.length} DONE</small>
                  <b>{activeProgramme.title}</b>
                </div>
                <button
                  type="button"
                  className="primary compact"
                  onClick={() => openFocusTimer(null)}
                >
                  <Timer size={15} /> Timer
                </button>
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
                            {Number.isFinite(Date.parse(l.date))
                              ? new Date(l.date).toLocaleDateString()
                              : String(l.date || '').slice(0, 10)}{' '}
                            · {l.kind}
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
              <section className="panel analytics-panel">
                <div className="style-row-head">
                  <div>
                    <small>FULL ANALYTICS · FREE ACCESS YEAR</small>
                    <h3>Entry breakdown &amp; consistency trends</h3>
                  </div>
                  <span className="tier-badge tier-free">Unlocked</span>
                </div>
                <div className="analytics-bars">
                  {(['workout', 'measurement', 'weight', 'strength'] as const).map(
                    kind => {
                      const count = logs.filter(l => l.kind === kind).length;
                      const max = Math.max(1, logs.length);
                      return (
                        <div className="analytics-row" key={kind}>
                          <span>{kind}</span>
                          <div className="progress-track">
                            <span style={{ width: (count / max) * 100 + '%' }} />
                          </div>
                          <strong>{count}</strong>
                        </div>
                      );
                    }
                  )}
                </div>
              </section>
              <PersonalBackupCard
                userId={userId}
                profile={profile}
                logs={logs}
                water={water}
                coachMemory={coachMemory}
                stepsState={stepsState}
                onRestoreBackup={handleRestoreBackup}
              />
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
                  <small>LIVE LOCATION WEATHER</small>
                  <h3>Weather-aware guidance</h3>
                  <div className="weather-big">
                    {weather ? Math.round(weather.temperature) + '°' : '—'}{' '}
                    <span>
                      {weather ? weather.label : weatherLoading ? 'Locating…' : 'Check local weather'}
                    </span>
                  </div>
                  <p className="muted">
                    {weather
                      ? `${weather.city}${weather.source === 'gps' ? ' · Live GPS' : ' · Saved city'} · feels like ${Math.round(weather.apparentTemperature)}°C · humidity ${weather.humidity}%`
                      : 'Allow device location access so Stay Fit tracks weather automatically as you travel.'}
                  </p>
                  {weatherHint && (
                    <p className="muted" style={{ fontSize: 11, marginTop: -4 }}>
                      {weatherHint}
                    </p>
                  )}
                  <button
                    className="outline full"
                    disabled={weatherLoading}
                    onClick={() => void loadWeather()}
                  >
                    <MapPin size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
                    {weatherLoading ? 'Updating from location…' : 'Use current location'}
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
                <WorkoutRemindersCard
                  schedule={reminderSchedule}
                  onChange={handleReminderChange}
                  durationMinutes={Number(profile.minutes) || activeProgramme.durationMinutes}
                  onNotify={setNotice}
                />
              </div>
              <div style={{ marginTop: 18 }}>
                <HealthSyncCard
                  stepsState={stepsState}
                  onStepsChange={handleStepsChange}
                  logs={logs}
                  waterMl={water}
                  onNotify={setNotice}
                />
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
                <Group title="AI COACH PERSONALITY & MEMORY">
                  <div className="profile-coach-box">
                    <div>
                      <b>Current vibe: {getVibeBadgeLabel(coachMemory)}</b>
                      <p className="muted">
                        {coachMemory.personaSummary ||
                          'Your coach adapts to your tone, humor, length, and reactions automatically over time.'}
                      </p>
                      {coachMemory.learnedTraits.length > 0 && (
                        <div className="trait-list">
                          {coachMemory.learnedTraits.slice(0, 4).map(t => (
                            <span key={t} className="trait-chip">
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      className="outline"
                      onClick={() => openCoachChat('style')}
                    >
                      Tune coach style
                    </button>
                  </div>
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
              <HealthSyncCard
                stepsState={stepsState}
                onStepsChange={handleStepsChange}
                logs={logs}
                waterMl={water}
                onNotify={setNotice}
              />
              <PersonalBackupCard
                userId={userId}
                profile={profile}
                logs={logs}
                water={water}
                coachMemory={coachMemory}
                stepsState={stepsState}
                onRestoreBackup={handleRestoreBackup}
              />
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
      <CoachChat
        userId={userId}
        open={coachOpen}
        initialTab={coachTab}
        onClose={() => setCoachOpen(false)}
        profile={profile}
        logs={logs}
        weather={weather}
        water={water}
        completedExercises={completedExercises}
        routine={routine}
        memory={coachMemory}
        onMemoryChange={handleMemoryChange}
        nudge={activeNudge}
        onRefreshNudge={() => void refreshCoachNudge()}
        onSendSampleNotification={sendPersonalizedNotification}
        onMessagesChange={handleCoachMessagesChange}
        coachQuota={entitlements?.coachQuota || null}
        onQuotaChange={() => void loadEntitlements(userId)}
      />
      <MobileWorkoutTimer
        open={focusTimerOpen}
        onClose={() => setFocusTimerOpen(false)}
        exercises={routine.map(ex => ({
          id: ex.id,
          name: ex.name,
          phase: ex.phase,
          prescription: ex.prescription,
          sets: ex.sets,
          reps: ex.reps,
          pace: ex.pace,
          restSeconds: ex.restSeconds,
          cue: ex.steps[0] || ex.purpose,
        }))}
        initialExerciseId={focusTimerExId}
        completedIds={completedExercises}
        onMarkComplete={markExerciseCompleteById}
      />
      <MobileBottomNav
        page={page}
        onNavigate={next => {
          setPage(next);
          setMenu(false);
          try {
            window.scrollTo({ top: 0, behavior: 'smooth' });
          } catch {
            window.scrollTo(0, 0);
          }
        }}
        onOpenMore={() => setMenu(true)}
      />
      <OfflineIndicator />
    </div>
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
