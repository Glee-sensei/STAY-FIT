import { useEffect, useState } from 'react';
import {
  BarChart3,
  Download,
  Lock,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';

interface ReportSummary {
  generatedAt: string;
  freeYearAccess: boolean;
  overview: {
    totalUsers: number;
    dau: number;
    wau: number;
    mau: number;
  };
  workouts: {
    started: number;
    completed: number;
    completionRate: number;
    exercisesCompleted: number;
    programmeBreakdown: Array<{
      id: string;
      title: string;
      started: number;
      completed: number;
      completionRate: number;
    }>;
  };
  retention: {
    day30: {
      horizonDays: number;
      eligibleUsers: number;
      retainedUsers: number;
      ratePercent: number | null;
    };
    day90: {
      horizonDays: number;
      eligibleUsers: number;
      retainedUsers: number;
      ratePercent: number | null;
    };
  };
  coach: {
    totalMessages: number;
    messagesLast30Days: number;
    engagedUsers: number;
    engagementRate: number;
    avgMessagesPerEngagedUser: number;
    styleUpdates: number;
  };
  upgradeInterest: {
    clicks: number;
    submissions: number;
    uniqueUsers: number;
    interestRate: number;
    byTier: Record<string, number>;
    byPriceBand: Record<string, number>;
    recent: Array<{
      id: string;
      ts: string;
      preferredTier: string;
      willingnessToPay: string;
      currency: string;
      email?: string;
      note?: string;
    }>;
  };
  costs: {
    config: {
      hostingMonthlyUsd: number;
      aiMonthlyBaseUsd: number;
      otherMonthlyUsd: number;
      perCoachMessageUsd: number;
    };
    estimatedAiVariableUsd: number;
    totalMonthlyCostUsd: number;
    costPerMauUsd: number;
    costPerWauUsd: number;
    costPerCoachMessageUsd: number;
  };
  weeklyTrend: Array<{
    weekLabel: string;
    activeUsers: number;
    workoutsStarted: number;
    workoutsCompleted: number;
    coachMessages: number;
    upgradeInterest: number;
  }>;
}

interface AuthStatus {
  envOverride: boolean;
  claimed: boolean;
  configured: boolean;
}

export default function OwnerReportsView() {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  // Session token held in React memory only (never localStorage/sessionStorage)
  const [token, setToken] = useState<string>('');
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [report, setReport] = useState<ReportSummary | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [reportError, setReportError] = useState('');
  const [exporting, setExporting] = useState<'csv' | 'json' | null>(null);

  const [hostingCost, setHostingCost] = useState('0');
  const [aiBaseCost, setAiBaseCost] = useState('0');
  const [otherCost, setOtherCost] = useState('0');
  const [perMsgCost, setPerMsgCost] = useState('0.0005');
  const [savingCosts, setSavingCosts] = useState(false);
  const [costNotice, setCostNotice] = useState('');

  useEffect(() => {
    void fetch('/api/reports/status')
      .then(r => r.json())
      .then((data: AuthStatus) => setAuthStatus(data))
      .catch(() => setAuthError('Could not reach reporting service.'));
  }, []);

  async function loadSummary(activeToken: string) {
    setLoadingReport(true);
    setReportError('');
    try {
      const res = await fetch('/api/reports/summary', {
        headers: { Authorization: `Bearer ${activeToken}` },
      });
      if (res.status === 401) {
        setToken('');
        setReport(null);
        setAuthError('Your owner session expired. Please sign in again.');
        return;
      }
      if (!res.ok) throw new Error('Could not load usage report.');
      const data = (await res.json()) as ReportSummary;
      setReport(data);
      setHostingCost(String(data.costs.config.hostingMonthlyUsd));
      setAiBaseCost(String(data.costs.config.aiMonthlyBaseUsd));
      setOtherCost(String(data.costs.config.otherMonthlyUsd));
      setPerMsgCost(String(data.costs.config.perCoachMessageUsd));
    } catch (err) {
      setReportError(
        err instanceof Error ? err.message : 'Unable to load usage report.'
      );
    } finally {
      setLoadingReport(false);
    }
  }

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setAuthError('');
    const isClaimMode = authStatus && !authStatus.configured;
    if (isClaimMode) {
      if (passcode.trim().length < 6) {
        setAuthError('Choose a passcode with at least 6 characters.');
        return;
      }
      if (passcode !== confirmPasscode) {
        setAuthError('Passcodes do not match.');
        return;
      }
    }
    setAuthBusy(true);
    try {
      const endpoint = isClaimMode ? '/api/reports/claim' : '/api/reports/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Could not authenticate.');
        return;
      }
      const nextToken = String(data.token || '');
      setToken(nextToken);
      setPasscode('');
      setConfirmPasscode('');
      setAuthStatus(prev =>
        prev ? { ...prev, claimed: true, configured: true } : prev
      );
      await loadSummary(nextToken);
    } catch {
      setAuthError('Network error while checking owner access.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    if (token) {
      void fetch('/api/reports/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setToken('');
    setReport(null);
  }

  async function handleDownload(format: 'csv' | 'json') {
    if (!token) return;
    setExporting(format);
    setReportError('');
    try {
      const res = await fetch(`/api/reports/export?format=${format}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        throw new Error('Could not export report.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const stamp = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `stayfit-usage-report-${stamp}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setReportError(
        err instanceof Error ? err.message : 'Download failed. Try again.'
      );
    } finally {
      setExporting(null);
    }
  }

  async function handleSaveCosts(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    setSavingCosts(true);
    setCostNotice('');
    try {
      const res = await fetch('/api/reports/costs', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          hostingMonthlyUsd: Math.max(0, Number(hostingCost) || 0),
          aiMonthlyBaseUsd: Math.max(0, Number(aiBaseCost) || 0),
          otherMonthlyUsd: Math.max(0, Number(otherCost) || 0),
          perCoachMessageUsd: Math.max(0, Number(perMsgCost) || 0),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update costs.');
      setReport(data.summary as ReportSummary);
      setCostNotice('Operating costs saved and per-user cost updated.');
    } catch (err) {
      setCostNotice(
        err instanceof Error ? err.message : 'Could not save operating costs.'
      );
    } finally {
      setSavingCosts(false);
    }
  }

  if (!token) {
    const isClaimMode = authStatus && !authStatus.configured;
    return (
      <>
        <div className="intro">
          <small>OWNER ANALYTICS &amp; GROWTH REPORTING</small>
          <h1>Track how Stay Fit grows during the free year.</h1>
          <p>
            Measure real weekly active users, workout completion, 30/90-day
            retention, AI coach engagement, upgrade interest, and cost per
            active user — with downloadable CSV and JSON reports.
          </p>
        </div>

        <section className="panel owner-auth-card">
          <div className="owner-auth-icon">
            {isClaimMode ? <ShieldCheck size={20} /> : <Lock size={20} />}
          </div>
          <h3>
            {isClaimMode
              ? 'Set your owner report passcode'
              : 'Owner sign-in required'}
          </h3>
          <p className="muted">
            {isClaimMode
              ? 'First-time setup: create a private passcode to protect your usage metrics and downloadable reports. You can also override this with OWNER_REPORT_KEY in Settings → Secrets.'
              : authStatus?.envOverride
                ? 'Enter the OWNER_REPORT_KEY configured in your environment secrets to view reports.'
                : 'Enter your owner passcode to view growth metrics and download CSV/JSON reports.'}
          </p>
          <form className="owner-auth-form" onSubmit={e => void handleAuthSubmit(e)}>
            <label className="field">
              <span>{isClaimMode ? 'Create owner passcode (min 6 chars)' : 'Owner passcode'}</span>
              <input
                type="password"
                value={passcode}
                onChange={e => setPasscode(e.target.value)}
                autoComplete={isClaimMode ? 'new-password' : 'current-password'}
                placeholder="Enter passcode"
                required
              />
            </label>
            {isClaimMode && (
              <label className="field">
                <span>Confirm passcode</span>
                <input
                  type="password"
                  value={confirmPasscode}
                  onChange={e => setConfirmPasscode(e.target.value)}
                  autoComplete="new-password"
                  placeholder="Re-enter passcode"
                  required
                />
              </label>
            )}
            {authError && <p className="interest-error">{authError}</p>}
            <button type="submit" className="primary full" disabled={authBusy}>
              {authBusy
                ? 'Verifying…'
                : isClaimMode
                  ? 'Save passcode & open reports'
                  : 'Unlock usage reports'}
            </button>
          </form>
        </section>
      </>
    );
  }

  const maxWeeklyActive = Math.max(
    1,
    ...(report?.weeklyTrend.map(w => Math.max(w.activeUsers, w.workoutsCompleted, w.coachMessages)) || [1])
  );

  return (
    <>
      <div className="reports-header">
        <div className="intro" style={{ marginBottom: 0 }}>
          <small>STAY FIT · FREE YEAR GROWTH &amp; REPORTING</small>
          <h1>Usage &amp; sustainability dashboard</h1>
          <p>
            Live server-tracked metrics across returning users, exercise
            completion, retention cohorts, AI coaching, upgrade interest, and
            unit costs.
          </p>
        </div>
        <div className="reports-actions">
          <button
            type="button"
            className="outline compact"
            onClick={() => void loadSummary(token)}
            disabled={loadingReport}
          >
            <RefreshCw size={14} /> Refresh
          </button>
          <button
            type="button"
            className="primary compact"
            onClick={() => void handleDownload('csv')}
            disabled={exporting !== null}
          >
            <Download size={14} /> {exporting === 'csv' ? 'Exporting…' : 'Download CSV'}
          </button>
          <button
            type="button"
            className="outline compact"
            onClick={() => void handleDownload('json')}
            disabled={exporting !== null}
          >
            <Download size={14} /> {exporting === 'json' ? 'Exporting…' : 'JSON'}
          </button>
          <button
            type="button"
            className="outline compact"
            onClick={() => void handleLogout()}
            title="Lock reports"
          >
            <LogOut size={14} /> Lock
          </button>
        </div>
      </div>

      {reportError && (
        <div className="chat-error" role="alert">
          <p>{reportError}</p>
        </div>
      )}

      {loadingReport && !report ? (
        <div className="panel">
          <p className="muted">Loading usage metrics…</p>
        </div>
      ) : report ? (
        <>
          {/* The 6 Core Free-Year Metrics */}
          <div className="kpi-grid">
            <article className="kpi-card">
              <small>WEEKLY ACTIVE USERS</small>
              <strong>{report.overview.wau}</strong>
              <span>Whether people return</span>
              <em>
                DAU: {report.overview.dau} · MAU: {report.overview.mau} · Total:{' '}
                {report.overview.totalUsers}
              </em>
            </article>

            <article className="kpi-card">
              <small>WORKOUT COMPLETION</small>
              <strong>{report.workouts.completionRate}%</strong>
              <span>Whether users actually exercise</span>
              <em>
                {report.workouts.completed} finished / {report.workouts.started}{' '}
                started · {report.workouts.exercisesCompleted} exercises
              </em>
            </article>

            <article className="kpi-card">
              <small>30 / 90-DAY RETENTION</small>
              <strong>
                {report.retention.day30.ratePercent !== null
                  ? `${report.retention.day30.ratePercent}%`
                  : 'Pending'}{' '}
                /{' '}
                {report.retention.day90.ratePercent !== null
                  ? `${report.retention.day90.ratePercent}%`
                  : 'Pending'}
              </strong>
              <span>Whether Stay Fit becomes a habit</span>
              <em>
                D30: {report.retention.day30.retainedUsers}/
                {report.retention.day30.eligibleUsers} eligible · D90:{' '}
                {report.retention.day90.retainedUsers}/
                {report.retention.day90.eligibleUsers} eligible
              </em>
            </article>

            <article className="kpi-card">
              <small>AI COACH ENGAGEMENT</small>
              <strong>{report.coach.engagementRate}%</strong>
              <span>Whether the coach provides value</span>
              <em>
                {report.coach.totalMessages} msgs · {report.coach.engagedUsers}{' '}
                users · avg {report.coach.avgMessagesPerEngagedUser}/user
              </em>
            </article>

            <article className="kpi-card">
              <small>UPGRADE INTEREST</small>
              <strong>{report.upgradeInterest.submissions}</strong>
              <span>Whether users are willing to pay</span>
              <em>
                {report.upgradeInterest.clicks} clicks ·{' '}
                {report.upgradeInterest.interestRate}% of users opted in
              </em>
            </article>

            <article className="kpi-card">
              <small>COST PER ACTIVE USER</small>
              <strong>${report.costs.costPerMauUsd.toFixed(4)}</strong>
              <span>Whether operating is sustainable</span>
              <em>
                ${report.costs.totalMonthlyCostUsd.toFixed(2)}/mo total · WAU: $
                {report.costs.costPerWauUsd.toFixed(4)}
              </em>
            </article>
          </div>

          {/* Weekly Growth Trend */}
          <section className="panel report-section">
            <div className="style-row-head">
              <div>
                <small>8-WEEK MOMENTUM</small>
                <h3>Weekly activity trend</h3>
              </div>
              <div className="trend-legend">
                <span><i className="leg-active" /> Active users</span>
                <span><i className="leg-done" /> Completed workouts</span>
                <span><i className="leg-coach" /> AI coach msgs</span>
              </div>
            </div>
            <div className="weekly-bars">
              {report.weeklyTrend.map(week => (
                <div className="weekly-col" key={week.weekLabel}>
                  <div className="weekly-bar-group">
                    <div
                      className="wbar wbar-active"
                      style={{ height: `${Math.max(4, (week.activeUsers / maxWeeklyActive) * 100)}%` }}
                      title={`${week.weekLabel}: ${week.activeUsers} active users`}
                    />
                    <div
                      className="wbar wbar-done"
                      style={{ height: `${Math.max(4, (week.workoutsCompleted / maxWeeklyActive) * 100)}%` }}
                      title={`${week.weekLabel}: ${week.workoutsCompleted} completed workouts`}
                    />
                    <div
                      className="wbar wbar-coach"
                      style={{ height: `${Math.max(4, (week.coachMessages / maxWeeklyActive) * 100)}%` }}
                      title={`${week.weekLabel}: ${week.coachMessages} AI coach messages`}
                    />
                  </div>
                  <span>{week.weekLabel}</span>
                </div>
              ))}
            </div>
          </section>

          <div className="columns">
            {/* Workout Completion by Programme */}
            <section className="panel">
              <small>EXERCISE ADHERENCE</small>
              <h3>Workout completion by programme</h3>
              {report.workouts.programmeBreakdown.length === 0 ? (
                <p className="muted">
                  No programme sessions tracked yet. Data will appear as users
                  start and finish workouts.
                </p>
              ) : (
                <div className="report-table-wrap">
                  <table className="report-table">
                    <thead>
                      <tr>
                        <th>Programme</th>
                        <th>Started</th>
                        <th>Done</th>
                        <th>Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.workouts.programmeBreakdown.map(p => (
                        <tr key={p.id}>
                          <td>{p.title}</td>
                          <td>{p.started}</td>
                          <td>{p.completed}</td>
                          <td><strong>{p.completionRate}%</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Cost Sustainability Inputs */}
            <section className="panel">
              <small>UNIT ECONOMICS</small>
              <h3>Operating cost inputs (USD)</h3>
              <p className="muted">
                Enter your monthly hosting, AI, and other expenses so Stay Fit
                calculates exact cost per active user automatically.
              </p>
              <form className="cost-form" onSubmit={e => void handleSaveCosts(e)}>
                <div className="form-grid">
                  <label className="field">
                    <span>Hosting / mo ($)</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={hostingCost}
                      onChange={e => setHostingCost(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span>AI base fee / mo ($)</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={aiBaseCost}
                      onChange={e => setAiBaseCost(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span>Other costs / mo ($)</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={otherCost}
                      onChange={e => setOtherCost(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span>Est. $/coach msg</span>
                    <input
                      type="number"
                      min="0"
                      step="0.0001"
                      value={perMsgCost}
                      onChange={e => setPerMsgCost(e.target.value)}
                    />
                  </label>
                </div>
                {costNotice && <p className="muted cost-saved">{costNotice}</p>}
                <button type="submit" className="primary compact" disabled={savingCosts}>
                  <BarChart3 size={14} /> {savingCosts ? 'Saving…' : 'Recalculate costs'}
                </button>
              </form>
            </section>
          </div>

          {/* Upgrade Interest Responses */}
          <section className="panel report-section">
            <small>WILLINGNESS TO PAY</small>
            <h3>Upgrade interest responses</h3>
            {report.upgradeInterest.recent.length === 0 ? (
              <p className="muted">
                No responses yet. As users tap &ldquo;Share upgrade interest&rdquo;
                from the Free Access Year card, their tier preference and fair
                price range appear here.
              </p>
            ) : (
              <div className="report-table-wrap">
                <table className="report-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Preferred plan</th>
                      <th>Price range</th>
                      <th>Currency</th>
                      <th>Email</th>
                      <th>Feedback</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.upgradeInterest.recent.map(entry => (
                      <tr key={entry.id}>
                        <td>{entry.ts.slice(0, 10)}</td>
                        <td style={{ textTransform: 'capitalize' }}>
                          {entry.preferredTier}
                        </td>
                        <td>{entry.willingnessToPay}</td>
                        <td>{entry.currency}</td>
                        <td>{entry.email || '—'}</td>
                        <td>{entry.note || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <p className="safety">
            Report generated {new Date(report.generatedAt).toLocaleString()}. All
            metrics reflect real recorded events stored on the server — no
            estimated or placeholder users are shown.
          </p>
        </>
      ) : null}
    </>
  );
}
