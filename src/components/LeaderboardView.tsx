import { useEffect, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  RefreshCw,
  ShieldCheck,
  Trophy,
} from 'lucide-react';

interface LeaderboardRow {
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

interface LeaderboardPayload {
  weekStart: string;
  weekEnd: string;
  scoring: {
    activeDay: number;
    workoutCompleted: number;
    exerciseCompleted: number;
    progressLogged: number;
    coachCheckIn: number;
    coachDailyCap: number;
    stepGoal?: number;
    challengeCompleted?: number;
  };
  totalParticipants: number;
  entries: LeaderboardRow[];
  myRank: {
    rank: number | null;
    score: number;
    activeDays: number;
    workoutsCompleted: number;
    exercisesCompleted: number;
    progressEntries: number;
    coachMessages: number;
    displayName: string;
    visible: boolean;
  };
}

export default function LeaderboardView({
  userId,
  profileName,
}: {
  userId: string;
  profileName: string;
}) {
  const [data, setData] = useState<LeaderboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [nickname, setNickname] = useState('');
  const [visible, setVisible] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');

  async function loadLeaderboard() {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/leaderboard/weekly', {
        headers: { 'x-stayfit-user': userId },
      });
      if (!res.ok) throw new Error('Could not load weekly leaderboard.');
      const payload = (await res.json()) as LeaderboardPayload;
      setData(payload);
      setNickname(payload.myRank.displayName || profileName.slice(0, 32));
      setVisible(payload.myRank.visible);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load leaderboard.'
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadLeaderboard();
  }, [userId]);

  async function savePreferences(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedNotice('');
    setError('');
    try {
      const res = await fetch('/api/leaderboard/profile', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-stayfit-user': userId,
        },
        body: JSON.stringify({
          displayName: nickname.trim(),
          visible,
        }),
      });
      if (!res.ok) throw new Error('Could not update leaderboard settings.');
      setSavedNotice('Leaderboard display settings saved.');
      await loadLeaderboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="reports-header">
        <div className="intro" style={{ marginBottom: 0 }}>
          <small>COMMUNITY CONSISTENCY · WEEKLY RANKING</small>
          <h1>Weekly leaderboard</h1>
          <p>
            See how often you and other Stay Fit members show up each week.
            Only your chosen nickname and activity score are shown — never your
            email, weight, or measurements.
          </p>
        </div>
        <button
          type="button"
          className="outline compact"
          onClick={() => void loadLeaderboard()}
          disabled={loading}
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {error && (
        <div className="chat-error" role="alert">
          <p>{error}</p>
        </div>
      )}

      {data && (
        <section className="leaderboard-hero">
          <div className="leaderboard-hero-main">
            <span className="free-year-badge">
              <Trophy size={12} /> WEEK OF {data.weekStart} – {data.weekEnd}
            </span>
            <h2>
              {data.myRank.rank
                ? `You're ranked #${data.myRank.rank}`
                : data.myRank.visible
                  ? 'Log a session to enter the board'
                  : 'Hidden from public board'}
            </h2>
            <p>
              {data.myRank.score} pts this week · {data.myRank.activeDays}/7
              active days · {data.myRank.workoutsCompleted} workouts completed ·{' '}
              {data.myRank.coachMessages} AI coach check-ins
            </p>
          </div>
          <div className="leaderboard-score-pill">
            <strong>{data.myRank.score}</strong>
            <span>WEEKLY PTS</span>
          </div>
        </section>
      )}

      <div className="columns">
        <section className="panel leaderboard-list-panel">
          <div className="style-row-head">
            <div>
              <small>TOP MEMBERS THIS WEEK</small>
              <h3>Usage frequency rankings</h3>
            </div>
            <span className="free-year-pill">
              {data?.totalParticipants || 0} active
            </span>
          </div>

          {loading && !data ? (
            <p className="muted">Loading rankings…</p>
          ) : !data || data.entries.length === 0 ? (
            <div className="leaderboard-empty">
              <Trophy size={26} />
              <b>Be the first on this week&apos;s board</b>
              <p className="muted">
                Open workouts, finish exercises, log progress, or chat with your
                AI coach to earn weekly consistency points.
              </p>
            </div>
          ) : (
            <div className="leaderboard-list">
              {data.entries.map(row => (
                <div
                  key={`${row.rank}-${row.displayName}`}
                  className={`leaderboard-row ${row.isCurrentUser ? 'is-me' : ''} ${row.rank <= 3 ? `top-${row.rank}` : ''}`}
                >
                  <span className="lb-rank">#{row.rank}</span>
                  <div className="lb-user">
                    <b>
                      {row.displayName}
                      {row.isCurrentUser && <em>You</em>}
                    </b>
                    <span>
                      {row.activeDays}/7 days · {row.workoutsCompleted}{' '}
                      workouts · {row.progressEntries} logs · {row.coachMessages}{' '}
                      coach chats
                    </span>
                  </div>
                  <div className="lb-score">
                    <strong>{row.score}</strong>
                    <small>pts</small>
                  </div>
                </div>
              ))}
            </div>
          )}

          {data && data.totalParticipants === 1 && (
            <p className="muted" style={{ fontSize: 11, marginTop: 12 }}>
              Invite friends to use Stay Fit from their phone so you can compare
              weekly streaks together.
            </p>
          )}
        </section>

        <section className="panel">
          <small>PRIVACY &amp; SCORING</small>
          <h3>Your leaderboard settings</h3>
          <form className="lb-settings-form" onSubmit={e => void savePreferences(e)}>
            <label className="field">
              <span>Public nickname</span>
              <input
                type="text"
                maxLength={32}
                value={nickname}
                onChange={e => setNickname(e.target.value)}
                placeholder="e.g., Alex or Member"
              />
            </label>

            <label className="check lb-visibility-toggle">
              <input
                type="checkbox"
                checked={visible}
                onChange={e => setVisible(e.target.checked)}
              />
              <span>
                <b>
                  {visible ? (
                    <>
                      <Eye size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                      Show me on the weekly leaderboard
                    </>
                  ) : (
                    <>
                      <EyeOff size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                      Hide me from the weekly leaderboard
                    </>
                  )}
                </b>
                <small>
                  Body measurements, weight, and private coach chats are never
                  shared.
                </small>
              </span>
            </label>

            {savedNotice && (
              <p className="muted cost-saved">
                <Check size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                {savedNotice}
              </p>
            )}

            <button type="submit" className="primary compact" disabled={saving}>
              {saving ? 'Saving…' : 'Save settings'}
            </button>
          </form>

          {data && (
            <div className="lb-scoring-box">
              <small>HOW POINTS WORK (RESETS EVERY MONDAY)</small>
              <ul>
                <li>Active day: <b>+{data.scoring.activeDay} pts</b></li>
                <li>Completed workout: <b>+{data.scoring.workoutCompleted} pts</b></li>
                <li>Exercise finished: <b>+{data.scoring.exerciseCompleted} pts</b></li>
                <li>Progress entry logged: <b>+{data.scoring.progressLogged} pts</b></li>
                <li>
                  AI coach check-in: <b>+{data.scoring.coachCheckIn} pts</b> (up to{' '}
                  {data.scoring.coachDailyCap}/day)
                </li>
                <li>Daily step target hit: <b>+{data.scoring.stepGoal ?? 15} pts</b></li>
                <li>
                  Challenge completed: <b>+{data.scoring.challengeCompleted ?? 20} pts</b>{' '}
                  (up to 10/week)
                </li>
              </ul>
            </div>
          )}

          <p className="privacy" style={{ marginTop: 14 }}>
            <ShieldCheck size={15} /> Only real user activity counts — no bot or
            placeholder accounts.
          </p>
        </section>
      </div>
    </>
  );
}
