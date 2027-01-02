import { useEffect, useRef, useState } from 'react';
import {
  RotateCcw,
  Send,
  Sparkles,
  Square,
  X,
  AlertCircle,
  RefreshCw,
  SlidersHorizontal,
  ThumbsUp,
  ThumbsDown,
  Brain,
  Bell,
} from 'lucide-react';
import {
  BREVITY_OPTIONS,
  EMOJI_OPTIONS,
  ROAST_LABELS,
  VIBE_OPTIONS,
  applyFeedback,
  createDefaultMemory,
  getVibeBadgeLabel,
  observeUserMessage,
  type CoachFeedbackTag,
  type CoachMemory,
  type CoachNudge,
} from '../lib/coach-memory';
import { safeRandomId } from '../lib/safe-id';

export type CoachProfile = {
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
};

export type CoachLog = {
  id: string;
  kind: string;
  label: string;
  value: string;
  date: string;
};

export type CoachWeather = {
  city: string;
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  label: string;
};

export type ChatMessage = {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  error?: boolean;
  feedback?: 'up' | 'down';
};

function chatStorageKey(userId: string) {
  const safe = (userId || 'local-user').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `stayfit_coach_chat_${safe}`;
}

function loadSavedMessages(userId: string): ChatMessage[] {
  try {
    const raw =
      window.localStorage.getItem(chatStorageKey(userId)) ||
      window.localStorage.getItem('stayfit_coach_chat');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (m): m is ChatMessage =>
          m &&
          typeof m.id === 'string' &&
          (m.role === 'user' || m.role === 'model') &&
          typeof m.text === 'string'
      )
      .slice(-40);
  } catch {
    return [];
  }
}

function saveMessages(userId: string, messages: ChatMessage[]) {
  try {
    const clean = messages.filter(m => !m.error && m.text.trim().length > 0);
    window.localStorage.setItem(
      chatStorageKey(userId),
      JSON.stringify(clean.slice(-40))
    );
  } catch {
    // Ignore storage errors.
  }
}

function renderInlineBold(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    return <span key={idx}>{part}</span>;
  });
}

function FormattedMessage({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: string[] = [];
  let orderedItems: string[] = [];
  let keyCounter = 0;

  const flushLists = () => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={`ul-${keyCounter++}`} className="chat-list">
          {listItems.map((item, i) => (
            <li key={i}>{renderInlineBold(item)}</li>
          ))}
        </ul>
      );
      listItems = [];
    }
    if (orderedItems.length > 0) {
      blocks.push(
        <ol key={`ol-${keyCounter++}`} className="chat-list ordered">
          {orderedItems.map((item, i) => (
            <li key={i}>{renderInlineBold(item)}</li>
          ))}
        </ol>
      );
      orderedItems = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushLists();
      continue;
    }
    const bulletMatch = /^[-*•]\s+(.*)$/.exec(line);
    if (bulletMatch) {
      if (orderedItems.length > 0) flushLists();
      listItems.push(bulletMatch[1]);
      continue;
    }
    const numberedMatch = /^\d+\.\s+(.*)$/.exec(line);
    if (numberedMatch) {
      if (listItems.length > 0) flushLists();
      orderedItems.push(numberedMatch[1]);
      continue;
    }
    flushLists();
    blocks.push(<p key={`p-${keyCounter++}`}>{renderInlineBold(line)}</p>);
  }
  flushLists();

  return <div className="chat-formatted">{blocks}</div>;
}

const FEEDBACK_TAGS: Array<{ tag: CoachFeedbackTag; label: string }> = [
  { tag: 'too_harsh', label: 'Too harsh' },
  { tag: 'too_soft', label: 'Too soft' },
  { tag: 'too_long', label: 'Too long' },
  { tag: 'not_funny', label: 'Not funny' },
];

