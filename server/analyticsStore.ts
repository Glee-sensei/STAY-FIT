import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'analytics-store.json');

// Ensure store path stays confined inside DATA_DIR
if (!STORE_PATH.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid analytics store path.');
}

export type TrackedEventType =
  | 'app_open'
  | 'workout_started'
  | 'workout_completed'
  | 'exercise_completed'
  | 'progress_logged'
  | 'step_goal_completed'
  | 'challenge_completed'
  | 'coach_message'
  | 'coach_style_updated'
  | 'upgrade_interest_clicked'
  | 'upgrade_interest_submitted';

export interface UserActivityRecord {
  userId: string;
  firstSeenAt: string;
  lastSeenAt: string;
  activeDays: string[];
  workoutsStarted: number;
  workoutsCompleted: number;
  exercisesCompleted: number;
  progressEntries: number;
  coachMessages: number;
  coachStyleUpdates: number;
  lastCity?: string;
  displayName?: string;
  leaderboardVisible?: boolean;
}

export interface AnalyticsEvent {
  id: string;
  ts: string;
  userId: string;
  type: TrackedEventType;
  programmeId?: string;
  programmeTitle?: string;
  level?: string;
}

export interface UpgradeInterestEntry {
  id: string;
  ts: string;
  userId: string;
  preferredTier: 'starter' | 'plus' | 'elite' | 'unsure';
  willingnessToPay: string;
  currency: string;
  email?: string;
  note?: string;
}

export interface OperatingCostConfig {
  hostingMonthlyUsd: number;
  aiMonthlyBaseUsd: number;
  otherMonthlyUsd: number;
  perCoachMessageUsd: number;
}

interface OwnerAuthRecord {
  salt?: string;
  passwordHash?: string;
  claimedAt?: string;
}

interface PersistedStore {
  version: number;
  users: Record<string, UserActivityRecord>;
  events: AnalyticsEvent[];
  upgradeInterest: UpgradeInterestEntry[];
  costs: OperatingCostConfig;
  ownerAuth: OwnerAuthRecord;
}

const DEFAULT_COSTS: OperatingCostConfig = {
  hostingMonthlyUsd: 0,
  aiMonthlyBaseUsd: 0,
  otherMonthlyUsd: 0,
  perCoachMessageUsd: 0.0005,
};

function createEmptyStore(): PersistedStore {
  return {
    version: 1,
    users: {},
    events: [],
    upgradeInterest: [],
    costs: { ...DEFAULT_COSTS },
    ownerAuth: {},
  };
}

let store: PersistedStore = loadStore();

// Short-lived in-memory owner report session tokens (never written to disk)
const ownerSessions = new Map<string, number>();
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

function loadStore(): PersistedStore {
  try {
    if (!fs.existsSync(STORE_PATH)) return createEmptyStore();
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedStore>;
    return {
      version: 1,
      users: parsed.users && typeof parsed.users === 'object' ? parsed.users : {},
      events: Array.isArray(parsed.events) ? parsed.events.slice(-5000) : [],
      upgradeInterest: Array.isArray(parsed.upgradeInterest)
        ? parsed.upgradeInterest.slice(-1000)
        : [],
      costs: {
        hostingMonthlyUsd: numOr(parsed.costs?.hostingMonthlyUsd, 0),
        aiMonthlyBaseUsd: numOr(parsed.costs?.aiMonthlyBaseUsd, 0),
        otherMonthlyUsd: numOr(parsed.costs?.otherMonthlyUsd, 0),
        perCoachMessageUsd: numOr(parsed.costs?.perCoachMessageUsd, 0.0005),
      },
      ownerAuth:
        parsed.ownerAuth && typeof parsed.ownerAuth === 'object'
          ? parsed.ownerAuth
          : {},
    };
  } catch {
    return createEmptyStore();
  }
}

function saveStore(): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = STORE_PATH + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmp, STORE_PATH);
  } catch {
    // Keep serving from memory if disk is momentarily unavailable.
  }
}