export default function CoachChat({
  userId,
  open,
  initialTab = 'chat',
  onClose,
  profile,
  logs,
  weather,
  water,
  completedExercises,
  routine,
  memory,
  onMemoryChange,
  nudge,
  onRefreshNudge,
  onSendSampleNotification,
  onMessagesChange,
  coachQuota,
  onQuotaChange,
}: {
  userId: string;
  open: boolean;
  initialTab?: 'chat' | 'style';
  onClose: () => void;
  profile: CoachProfile;
  logs: CoachLog[];
  weather: CoachWeather | null;
  water: number;
  completedExercises: string[];
  routine: Array<{ id: string; name: string; prescription: string }>;
  memory: CoachMemory;
  onMemoryChange: (next: CoachMemory) => void;
  nudge: CoachNudge;
  onRefreshNudge: () => void;
  onSendSampleNotification: () => void;
  onMessagesChange?: (messages: ChatMessage[]) => void;
  coachQuota?: { used: number; limit: number; remaining: number; tier: string } | null;
  onQuotaChange?: () => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    loadSavedMessages(userId)
  );
  const [draft, setDraft] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [lastPrompt, setLastPrompt] = useState('');
  const [panel, setPanel] = useState<'chat' | 'style'>(initialTab);
  const [adaptedToast, setAdaptedToast] = useState('');
  const [pendingDownMsgId, setPendingDownMsgId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setMessages(loadSavedMessages(userId));
  }, [userId]);

  useEffect(() => {
    saveMessages(userId, messages);
    onMessagesChange?.(messages.filter(m => !m.error));
  }, [messages, userId]);

  useEffect(() => {
    if (!open) return;
    setPanel(initialTab);
    const focusTimer =
      initialTab === 'chat'
        ? window.setTimeout(() => inputRef.current?.focus(), 140)
        : null;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      if (focusTimer) window.clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, initialTab, onClose]);

  useEffect(() => {
    if (open && panel === 'chat') {
      endRef.current?.scrollIntoView({ behavior: streaming ? 'auto' : 'smooth' });
    }
  }, [messages, open, panel, streaming]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  function flashAdaptation(note: string) {
    setAdaptedToast(note);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setAdaptedToast(''), 3400);
  }

  function updateMemoryField<K extends keyof CoachMemory>(
    key: K,
    value: CoachMemory[K],
    note?: string
  ) {
    const next: CoachMemory = {
      ...memory,
      [key]: value,
      lastUpdated: new Date().toISOString(),
    };
    onMemoryChange(next);
    if (note) flashAdaptation(note);
  }

  async function runBackgroundLearning(
    snapshotMessages: ChatMessage[],
    currentMemory: CoachMemory
  ) {
    if (!currentMemory.autoLearn || snapshotMessages.length < 4) return;
    try {
      const response = await fetch('/api/coach/learn', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-stayfit-user': userId,
        },
        body: JSON.stringify({
          messages: snapshotMessages
            .filter(m => !m.error && m.text.trim().length > 0)
            .slice(-16)
            .map(m => ({ role: m.role, text: m.text })),
          memory: currentMemory,
        }),
      });
      if (!response.ok) return;
      const data = (await response.json()) as {
        personaSummary?: string;
        learnedTraits?: string[];
        suggestedVibe?: CoachMemory['vibe'];
        suggestedRoastLevel?: 0 | 1 | 2 | 3;
        suggestedBrevity?: CoachMemory['brevity'];
        suggestedEmojiLevel?: CoachMemory['emojiLevel'];
      };
      const mergedTraits = Array.isArray(data.learnedTraits)
        ? data.learnedTraits
            .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
            .slice(0, 6)
        : currentMemory.learnedTraits;
      const nextMemory: CoachMemory = {
        ...currentMemory,
        personaSummary:
          typeof data.personaSummary === 'string' && data.personaSummary.trim()
            ? data.personaSummary.trim()
            : currentMemory.personaSummary,
        learnedTraits: mergedTraits,
        vibe: data.suggestedVibe || currentMemory.vibe,
        roastLevel:
          data.suggestedRoastLevel === 0 ||
          data.suggestedRoastLevel === 1 ||
          data.suggestedRoastLevel === 2 ||
          data.suggestedRoastLevel === 3
            ? data.suggestedRoastLevel
            : currentMemory.roastLevel,
        brevity: data.suggestedBrevity || currentMemory.brevity,
        emojiLevel: data.suggestedEmojiLevel || currentMemory.emojiLevel,
        lastUpdated: new Date().toISOString(),
      };
      onMemoryChange(nextMemory);
      if (
        nextMemory.vibe !== currentMemory.vibe ||
        nextMemory.roastLevel !== currentMemory.roastLevel
      ) {
        flashAdaptation(
          `Coach adapted to ${getVibeBadgeLabel(nextMemory).toLowerCase()}`
        );
      } else {
        flashAdaptation('Coach updated what it learned about your style');
      }
    } catch {
      // Learning runs quietly in the background without disrupting chat.
    }
  }

  function handleFeedback(
    msgId: string,
    rating: 'up' | 'down',
    tag?: CoachFeedbackTag
  ) {
    setMessages(prev =>
      prev.map(m => (m.id === msgId ? { ...m, feedback: rating } : m))
    );
    if (rating === 'down' && !tag) {
      setPendingDownMsgId(msgId);
      return;
    }
    setPendingDownMsgId(null);
    const result = applyFeedback(memory, rating, tag || (rating === 'up' ? 'spot_on' : undefined));
    onMemoryChange(result.memory);
    flashAdaptation(result.adaptedNote);
    if (result.memory.autoLearn) {
      void runBackgroundLearning(messages, result.memory);
    }
  }

  function stopStreaming() {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  }

  function resetChat() {
    stopStreaming();
    setMessages([]);
    setErrorText('');
    setLastPrompt('');
    setDraft('');
    setPendingDownMsgId(null);
    try {
      window.localStorage.removeItem(chatStorageKey(userId));
    } catch {
      // Ignore storage errors.
    }
    inputRef.current?.focus();
  }

  async function sendMessage(rawText: string, isRetry = false) {
    const text = rawText.trim();
    if (!text || streaming) return;

    setPanel('chat');
    setErrorText('');
    setLastPrompt(text);
    setPendingDownMsgId(null);
    if (!isRetry) setDraft('');

    const observed = isRetry
      ? { memory, adaptedNote: null }
      : observeUserMessage(memory, text);
    const activeMemory = observed.memory;
    if (!isRetry) {
      onMemoryChange(activeMemory);
      if (observed.adaptedNote) flashAdaptation(observed.adaptedNote);
    }

    const priorHistory = messages
      .filter(m => !m.error && m.text.trim().length > 0)
      .slice(-16)
      .map(m => ({ role: m.role, text: m.text }));

    const userMsg: ChatMessage = {
      id: safeRandomId(),
      role: 'user',
      text,
      timestamp: new Date().toISOString(),
    };
    const modelMsgId = safeRandomId();
    const assistantPlaceholder: ChatMessage = {
      id: modelMsgId,
      role: 'model',
      text: '',
      timestamp: new Date().toISOString(),
    };

    const nextList = isRetry
      ? [...messages.filter(m => !m.error), assistantPlaceholder]
      : [...messages.filter(m => !m.error), userMsg, assistantPlaceholder];

    setMessages(nextList);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;
    let accumulatedReply = '';

    try {
      const response = await fetch('/api/coach/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-stayfit-user': userId,
        },
        body: JSON.stringify({
          message: text,
          history: isRetry ? priorHistory.slice(0, -1) : priorHistory,
          profile,
          logs: logs.slice(0, 15),
          weather,
          water,
          completedExercises,
          routine,
          memory: activeMemory,
        }),
        signal: controller.signal,
      });

      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.includes('text/event-stream')) {
        let message = 'Your coach could not respond right now. Please try again.';
        try {
          const data = await response.json();
          if (data?.error) message = String(data.error);
        } catch {
          // Keep default message.
        }
        throw new Error(message);
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('Streaming response unavailable.');

      const decoder = new TextDecoder();
      let buffer = '';
      let streamError = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const chunk of events) {
          const line = chunk.split('\n').find(l => l.startsWith('data: '));
          if (!line) continue;
          const rawJson = line.slice(6).trim();
          if (!rawJson) continue;
          try {
            const evt = JSON.parse(rawJson) as {
              type: string;
              text?: string;
              message?: string;
            };
            if (evt.type === 'delta' && evt.text) {
              accumulatedReply += evt.text;
              const deltaText = evt.text;
              setMessages(prev =>
                prev.map(m =>
                  m.id === modelMsgId ? { ...m, text: m.text + deltaText } : m
                )
              );
            } else if (evt.type === 'error') {
              streamError =
                evt.message || 'Your coach could not complete the reply.';
            }
          } catch {
            // Skip malformed SSE event.
          }
        }
      }

      if (streamError) {
        setMessages(prev =>
          prev.filter(m => m.id !== modelMsgId || m.text.trim().length > 0)
        );
        setErrorText(streamError);
      } else {
        onQuotaChange?.();
        if (
          accumulatedReply.trim() &&
          activeMemory.autoLearn &&
          activeMemory.totalMessages % 3 === 0
        ) {
          const snapshot = nextList.map(m =>
            m.id === modelMsgId ? { ...m, text: accumulatedReply } : m
          );
          void runBackgroundLearning(snapshot, activeMemory);
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') {
        setMessages(prev =>
          prev.filter(m => m.id !== modelMsgId || m.text.trim().length > 0)
        );
      } else {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to reach your coach. Please try again.';
        setMessages(prev => prev.filter(m => m.id !== modelMsgId));
        setErrorText(message);
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setStreaming(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(draft);
    }
  }

  const topTopics = Object.entries(memory.topicsAsked)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);

  if (!open) return null;

  return (
    <div
      className="coach-backdrop"
      role="presentation"
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        className="coach-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Stay Fit AI Coach live chat"
      >
        <header className="coach-drawer-head">
          <div className="coach-drawer-identity">
            <span className="coach-drawer-badge" aria-hidden="true">
              <Sparkles size={17} />
            </span>
            <div>
              <div className="coach-drawer-title-row">
                <h2>Stay Fit Coach</h2>
                <button
                  type="button"
                  className={
                    panel === 'style'
                      ? 'coach-live-tag active'
                      : 'coach-live-tag'
                  }
                  onClick={() => setPanel(p => (p === 'style' ? 'chat' : 'style'))}
                  title="Customize coach tone and learned style"
                >
                  <i /> {getVibeBadgeLabel(memory)}
                </button>
              </div>
              <p className="coach-drawer-sub">
                {profile.goal}
                {weather
                  ? ` · ${Math.round(weather.temperature)}°C in ${weather.city.split(',')[0]}`
                  : ''}
              </p>
            </div>
          </div>
          <div className="coach-drawer-actions">
            <button
              type="button"
              className={
                panel === 'style' ? 'coach-icon-btn active' : 'coach-icon-btn'
              }
              onClick={() => setPanel(p => (p === 'style' ? 'chat' : 'style'))}
              title="Coach personality & memory"
              aria-label="Coach personality and memory"
            >
              <SlidersHorizontal size={15} />
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                className="coach-icon-btn"
                onClick={resetChat}
                title="Start a new chat (keeps learned style)"
                aria-label="Start a new chat"
              >
                <RotateCcw size={15} />
              </button>
            )}
            <button
              type="button"
              className="coach-icon-btn"
              onClick={onClose}
              title="Close coach chat"
              aria-label="Close coach chat"
            >
              <X size={18} />
            </button>
          </div>
        </header>

        {adaptedToast && (
          <div className="coach-adapted-bar" role="status">
            <Brain size={13} />
            <span>{adaptedToast}</span>
          </div>
        )}

        {panel === 'style' ? (
          <div className="coach-style-panel">
            <div className="style-section">
              <small>PERSONALITY VIBE</small>
              <div className="vibe-grid">
                {VIBE_OPTIONS.map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    className={
                      memory.vibe === opt.id ? 'vibe-card active' : 'vibe-card'
                    }
                    onClick={() => {
                      const nextRoast: 0 | 1 | 2 | 3 =
                        opt.id === 'sarcastic'
                          ? (Math.max(memory.roastLevel, 2) as 0 | 1 | 2 | 3)
                          : opt.id === 'supportive'
                            ? 0
                            : opt.id === 'witty'
                              ? (Math.max(memory.roastLevel, 1) as 0 | 1 | 2 | 3)
                              : memory.roastLevel;
                      onMemoryChange({
                        ...memory,
                        vibe: opt.id,
                        roastLevel: nextRoast,
                        lastUpdated: new Date().toISOString(),
                      });
                      flashAdaptation(`Switched to ${opt.label.toLowerCase()}`);
                    }}
                  >
                    <b>{opt.label}</b>
                    <span>{opt.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="style-section">
              <div className="style-row-head">
                <small>ROAST & TEASING LEVEL</small>
                <span className="style-pill">
                  {memory.roastLevel}/3 · {ROAST_LABELS[memory.roastLevel]}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={3}
                step={1}
                value={memory.roastLevel}
                onChange={e =>
                  updateMemoryField(
                    'roastLevel',
                    Number(e.target.value) as 0 | 1 | 2 | 3,
                    `Roast level set to ${ROAST_LABELS[Number(e.target.value) as 0 | 1 | 2 | 3]}`
                  )
                }
                className="roast-slider"
                aria-label="Roast level"
              />
              <div className="roast-ticks">
                <span>Off</span>
                <span>Gentle</span>
                <span>Cheeky</span>
                <span>Full roast</span>
              </div>
            </div>

            <div className="style-split">
              <div className="style-section">
                <small>REPLY LENGTH</small>
                <div className="seg-group">
                  {BREVITY_OPTIONS.map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      className={
                        memory.brevity === opt.id ? 'seg-btn active' : 'seg-btn'
                      }
                      onClick={() => updateMemoryField('brevity', opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="style-section">
                <small>EMOJIS</small>
                <div className="seg-group">
                  {EMOJI_OPTIONS.map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      className={
                        memory.emojiLevel === opt.id
                          ? 'seg-btn active'
                          : 'seg-btn'
                      }
                      onClick={() => updateMemoryField('emojiLevel', opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="style-section">
              <small>CUSTOM STYLE NOTE</small>
              <textarea
                className="style-note-input"
                rows={2}
                maxLength={400}
                value={memory.customStyleNote}
                onChange={e =>
                  updateMemoryField('customStyleNote', e.target.value)
                }
                placeholder='e.g. "Sarcastic dry humor, call me out if I skip warm-ups."'
              />
            </div>

            <label className="style-toggle">
              <input
                type="checkbox"
                checked={memory.autoLearn}
                onChange={e =>
                  updateMemoryField(
                    'autoLearn',
                    e.target.checked,
                    e.target.checked
                      ? 'Auto-learning enabled'
                      : 'Auto-learning paused'
                  )
                }
              />
              <span>
                <b>Learn from my chats automatically</b>
                <small>
                  Adapts tone, humor, length, and nudges from your messages and
                  reactions over time.
                </small>
              </span>
            </label>

            <div className="style-memory-card">
              <div className="style-row-head">
                <small>
                  <Brain size={12} /> WHAT COACH LEARNED ABOUT YOU
                </small>
                <span className="style-count">
                  {memory.totalMessages} msgs · {memory.positiveCount}👍{' '}
                  {memory.negativeCount}👎
                </span>
              </div>
              {memory.personaSummary ? (
                <p className="memory-summary">{memory.personaSummary}</p>
              ) : (
                <p className="memory-summary muted">
                  Keep chatting and reacting to replies — Coach learns your
                  style, pace, and humor automatically.
                </p>
              )}
              {memory.learnedTraits.length > 0 && (
                <div className="trait-list">
                  {memory.learnedTraits.map(trait => (
                    <span key={trait} className="trait-chip">
                      {trait}
                    </span>
                  ))}
                </div>
              )}
              {topTopics.length > 0 && (
                <p className="memory-topics">
                  Top topics:{' '}
                  {topTopics.map(([topic, n]) => `${topic} (${n})`).join(', ')}
                </p>
              )}
              <div className="style-card-actions">
                <button
                  type="button"
                  className="outline compact"
                  onClick={() => {
                    onRefreshNudge();
                    onSendSampleNotification();
                  }}
                >
                  <Bell size={13} /> Test notification vibe
                </button>
                <button
                  type="button"
                  className="timer-reset"
                  onClick={() => {
                    onMemoryChange(createDefaultMemory());
                    flashAdaptation('Coach memory reset to default');
                  }}
                >
                  <RotateCcw size={13} /> Reset memory
                </button>
              </div>
            </div>

            <button
              type="button"
              className="primary full"
              onClick={() => {
                onRefreshNudge();
                setPanel('chat');
              }}
            >
              Back to live chat
            </button>
          </div>
        ) : (
          <>
            <div className="coach-messages" aria-live="polite">
              {messages.length === 0 && (
                <div className="coach-welcome">
                  <div className="coach-welcome-card">
                    <div className="coach-welcome-top">
                      <small>
                        {nudge.source === 'ai'
                          ? 'PERSONALIZED LIVE COACH'
                          : 'YOUR PERSONAL COACH'}
                      </small>
                      <button
                        type="button"
                        className="welcome-tune-btn"
                        onClick={() => setPanel('style')}
                      >
                        <SlidersHorizontal size={11} /> Tune vibe
                      </button>
                    </div>
                    <h3>{nudge.chatGreeting}</h3>
                  </div>
                  <div className="coach-suggestions">
                    <div className="style-row-head">
                      <small>TAILORED PROMPTS</small>
                      <button
                        type="button"
                        className="welcome-tune-btn"
                        onClick={onRefreshNudge}
                        title="Refresh tailored prompts"
                      >
                        <RefreshCw size={11} /> Refresh
                      </button>
                    </div>
                    {nudge.quickPrompts.map(prompt => (
                      <button
                        key={prompt}
                        type="button"
                        className="coach-suggestion"
                        onClick={() => sendMessage(prompt)}
                      >
                        <span>{prompt}</span>
                        <Send size={13} />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((msg, idx) => {
                const isLastModel =
                  msg.role === 'model' && idx === messages.length - 1;
                const isThinking = streaming && isLastModel && !msg.text;
                const showFeedback =
                  msg.role === 'model' &&
                  !isThinking &&
                  !(streaming && isLastModel) &&
                  msg.text.trim().length > 0;
                return (
                  <div
                    key={msg.id}
                    className={
                      msg.role === 'user' ? 'chat-row user' : 'chat-row model'
                    }
                  >
                    {msg.role === 'model' && (
                      <span className="chat-avatar" aria-hidden="true">
                        <Sparkles size={13} />
                      </span>
                    )}
                    <div className="chat-msg-stack">
                      <div
                        className={
                          msg.role === 'user'
                            ? 'chat-bubble user'
                            : 'chat-bubble model'
                        }
                      >
                        {isThinking ? (
                          <span
                            className="chat-typing"
                            aria-label="Coach is thinking"
                          >
                            <i />
                            <i />
                            <i />
                          </span>
                        ) : msg.role === 'model' ? (
                          <>
                            <FormattedMessage text={msg.text} />
                            {streaming && isLastModel && (
                              <span
                                className="chat-caret"
                                aria-hidden="true"
                              />
                            )}
                          </>
                        ) : (
                          <p className="chat-user-text">{msg.text}</p>
                        )}
                      </div>
                      {showFeedback && (
                        <div className="chat-feedback-bar">
                          <button
                            type="button"
                            className={
                              msg.feedback === 'up'
                                ? 'chat-fb-btn active'
                                : 'chat-fb-btn'
                            }
                            onClick={() => handleFeedback(msg.id, 'up')}
                            aria-label="Good response"
                            title="More like this"
                          >
                            <ThumbsUp size={11} />
                          </button>
                          <button
                            type="button"
                            className={
                              msg.feedback === 'down'
                                ? 'chat-fb-btn active down'
                                : 'chat-fb-btn'
                            }
                            onClick={() => handleFeedback(msg.id, 'down')}
                            aria-label="Adjust response tone"
                            title="Adjust tone"
                          >
                            <ThumbsDown size={11} />
                          </button>
                          {pendingDownMsgId === msg.id && (
                            <div className="chat-fb-tags">
                              {FEEDBACK_TAGS.map(item => (
                                <button
                                  key={item.tag}
                                  type="button"
                                  className="chat-fb-tag"
                                  onClick={() =>
                                    handleFeedback(msg.id, 'down', item.tag)
                                  }
                                >
                                  {item.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {errorText && (
                <div className="chat-error" role="alert">
                  <AlertCircle size={16} />
                  <div>
                    <p>{errorText}</p>
                    {lastPrompt && (
                      <button
                        type="button"
                        className="chat-retry"
                        disabled={streaming}
                        onClick={() => sendMessage(lastPrompt, true)}
                      >
                        <RefreshCw size={13} /> Try again
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>

            <footer className="coach-composer">
              <div className="coach-input-wrap">
                <textarea
                  ref={inputRef}
                  value={draft}
                  onChange={e => setDraft(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    memory.vibe === 'sarcastic' || memory.roastLevel >= 2
                      ? 'Say something bold (or give me an excuse to roast)…'
                      : 'Ask about form, pacing, recovery, or your plan…'
                  }
                  rows={1}
                  maxLength={2000}
                  disabled={streaming}
                  aria-label="Message your coach"
                />
                {streaming ? (
                  <button
                    type="button"
                    className="coach-send-btn stop"
                    onClick={stopStreaming}
                    aria-label="Stop response"
                    title="Stop response"
                  >
                    <Square size={14} fill="currentColor" />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="coach-send-btn"
                    disabled={!draft.trim()}
                    onClick={() => sendMessage(draft)}
                    aria-label="Send message"
                    title="Send message"
                  >
                    <Send size={15} />
                  </button>
                )}
              </div>
              <small className="coach-disclaimer">
                {coachQuota
                  ? `${coachQuota.remaining} of ${coachQuota.limit} daily replies left (${coachQuota.tier}) · `
                  : ''}
                Zero-equipment home coaching · Never mocks body weight, pain, or health.
              </small>
            </footer>
          </>
        )}
      </section>
    </div>
  );
}