function numOr(val: unknown, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0
    ? val
    : fallback;
}

function cleanText(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function dayKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

function startOfUtcWeek(d: Date): Date {
  const copy = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = copy.getUTCDay();
  const diff = (day + 6) % 7; // Monday start
  copy.setUTCDate(copy.getUTCDate() - diff);
  return copy;
}

function getOrCreateUser(userId: string, nowIso: string): UserActivityRecord {
  const safeId = userId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'local-user';
  let rec = store.users[safeId];
  if (!rec) {
    rec = {
      userId: safeId,
      firstSeenAt: nowIso,
      lastSeenAt: nowIso,
      activeDays: [],
      workoutsStarted: 0,
      workoutsCompleted: 0,
      exercisesCompleted: 0,
      progressEntries: 0,
      coachMessages: 0,
      coachStyleUpdates: 0,
    };
    store.users[safeId] = rec;
  }
  rec.lastSeenAt = nowIso;
  const today = dayKey(nowIso);
  if (!rec.activeDays.includes(today)) {
    rec.activeDays.push(today);
    if (rec.activeDays.length > 400) rec.activeDays = rec.activeDays.slice(-400);
  }
  return rec;
}

export function recordEvent(params: {
  userId: string;
  type: TrackedEventType;
  programmeId?: string;
  programmeTitle?: string;
  level?: string;
  city?: string;
}): void {
  const nowIso = new Date().toISOString();
  const rec = getOrCreateUser(params.userId, nowIso);
  if (params.city) rec.lastCity = cleanText(params.city, 80);

  if (params.type === 'workout_started') rec.workoutsStarted += 1;
  if (params.type === 'workout_completed') rec.workoutsCompleted += 1;
  if (params.type === 'exercise_completed') rec.exercisesCompleted += 1;
  if (params.type === 'progress_logged') rec.progressEntries += 1;
  if (params.type === 'coach_message') rec.coachMessages += 1;
  if (params.type === 'coach_style_updated') rec.coachStyleUpdates += 1;

  store.events.push({
    id: crypto.randomUUID(),
    ts: nowIso,
    userId: rec.userId,
    type: params.type,
    programmeId: cleanText(params.programmeId, 48) || undefined,
    programmeTitle: cleanText(params.programmeTitle, 80) || undefined,
    level: cleanText(params.level, 24) || undefined,
  });
  if (store.events.length > 5000) {
    store.events = store.events.slice(-5000);
  }
  saveStore();
}

export function recordUpgradeInterest(params: {
  userId: string;
  preferredTier: 'starter' | 'plus' | 'elite' | 'unsure';
  willingnessToPay: string;
  currency: string;
  email?: string;
  note?: string;
}): UpgradeInterestEntry {
  const nowIso = new Date().toISOString();
  const rec = getOrCreateUser(params.userId, nowIso);
  const entry: UpgradeInterestEntry = {
    id: crypto.randomUUID(),
    ts: nowIso,
    userId: rec.userId,
    preferredTier: params.preferredTier,
    willingnessToPay: cleanText(params.willingnessToPay, 40) || 'Unsure',
    currency: cleanText(params.currency, 8).toUpperCase() || 'USD',
    email: cleanText(params.email, 120) || undefined,
    note: cleanText(params.note, 300) || undefined,
  };
  store.upgradeInterest.unshift(entry);
  if (store.upgradeInterest.length > 1000) {
    store.upgradeInterest = store.upgradeInterest.slice(0, 1000);
  }
  recordEvent({ userId: rec.userId, type: 'upgrade_interest_submitted' });
  saveStore();
  return entry;
}

export function updateOperatingCosts(partial: Partial<OperatingCostConfig>): OperatingCostConfig {
  store.costs = {
    hostingMonthlyUsd: Math.min(100000, numOr(partial.hostingMonthlyUsd, store.costs.hostingMonthlyUsd)),
    aiMonthlyBaseUsd: Math.min(100000, numOr(partial.aiMonthlyBaseUsd, store.costs.aiMonthlyBaseUsd)),
    otherMonthlyUsd: Math.min(100000, numOr(partial.otherMonthlyUsd, store.costs.otherMonthlyUsd)),
    perCoachMessageUsd: Math.min(10, numOr(partial.perCoachMessageUsd, store.costs.perCoachMessageUsd)),
  };
  saveStore();
  return { ...store.costs };
}

// =====================================================
// Owner Report Authentication (scrypt + env override)
// =====================================================
function getEnvOwnerKey(): string {
  const raw = process.env.OWNER_REPORT_KEY;
  return typeof raw === 'string' ? raw.trim() : '';
}

function hashPasscode(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString('hex');
}

function safeCompareStrings(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function getOwnerAuthStatus() {
  const envOverride = getEnvOwnerKey().length > 0;
  const claimed = Boolean(store.ownerAuth.passwordHash && store.ownerAuth.salt);
  return {
    envOverride,
    claimed,
    configured: envOverride || claimed,
  };
}

export function issueOwnerSession(): string {
  const now = Date.now();
  for (const [tok, exp] of ownerSessions.entries()) {
    if (exp < now) ownerSessions.delete(tok);
  }
  const token = crypto.randomBytes(32).toString('hex');
  ownerSessions.set(token, now + SESSION_TTL_MS);
  return token;
}

export function verifyOwnerSession(authHeader: string | undefined): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return false;
  const exp = ownerSessions.get(token);
  if (!exp) return false;
  if (exp < Date.now()) {
    ownerSessions.delete(token);
    return false;
  }
  return true;
}

export function revokeOwnerSession(authHeader: string | undefined): void {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return;
  const token = authHeader.slice('Bearer '.length).trim();
  if (token) ownerSessions.delete(token);
}

export function claimOwnerPasscode(passcode: string): { ok: true; token: string } | { ok: false; error: string } {
  const status = getOwnerAuthStatus();
  if (status.envOverride) {
    return { ok: false, error: 'Owner passcode is already configured via OWNER_REPORT_KEY environment variable.' };
  }
  if (status.claimed) {
    return { ok: false, error: 'Owner passcode has already been set. Please sign in.' };
  }
  if (passcode.length < 6 || passcode.length > 128) {
    return { ok: false, error: 'Passcode must be at least 6 characters long.' };
  }
  const salt = crypto.randomBytes(16).toString('hex');
  store.ownerAuth = {
    salt,
    passwordHash: hashPasscode(passcode, salt),
    claimedAt: new Date().toISOString(),
  };
  saveStore();
  return { ok: true, token: issueOwnerSession() };
}

export function verifyOwnerPasscode(passcode: string): boolean {
  const envKey = getEnvOwnerKey();
  if (envKey) {
    return safeCompareStrings(passcode, envKey);
  }
  if (!store.ownerAuth.salt || !store.ownerAuth.passwordHash) return false;
  const derived = hashPasscode(passcode, store.ownerAuth.salt);
  return safeCompareStrings(derived, store.ownerAuth.passwordHash);
}

// =====================================================
// Analytics Aggregation & Export
// =====================================================
export function buildReportSummary() {
  const now = new Date();
  const nowMs = now.getTime();
  const dayMs = 24 * 60 * 60 * 1000;
  const usersList = Object.values(store.users);
  const totalUsers = usersList.length;

  const activeWithinDays = (days: number) =>
    usersList.filter(u => nowMs - new Date(u.lastSeenAt).getTime() <= days * dayMs).length;

  const dau = activeWithinDays(1);
  const wau = activeWithinDays(7);
  const mau = activeWithinDays(30);

  // Workout completion
  const totalStarted = usersList.reduce((acc, u) => acc + u.workoutsStarted, 0);
  const totalCompleted = usersList.reduce((acc, u) => acc + u.workoutsCompleted, 0);
  const totalExercises = usersList.reduce((acc, u) => acc + u.exercisesCompleted, 0);
  const completionRate =
    totalStarted > 0 ? Math.round((totalCompleted / totalStarted) * 1000) / 10 : 0;

  // Programme breakdown from events
  const progMap = new Map<string, { id: string; title: string; started: number; completed: number }>();
  for (const ev of store.events) {
    if (ev.type !== 'workout_started' && ev.type !== 'workout_completed') continue;
    const pid = ev.programmeId || 'unknown';
    const cur = progMap.get(pid) || {
      id: pid,
      title: ev.programmeTitle || pid,
      started: 0,
      completed: 0,
    };
    if (ev.type === 'workout_started') cur.started += 1;
    if (ev.type === 'workout_completed') cur.completed += 1;
    progMap.set(pid, cur);
  }
  const programmeBreakdown = Array.from(progMap.values())
    .map(p => ({
      ...p,
      completionRate: p.started > 0 ? Math.round((p.completed / p.started) * 100) : 0,
    }))
    .sort((a, b) => b.started - a.started);

  // 30 / 90-day retention (honest cohort eligibility)
  const computeRetention = (horizonDays: number) => {
    const eligible = usersList.filter(
      u => nowMs - new Date(u.firstSeenAt).getTime() >= horizonDays * dayMs
    );
    const retained = eligible.filter(u => {
      const firstMs = new Date(u.firstSeenAt).getTime();
      return u.activeDays.some(day => {
        const dMs = new Date(day + 'T00:00:00Z').getTime();
        return dMs - firstMs >= (horizonDays - 1) * dayMs;
      });
    });
    return {
      horizonDays,
      eligibleUsers: eligible.length,
      retainedUsers: retained.length,
      ratePercent:
        eligible.length > 0
          ? Math.round((retained.length / eligible.length) * 1000) / 10
          : null,
    };
  };

  const retention30 = computeRetention(30);
  const retention90 = computeRetention(90);

  // AI coach engagement
  const coachMessagesTotal = usersList.reduce((acc, u) => acc + u.coachMessages, 0);
  const coachEngagedUsers = usersList.filter(u => u.coachMessages > 0).length;
  const coachMessages30d = store.events.filter(
    e => e.type === 'coach_message' && nowMs - new Date(e.ts).getTime() <= 30 * dayMs
  ).length;
  const coachStyleUpdates = usersList.reduce((acc, u) => acc + u.coachStyleUpdates, 0);
  const coachEngagementRate =
    totalUsers > 0 ? Math.round((coachEngagedUsers / totalUsers) * 1000) / 10 : 0;
  const avgMessagesPerEngagedUser =
    coachEngagedUsers > 0
      ? Math.round((coachMessagesTotal / coachEngagedUsers) * 10) / 10
      : 0;

  // Upgrade interest
  const interestClicks = store.events.filter(e => e.type === 'upgrade_interest_clicked').length;
  const interestSubmissions = store.upgradeInterest.length;
  const interestByTier: Record<string, number> = { starter: 0, plus: 0, elite: 0, unsure: 0 };
  const interestByPrice: Record<string, number> = {};
  for (const entry of store.upgradeInterest) {
    interestByTier[entry.preferredTier] = (interestByTier[entry.preferredTier] || 0) + 1;
    interestByPrice[entry.willingnessToPay] = (interestByPrice[entry.willingnessToPay] || 0) + 1;
  }
  const uniqueInterestedUsers = new Set(store.upgradeInterest.map(e => e.userId)).size;
  const upgradeInterestRate =
    totalUsers > 0 ? Math.round((uniqueInterestedUsers / totalUsers) * 1000) / 10 : 0;

  // Cost per active user
  const estimatedAiVariableUsd = coachMessages30d * store.costs.perCoachMessageUsd;
  const totalMonthlyCostUsd =
    store.costs.hostingMonthlyUsd +
    store.costs.aiMonthlyBaseUsd +
    store.costs.otherMonthlyUsd +
    estimatedAiVariableUsd;
  const costPerMauUsd = mau > 0 ? totalMonthlyCostUsd / mau : totalMonthlyCostUsd;
  const costPerWauUsd = wau > 0 ? totalMonthlyCostUsd / wau : totalMonthlyCostUsd;
  const costPerCoachMessageUsd =
    coachMessages30d > 0
      ? (store.costs.aiMonthlyBaseUsd + estimatedAiVariableUsd) / coachMessages30d
      : store.costs.perCoachMessageUsd;

  // 8-week trend series
  const thisWeekStart = startOfUtcWeek(now);
  const weeklyTrend: Array<{
    weekLabel: string;
    activeUsers: number;
    workoutsStarted: number;
    workoutsCompleted: number;
    coachMessages: number;
    upgradeInterest: number;
  }> = [];

  for (let i = 7; i >= 0; i--) {
    const start = new Date(thisWeekStart.getTime() - i * 7 * dayMs);
    const end = new Date(start.getTime() + 7 * dayMs);
    const label = start.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    const activeSet = new Set<string>();
    let started = 0;
    let completed = 0;
    let coach = 0;
    let interest = 0;

    for (const ev of store.events) {
      const t = new Date(ev.ts).getTime();
      if (t >= start.getTime() && t < end.getTime()) {
        activeSet.add(ev.userId);
        if (ev.type === 'workout_started') started += 1;
        if (ev.type === 'workout_completed') completed += 1;
        if (ev.type === 'coach_message') coach += 1;
        if (ev.type === 'upgrade_interest_submitted') interest += 1;
      }
    }
    weeklyTrend.push({
      weekLabel: label,
      activeUsers: activeSet.size,
      workoutsStarted: started,
      workoutsCompleted: completed,
      coachMessages: coach,
      upgradeInterest: interest,
    });
  }

  return {
    generatedAt: now.toISOString(),
    freeYearAccess: process.env.STAYFIT_FREE_YEAR_ACCESS !== 'false',
    overview: {
      totalUsers,
      dau,
      wau,
      mau,
    },
    workouts: {
      started: totalStarted,
      completed: totalCompleted,
      completionRate,
      exercisesCompleted: totalExercises,
      programmeBreakdown,
    },
    retention: {
      day30: retention30,
      day90: retention90,
    },
    coach: {
      totalMessages: coachMessagesTotal,
      messagesLast30Days: coachMessages30d,
      engagedUsers: coachEngagedUsers,
      engagementRate: coachEngagementRate,
      avgMessagesPerEngagedUser,
      styleUpdates: coachStyleUpdates,
    },
    upgradeInterest: {
      clicks: interestClicks,
      submissions: interestSubmissions,
      uniqueUsers: uniqueInterestedUsers,
      interestRate: upgradeInterestRate,
      byTier: interestByTier,
      byPriceBand: interestByPrice,
      recent: store.upgradeInterest.slice(0, 50),
    },
    costs: {
      config: { ...store.costs },
      estimatedAiVariableUsd: round2(estimatedAiVariableUsd),
      totalMonthlyCostUsd: round2(totalMonthlyCostUsd),
      costPerMauUsd: round4(costPerMauUsd),
      costPerWauUsd: round4(costPerWauUsd),
      costPerCoachMessageUsd: round4(costPerCoachMessageUsd),
    },
    weeklyTrend,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

// Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
function csvCell(value: unknown): string {
  let str = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function buildCsvReport(): string {
  const s = buildReportSummary();
  const lines: string[] = [];

  lines.push(['Stay Fit — Free Year Usage & Growth Report', s.generatedAt].map(csvCell).join(','));
  lines.push('');

  lines.push(['KEY METRICS', 'VALUE', 'WHAT IT TELLS US'].map(csvCell).join(','));
  lines.push(['Weekly active users (WAU)', s.overview.wau, 'Whether people return'].map(csvCell).join(','));
  lines.push(['Daily active users (DAU)', s.overview.dau, 'Daily engagement'].map(csvCell).join(','));
  lines.push(['Monthly active users (MAU)', s.overview.mau, 'Monthly active reach'].map(csvCell).join(','));
  lines.push(['Total tracked users', s.overview.totalUsers, 'Total people who opened Stay Fit'].map(csvCell).join(','));
  lines.push(['Workouts started', s.workouts.started, 'Total workout sessions begun'].map(csvCell).join(','));
  lines.push(['Workouts completed', s.workouts.completed, 'Whether users actually exercise'].map(csvCell).join(','));
  lines.push(['Workout completion rate (%)', s.workouts.completionRate, 'Finished divided by started sessions'].map(csvCell).join(','));
  lines.push(['30-day retention (%)', s.retention.day30.ratePercent ?? 'Not yet eligible', `${s.retention.day30.retainedUsers}/${s.retention.day30.eligibleUsers} eligible`].map(csvCell).join(','));
  lines.push(['90-day retention (%)', s.retention.day90.ratePercent ?? 'Not yet eligible', `${s.retention.day90.retainedUsers}/${s.retention.day90.eligibleUsers} eligible`].map(csvCell).join(','));
  lines.push(['AI coach messages (total)', s.coach.totalMessages, 'Whether the coach provides value'].map(csvCell).join(','));
  lines.push(['AI coach engaged users', s.coach.engagedUsers, `${s.coach.engagementRate}% of users`].map(csvCell).join(','));
  lines.push(['Upgrade interest clicks', s.upgradeInterest.clicks, 'Opened future paid plan survey'].map(csvCell).join(','));
  lines.push(['Upgrade interest submissions', s.upgradeInterest.submissions, `${s.upgradeInterest.interestRate}% of users willing to share interest`].map(csvCell).join(','));
  lines.push(['Estimated monthly cost (USD)', s.costs.totalMonthlyCostUsd, 'Hosting + AI + other'].map(csvCell).join(','));
  lines.push(['Cost per active user / MAU (USD)', s.costs.costPerMauUsd, 'Whether operating the app is sustainable'].map(csvCell).join(','));
  lines.push(['Cost per WAU (USD)', s.costs.costPerWauUsd, 'Weekly sustainability benchmark'].map(csvCell).join(','));

  lines.push('');
  lines.push(['WEEKLY TREND', 'Active Users', 'Workouts Started', 'Workouts Completed', 'AI Coach Messages', 'Upgrade Interest'].map(csvCell).join(','));
  for (const w of s.weeklyTrend) {
    lines.push([w.weekLabel, w.activeUsers, w.workoutsStarted, w.workoutsCompleted, w.coachMessages, w.upgradeInterest].map(csvCell).join(','));
  }

  lines.push('');
  lines.push(['PROGRAMME COMPLETION', 'Started', 'Completed', 'Completion Rate (%)'].map(csvCell).join(','));
  for (const p of s.workouts.programmeBreakdown) {
    lines.push([p.title, p.started, p.completed, p.completionRate].map(csvCell).join(','));
  }

  lines.push('');
  lines.push(['UPGRADE INTEREST RESPONSES', 'Timestamp', 'Preferred Tier', 'Willingness to Pay', 'Currency', 'Email', 'Note'].map(csvCell).join(','));
  for (const entry of s.upgradeInterest.recent) {
    lines.push([entry.id, entry.ts, entry.preferredTier, entry.willingnessToPay, entry.currency, entry.email || '', entry.note || ''].map(csvCell).join(','));
  }

  return lines.join('\r\n');
}

// =====================================================
// Weekly Leaderboard (Privacy-Safe Usage Frequency Rank)
// =====================================================
function defaultAliasForUser(userId: string): string {
  const hash = crypto.createHash('sha256').update(userId).digest('hex').slice(0, 4).toUpperCase();
  return `Member ${hash}`;
}

export function updateLeaderboardProfile(params: {
  userId: string;
  displayName?: string;
  visible?: boolean;
}) {
  const nowIso = new Date().toISOString();
  const rec = getOrCreateUser(params.userId, nowIso);
  if (typeof params.displayName === 'string') {
    const cleaned = params.displayName.replace(/[^\p{L}\p{N}\s._-]/gu, '').trim().slice(0, 32);
    rec.displayName = cleaned || undefined;
  }
  if (typeof params.visible === 'boolean') {
    rec.leaderboardVisible = params.visible;
  }
  saveStore();
  return {
    displayName: rec.displayName || defaultAliasForUser(rec.userId),
    visible: rec.leaderboardVisible !== false,
  };
}

export interface LeaderboardEntry {
  rank: number;
  displayName: string;
  isCurrentUser: boolean;
  score: number;
  activeDays: number;
  workoutsCompleted: number;
  exercisesCompleted: number;
  progressEntries: number;
  coachMessages: number;
}

export function buildWeeklyLeaderboard(currentUserId: string) {
  const now = new Date();
  const weekStart = startOfUtcWeek(now);
  const weekEnd = new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000);
  const startMs = weekStart.getTime();
  const endMs = weekEnd.getTime();

  const statsMap = new Map<
    string,
    {
      activeDays: Set<string>;
      workoutsCompleted: number;
      exercisesCompleted: number;
      progressEntries: number;
      stepGoalsHit: number;
      challengesCompleted: number;
      coachMessages: number;
      coachByDay: Map<string, number>;
    }
  >();

  const ensureStats = (uid: string) => {
    let s = statsMap.get(uid);
    if (!s) {
      s = {
        activeDays: new Set<string>(),
        workoutsCompleted: 0,
        exercisesCompleted: 0,
        progressEntries: 0,
        stepGoalsHit: 0,
        challengesCompleted: 0,
        coachMessages: 0,
        coachByDay: new Map<string, number>(),
      };
      statsMap.set(uid, s);
    }
    return s;
  };

  for (const ev of store.events) {
    const t = new Date(ev.ts).getTime();
    if (t < startMs || t >= endMs) continue;
    const s = ensureStats(ev.userId);
    const dk = dayKey(ev.ts);
    s.activeDays.add(dk);
    if (ev.type === 'workout_completed') s.workoutsCompleted += 1;
    if (ev.type === 'exercise_completed') s.exercisesCompleted += 1;
    if (ev.type === 'progress_logged') s.progressEntries += 1;
    if (ev.type === 'step_goal_completed') s.stepGoalsHit += 1;
    if (ev.type === 'challenge_completed') s.challengesCompleted += 1;
    if (ev.type === 'coach_message') {
      s.coachMessages += 1;
      s.coachByDay.set(dk, (s.coachByDay.get(dk) || 0) + 1);
    }
  }

  // Ensure the caller always appears in their own myRank calculation
  const safeCurrentId =
    currentUserId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'local-user';
  const callerRec = store.users[safeCurrentId];
  const callerStats = ensureStats(safeCurrentId);

  const computeScore = (s: ReturnType<typeof ensureStats>) => {
    let cappedCoach = 0;
    for (const cnt of s.coachByDay.values()) cappedCoach += Math.min(5, cnt);
    return (
      s.activeDays.size * 10 +
      s.workoutsCompleted * 25 +
      s.exercisesCompleted * 3 +
      s.progressEntries * 5 +
      s.stepGoalsHit * 15 +
      Math.min(10, s.challengesCompleted) * 20 +
      cappedCoach * 4
    );
  };

  const rankedAll = Array.from(statsMap.entries())
    .map(([uid, s]) => {
      const rec = store.users[uid];
      const visible = rec?.leaderboardVisible !== false;
      const isMe = uid === safeCurrentId;
      return {
        uid,
        isMe,
        visible,
        displayName: rec?.displayName || defaultAliasForUser(uid),
        score: computeScore(s),
        activeDays: s.activeDays.size,
        workoutsCompleted: s.workoutsCompleted,
        exercisesCompleted: s.exercisesCompleted,
        progressEntries: s.progressEntries,
        coachMessages: s.coachMessages,
      };
    })
    .filter(row => row.score > 0 || row.isMe)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.activeDays !== a.activeDays) return b.activeDays - a.activeDays;
      return b.workoutsCompleted - a.workoutsCompleted;
    });

  // Public entries only include users who opted to be visible on the leaderboard
  const publicList = rankedAll.filter(r => r.visible && r.score > 0);
  const entries: LeaderboardEntry[] = publicList.slice(0, 25).map((row, idx) => ({
    rank: idx + 1,
    displayName: row.displayName,
    isCurrentUser: row.isMe,
    score: row.score,
    activeDays: row.activeDays,
    workoutsCompleted: row.workoutsCompleted,
    exercisesCompleted: row.exercisesCompleted,
    progressEntries: row.progressEntries,
    coachMessages: row.coachMessages,
  }));

  const myPublicIndex = publicList.findIndex(r => r.isMe);
  const myScore = computeScore(callerStats);

  return {
    weekStart: weekStart.toISOString().slice(0, 10),
    weekEnd: new Date(endMs - 1).toISOString().slice(0, 10),
    scoring: {
      activeDay: 10,
      workoutCompleted: 25,
      exerciseCompleted: 3,
      progressLogged: 5,
      stepGoal: 15,
      challengeCompleted: 20,
      coachCheckIn: 4,
      coachDailyCap: 5,
    },
    totalParticipants: publicList.length,
    entries,
    myRank: {
      rank: myPublicIndex >= 0 ? myPublicIndex + 1 : null,
      score: myScore,
      activeDays: callerStats.activeDays.size,
      workoutsCompleted: callerStats.workoutsCompleted,
      exercisesCompleted: callerStats.exercisesCompleted,
      progressEntries: callerStats.progressEntries,
      coachMessages: callerStats.coachMessages,
      displayName: callerRec?.displayName || defaultAliasForUser(safeCurrentId),
      visible: callerRec?.leaderboardVisible !== false,
    },
  };
}

// =====================================================
// Personal Usage Report (Scoped Strictly to Caller)
// =====================================================
export function buildUserReport(userId: string) {
  const safeId = userId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'local-user';
  const rec = store.users[safeId];
  const leaderboard = buildWeeklyLeaderboard(safeId);
  const recentEvents = store.events
    .filter(e => e.userId === safeId)
    .slice(-100)
    .reverse()
    .map(e => ({
      ts: e.ts,
      type: e.type,
      programmeTitle: e.programmeTitle || null,
      level: e.level || null,
    }));

  return {
    generatedAt: new Date().toISOString(),
    userSummary: {
      displayName: rec?.displayName || defaultAliasForUser(safeId),
      leaderboardVisible: rec?.leaderboardVisible !== false,
      firstSeenAt: rec?.firstSeenAt || null,
      lastSeenAt: rec?.lastSeenAt || null,
      totalActiveDays: rec?.activeDays.length || 0,
      workoutsStarted: rec?.workoutsStarted || 0,
      workoutsCompleted: rec?.workoutsCompleted || 0,
      completionRate:
        rec && rec.workoutsStarted > 0
          ? Math.round((rec.workoutsCompleted / rec.workoutsStarted) * 1000) / 10
          : 0,
      exercisesCompleted: rec?.exercisesCompleted || 0,
      progressEntries: rec?.progressEntries || 0,
      coachMessages: rec?.coachMessages || 0,
      coachStyleUpdates: rec?.coachStyleUpdates || 0,
    },
    currentWeek: leaderboard.myRank,
    recentActivity: recentEvents,
  };
}

