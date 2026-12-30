import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Disc3,
  ExternalLink,
  Laptop,
  LogOut,
  Music2,
  Pause,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { FitnessLevel } from '../../shared/programmes';
import { isTrustedOAuthOrigin } from '../lib/oauthOrigin';

type WorkoutMix = {
  id: string;
  title: string;
  mood: string;
  phaseNote: string;
  spotifyPlaylistId: string;
  categories: string[];
};

interface SpotifyUser {
  displayName: string;
  product: string;
  imageUrl: string | null;
}

interface SpotifyStatus {
  configured: boolean;
  connected: boolean;
  redirectUri: string;
  user: SpotifyUser | null;
}

interface PlaybackDevice {
  id: string;
  name: string;
  type: string;
  isActive: boolean;
  volumePercent: number;
}

interface UserPlaylist {
  id: string;
  name: string;
  uri: string;
  trackCount: number;
  owner: string;
  imageUrl: string | null;
}

interface PlayerState {
  active: boolean;
  isPlaying?: boolean;
  progressMs?: number;
  durationMs?: number;
  shuffleState?: boolean;
  repeatState?: 'off' | 'context' | 'track';
  contextUri?: string | null;
  device?: PlaybackDevice | null;
  track?: {
    id: string;
    name: string;
    artists: string;
    album: string;
    imageUrl: string | null;
    uri: string;
  } | null;
}

interface SpotifyWebPlayer {
  connect: () => Promise<boolean>;
  disconnect: () => void;
  addListener: (event: string, cb: (payload: unknown) => void) => boolean;
}

declare global {
  interface Window {
    Spotify?: {
      Player: new (options: {
        name: string;
        getOAuthToken: (cb: (token: string) => void) => void;
        volume?: number;
      }) => SpotifyWebPlayer;
    };
    onSpotifyWebPlaybackSDKReady?: () => void;
  }
}

const CURATED_MIXES: WorkoutMix[] = [
  {
    id: 'workout',
    title: 'Workout',
    mood: 'All-round energy',
    phaseNote: 'Full-body & core · steady groove',
    spotifyPlaylistId: '37i9dQZF1DX70RN3TfWWJh',
    categories: ['General full-body fitness', 'Core strength & stability'],
  },
  {
    id: 'beast-mode',
    title: 'Beast Mode',
    mood: 'High intensity',
    phaseNote: 'Strength & muscle · heavy motivation',
    spotifyPlaylistId: '37i9dQZF1DX76Wlfdnj7AP',
    categories: ['Muscle development', 'Bodyweight strength building'],
  },
  {
    id: 'power-workout',
    title: 'Power Workout',
    mood: 'Hip-hop focus',
    phaseNote: 'Main sets · confident drive',
    spotifyPlaylistId: '37i9dQZF1DWUVpAXiEPK8P',
    categories: ['Bodyweight strength building', 'Muscle development'],
  },
  {
    id: 'power-hour',
    title: 'Power Hour',
    mood: 'Cardio & sweat',
    phaseNote: 'Endurance & HIIT · upbeat tempo',
    spotifyPlaylistId: '37i9dQZF1DX32NsLKyzScr',
    categories: [
      'Cardiovascular fitness & endurance',
      'Weight management & fat loss',
    ],
  },
  {
    id: 'dance-hits',
    title: 'Dance Hits',
    mood: 'Feel-good cardio',
    phaseNote: 'Fat loss & conditioning · high bounce',
    spotifyPlaylistId: '37i9dQZF1DX0BcQWzuB7ZO',
    categories: [
      'Weight management & fat loss',
      'Cardiovascular fitness & endurance',
    ],
  },
  {
    id: 'happy-hits',
    title: 'Happy Hits!',
    mood: 'Upbeat pop',
    phaseNote: 'Warm-up · bright, easy rhythm',
    spotifyPlaylistId: '37i9dQZF1DXdPec7aLTmlC',
    categories: ['General full-body fitness'],
  },
  {
    id: 'lofi-beats',
    title: 'lofi beats',
    mood: 'Lo-fi calm',
    phaseNote: 'Cool-down & recovery · slow breathing',
    spotifyPlaylistId: '37i9dQZF1DWWQRwui0ExPn',
    categories: ['Recovery & active rest'],
  },
  {
    id: 'peaceful-piano',
    title: 'Peaceful Piano',
    mood: 'Stretch & unwind',
    phaseNote: 'Mobility & deep stretching · calm focus',
    spotifyPlaylistId: '37i9dQZF1DX4sWSpwq3LiO',
    categories: ['Flexibility & mobility', 'Recovery & active rest'],
  },
];

function getRecommendedMixId(category: string, level: FitnessLevel): string {
  if (
    category === 'Bodyweight strength building' ||
    category === 'Muscle development'
  ) {
    return level === 'Advanced' ? 'beast-mode' : 'power-workout';
  }
  const match = CURATED_MIXES.find(mix => mix.categories.includes(category));
  return match ? match.id : 'workout';
}

function formatMs(ms: number | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '0:00';
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export default function WorkoutSoundtrack({
  category,
  level,
}: {
  category: string;
  level: FitnessLevel;
}) {
  const recommendedId = getRecommendedMixId(category, level);
  const [selectedId, setSelectedId] = useState<string>(recommendedId);
  const [sourceTab, setSourceTab] = useState<'mixes' | 'library'>('mixes');

  // OAuth status
  const [status, setStatus] = useState<SpotifyStatus | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const popupRef = useRef<Window | null>(null);
  const pollPopupRef = useRef<number | null>(null);

  // Connected playback state
  const [playerState, setPlayerState] = useState<PlayerState>({ active: false });
  const [devices, setDevices] = useState<PlaybackDevice[]>([]);
  const [userPlaylists, setUserPlaylists] = useState<UserPlaylist[]>([]);
  const [webDeviceId, setWebDeviceId] = useState<string | null>(null);
  const [sdkReady, setSdkReady] = useState(false);
  const [volume, setVolume] = useState(70);
  const [displayProgress, setDisplayProgress] = useState(0);
  const [busyAction, setBusyAction] = useState(false);
  const sdkPlayerRef = useRef<SpotifyWebPlayer | null>(null);
  const volumeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSelectedId(recommendedId);
  }, [recommendedId]);

  const stopPopupPolling = () => {
    if (pollPopupRef.current !== null) {
      window.clearInterval(pollPopupRef.current);
      pollPopupRef.current = null;
    }
  };

  const fetchStatus = useCallback(async () => {
    try {
      const resp = await fetch('/api/spotify/status', { credentials: 'include' });
      if (!resp.ok) return;
      const data = (await resp.json()) as SpotifyStatus;
      setStatus(data);
    } catch {
      // Keep previous status silently.
    }
  }, []);

  const fetchPlayerState = useCallback(async () => {
    try {
      const resp = await fetch('/api/spotify/player/state', {
        credentials: 'include',
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as PlayerState;
      setPlayerState(data);
      if (typeof data.progressMs === 'number') setDisplayProgress(data.progressMs);
      if (typeof data.device?.volumePercent === 'number') {
        setVolume(data.device.volumePercent);
      }
    } catch {
      // Transient polling failure ignored.
    }
  }, []);

  const fetchDevices = useCallback(async () => {
    try {
      const resp = await fetch('/api/spotify/devices', {
        credentials: 'include',
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as { devices?: PlaybackDevice[] };
      setDevices(data.devices || []);
    } catch {
      // Ignore transient failure.
    }
  }, []);

  const fetchUserPlaylists = useCallback(async () => {
    try {
      const resp = await fetch('/api/spotify/playlists', {
        credentials: 'include',
      });
      if (!resp.ok) return;
      const data = (await resp.json()) as { playlists?: UserPlaylist[] };
      setUserPlaylists(data.playlists || []);
    } catch {
      // Ignore transient failure.
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  // Listen for OAuth popup completion with strict same-origin verification
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPopupPolling();
        popupRef.current = null;
        setConnecting(false);
        setNotice(null);
        void fetchStatus();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPopupPolling();
        popupRef.current = null;
        setConnecting(false);
        setNotice(event.data.error || 'Could not connect Spotify.');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPopupPolling();
    };
  }, [fetchStatus]);

  const isConnected = Boolean(status?.connected);
  const isPremium = status?.user?.product === 'premium';

  // Poll playback state, devices, and user playlists when connected
  useEffect(() => {
    if (!isConnected) {
      setPlayerState({ active: false });
      setDevices([]);
      setUserPlaylists([]);
      return;
    }
    void fetchPlayerState();
    void fetchDevices();
    void fetchUserPlaylists();

    const interval = window.setInterval(() => {
      void fetchPlayerState();
    }, 3500);
    return () => window.clearInterval(interval);
  }, [isConnected, fetchPlayerState, fetchDevices, fetchUserPlaylists]);

  // Smooth local progress bar ticker while playing
  useEffect(() => {
    if (!playerState.active || !playerState.isPlaying) return;
    const duration = playerState.durationMs || 0;
    const ticker = window.setInterval(() => {
      setDisplayProgress(prev =>
        duration > 0 ? Math.min(duration, prev + 500) : prev + 500
      );
    }, 500);
    return () => window.clearInterval(ticker);
  }, [playerState.active, playerState.isPlaying, playerState.durationMs]);

  // Initialize Spotify Web Playback SDK in-browser speaker for Premium users
  useEffect(() => {
    if (!isConnected || !isPremium) {
      if (sdkPlayerRef.current) {
        sdkPlayerRef.current.disconnect();
        sdkPlayerRef.current = null;
      }
      setWebDeviceId(null);
      setSdkReady(false);
      return;
    }

    let cancelled = false;

    const initPlayer = () => {
      if (cancelled || !window.Spotify || sdkPlayerRef.current) return;
      const player = new window.Spotify.Player({
        name: 'Stay Fit Web Player',
        getOAuthToken: cb => {
          fetch('/api/spotify/sdk-token', {
            method: 'POST',
            credentials: 'include',
          })
            .then(async res => {
              if (!res.ok) return;
              const data = (await res.json()) as { accessToken?: string };
              if (data.accessToken) cb(data.accessToken);
            })
            .catch(() => {
              // SDK will retry on next action if token fetch fails transiently.
            });
        },
        volume: 0.7,
      });

      player.addListener('ready', raw => {
        const info = raw as { device_id?: string };
        if (!cancelled && info.device_id) {
          setWebDeviceId(info.device_id);
          setSdkReady(true);
          void fetchDevices();
        }
      });

      player.addListener('not_ready', () => {
        if (!cancelled) {
          setSdkReady(false);
          setWebDeviceId(null);
        }
      });

      player.addListener('player_state_changed', () => {
        if (!cancelled) void fetchPlayerState();
      });

      player.addListener('account_error', () => {
        if (!cancelled) {
          setNotice(
            'Spotify Premium is required for the in-browser speaker. You can still control active devices or use previews.'
          );
        }
      });

      sdkPlayerRef.current = player;
      void player.connect();
    };

    if (window.Spotify) {
      initPlayer();
    } else {
      window.onSpotifyWebPlaybackSDKReady = initPlayer;
      if (!document.getElementById('spotify-web-playback-sdk')) {
        const script = document.createElement('script');
        script.id = 'spotify-web-playback-sdk';
        script.src = 'https://sdk.scdn.co/spotify-player.js';
        script.async = true;
        document.body.appendChild(script);
      }
    }

    return () => {
      cancelled = true;
      if (sdkPlayerRef.current) {
        sdkPlayerRef.current.disconnect();
        sdkPlayerRef.current = null;
      }
      setWebDeviceId(null);
      setSdkReady(false);
    };
  }, [isConnected, isPremium, fetchDevices, fetchPlayerState]);

  const handleConnect = async () => {
    setNotice(null);
    setConnecting(true);
    try {
      const resp = await fetch('/api/spotify/auth/url', {
        credentials: 'include',
      });
      const data = (await resp.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
        redirectUri?: string;
      };
      if (!resp.ok || !data.url) {
        setConnecting(false);
        const cbUrl = data.redirectUri || `${window.location.origin}/auth/callback`;
        setNotice(
          `${data.error || 'Spotify sign-in is not configured yet.'} Callback URL: ${cbUrl}`
        );
        return;
      }

      const popup = window.open(
        data.url,
        'spotify_oauth_popup',
        'width=520,height=720'
      );
      if (!popup) {
        setConnecting(false);
        setNotice('Please allow popups for this site to connect Spotify.');
        return;
      }

      popupRef.current = popup;
      stopPopupPolling();
      pollPopupRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPopupPolling();
        popupRef.current = null;
        setConnecting(false);
        await fetchStatus();
      }, 500);
    } catch {
      setConnecting(false);
      setNotice('Could not start Spotify connection. Try again.');
    }
  };

  const handleDisconnect = async () => {
    setNotice(null);
    try {
      await fetch('/api/spotify/logout', {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // Clear local state regardless.
    }
    if (sdkPlayerRef.current) {
      sdkPlayerRef.current.disconnect();
      sdkPlayerRef.current = null;
    }
    setWebDeviceId(null);
    setSdkReady(false);
    await fetchStatus();
  };

  const sendControl = async (
    path: string,
    method: 'PUT' | 'POST',
    body?: Record<string, unknown>
  ): Promise<boolean> => {
    setBusyAction(true);
    setNotice(null);
    try {
      const resp = await fetch(path, {
        method,
        credentials: 'include',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!resp.ok) {
        const data = (await resp.json().catch(() => ({}))) as { error?: string };
        setNotice(data.error || 'Spotify could not complete that playback action.');
        return false;
      }
      window.setTimeout(() => void fetchPlayerState(), 320);
      return true;
    } catch {
      setNotice('Could not reach Spotify playback controls.');
      return false;
    } finally {
      setBusyAction(false);
    }
  };

  const playContext = async (contextUri: string) => {
    const preferredDevice =
      devices.find(d => d.isActive)?.id || webDeviceId || devices[0]?.id;
    const payload: Record<string, unknown> = { contextUri };
    if (preferredDevice) payload.deviceId = preferredDevice;
    await sendControl('/api/spotify/player/play', 'PUT', payload);
  };

  const togglePlayPause = async () => {
    if (playerState.isPlaying) {
      await sendControl('/api/spotify/player/pause', 'PUT', {});
    } else {
      const preferredDevice =
        playerState.device?.id || webDeviceId || devices[0]?.id;
      const body: Record<string, unknown> = {};
      if (preferredDevice) body.deviceId = preferredDevice;
      await sendControl('/api/spotify/player/play', 'PUT', body);
    }
  };

  const cycleRepeat = async () => {
    const next =
      playerState.repeatState === 'off'
        ? 'context'
        : playerState.repeatState === 'context'
          ? 'track'
          : 'off';
    await sendControl('/api/spotify/player/repeat', 'PUT', { state: next });
  };

  const handleVolumeChange = (nextVol: number) => {
    setVolume(nextVol);
    if (volumeTimerRef.current !== null) {
      window.clearTimeout(volumeTimerRef.current);
    }
    volumeTimerRef.current = window.setTimeout(() => {
      void sendControl('/api/spotify/player/volume', 'PUT', {
        volumePercent: nextVol,
      });
    }, 220);
  };

  const handleSeek = async (pct: number) => {
    if (!playerState.durationMs) return;
    const targetMs = Math.round((pct / 100) * playerState.durationMs);
    setDisplayProgress(targetMs);
    await sendControl('/api/spotify/player/seek', 'PUT', {
      positionMs: targetMs,
    });
  };

  const activeMix =
    CURATED_MIXES.find(mix => mix.id === selectedId) || CURATED_MIXES[0];
  const recommendedMix =
    CURATED_MIXES.find(mix => mix.id === recommendedId) || CURATED_MIXES[0];

  const embedUrl = `https://open.spotify.com/embed/playlist/${activeMix.spotifyPlaylistId}?utm_source=generator&theme=0`;
  const openUrl = `https://open.spotify.com/playlist/${activeMix.spotifyPlaylistId}`;
  const progressPct =
    playerState.durationMs && playerState.durationMs > 0
      ? Math.min(100, (displayProgress / playerState.durationMs) * 100)
      : 0;

  return (
    <section className="panel music-panel" aria-label="Spotify workout soundtrack">
      <div className="music-head-row">
        <div className="music-title">
          <Music2 size={16} />
          <small>SPOTIFY SOUNDTRACK</small>
        </div>
        {isConnected && status?.user ? (
          <button
            type="button"
            className="spotify-disconnect-btn"
            onClick={handleDisconnect}
            title="Disconnect Spotify"
          >
            <LogOut size={12} /> Disconnect
          </button>
        ) : (
          <button
            type="button"
            className="spotify-connect-btn"
            onClick={handleConnect}
            disabled={connecting}
          >
            <Disc3 size={13} />
            {connecting ? 'Connecting…' : 'Connect Spotify'}
          </button>
        )}
      </div>

      {isConnected && status?.user ? (
        <div className="spotify-account-row">
          <span className="spotify-user-badge">
            <i /> {status.user.displayName}
          </span>
          <span className="spotify-tier-tag">
            {isPremium
              ? sdkReady
                ? 'In-app player ready'
                : 'Premium · remote ready'
              : 'Free account'}
          </span>
        </div>
      ) : (
        <>
          <h3>Recommended workout mix</h3>
          <p className="muted">
            Matched to <strong>{category}</strong> ({level}):{' '}
            <strong>{recommendedMix.title}</strong>. Connect your Spotify
            account to control playback directly from Stay Fit.
          </p>
        </>
      )}

      {notice && (
        <p className="spotify-inline-notice" role="status">
          {notice}
        </p>
      )}

      {isConnected && isPremium ? (
        <div className="spotify-controller">
          <div className="spotify-now-playing">
            {playerState.track?.imageUrl ? (
              <img
                src={playerState.track.imageUrl}
                alt={playerState.track.album || playerState.track.name}
                className="spotify-cover"
              />
            ) : (
              <div className="spotify-cover placeholder">
                <Disc3 size={20} />
              </div>
            )}
            <div className="spotify-track-meta">
              <b>{playerState.track?.name || 'Ready to play'}</b>
              <span>
                {playerState.track?.artists ||
                  'Pick a mix below to start music inside Stay Fit'}
              </span>
            </div>
          </div>

          <div className="spotify-progress-wrap">
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(progressPct)}
              aria-label="Seek track position"
              disabled={!playerState.active || !playerState.durationMs}
              onChange={e => void handleSeek(Number(e.target.value))}
            />
            <div className="spotify-time-row">
              <span>{formatMs(displayProgress)}</span>
              <span>{formatMs(playerState.durationMs)}</span>
            </div>
          </div>

          <div className="spotify-transport">
            <button
              type="button"
              className={playerState.shuffleState ? 'ctrl-icon active' : 'ctrl-icon'}
              aria-label="Toggle shuffle"
              disabled={busyAction}
              onClick={() =>
                void sendControl('/api/spotify/player/shuffle', 'PUT', {
                  state: !playerState.shuffleState,
                })
              }
            >
              <Shuffle size={14} />
            </button>
            <button
              type="button"
              className="ctrl-icon"
              aria-label="Previous track"
              disabled={busyAction}
              onClick={() => void sendControl('/api/spotify/player/previous', 'POST')}
            >
              <SkipBack size={16} />
            </button>
            <button
              type="button"
              className="ctrl-play"
              aria-label={playerState.isPlaying ? 'Pause' : 'Play'}
              disabled={busyAction}
              onClick={() => void togglePlayPause()}
            >
              {playerState.isPlaying ? <Pause size={17} /> : <Play size={17} />}
            </button>
            <button
              type="button"
              className="ctrl-icon"
              aria-label="Next track"
              disabled={busyAction}
              onClick={() => void sendControl('/api/spotify/player/next', 'POST')}
            >
              <SkipForward size={16} />
            </button>
            <button
              type="button"
              className={
                playerState.repeatState && playerState.repeatState !== 'off'
                  ? 'ctrl-icon active'
                  : 'ctrl-icon'
              }
              aria-label={`Repeat mode: ${playerState.repeatState || 'off'}`}
              disabled={busyAction}
              onClick={() => void cycleRepeat()}
            >
              <Repeat size={14} />
              {playerState.repeatState === 'track' && <sup>1</sup>}
            </button>
          </div>

          <div className="spotify-volume-row">
            <button
              type="button"
              className="ctrl-icon"
              aria-label={volume === 0 ? 'Unmute' : 'Mute'}
              onClick={() => handleVolumeChange(volume === 0 ? 70 : 0)}
            >
              {volume === 0 ? <VolumeX size={14} /> : <Volume2 size={14} />}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={volume}
              aria-label="Spotify volume"
              onChange={e => handleVolumeChange(Number(e.target.value))}
            />
            <span>{volume}%</span>
          </div>

          <div className="spotify-device-row">
            <Laptop size={13} />
            <select
              aria-label="Playback device"
              value={playerState.device?.id || webDeviceId || ''}
              onFocus={() => void fetchDevices()}
              onChange={e => {
                const nextDeviceId = e.target.value;
                if (!nextDeviceId) return;
                void sendControl('/api/spotify/player/transfer', 'PUT', {
                  deviceId: nextDeviceId,
                  play: Boolean(playerState.isPlaying),
                });
              }}
            >
              {devices.length === 0 && (
                <option value="">
                  {sdkReady ? 'Stay Fit Web Player' : 'Start Spotify on a device'}
                </option>
              )}
              {devices.map(d => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.type})
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : (
        <>
          {isConnected && !isPremium && (
            <p className="spotify-inline-notice">
              Spotify requires Premium for direct remote playback control. Use
              the built-in preview player below to stay inside Stay Fit.
            </p>
          )}
          <div className="soundtrack-embed">
            <iframe
              key={activeMix.spotifyPlaylistId}
              title={`Spotify Embed: ${activeMix.title}`}
              src={embedUrl}
              width="100%"
              height="152"
              frameBorder="0"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              loading="lazy"
            />
          </div>
        </>
      )}

      {isConnected && (
        <div className="spotify-source-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={sourceTab === 'mixes'}
            className={sourceTab === 'mixes' ? 'active' : ''}
            onClick={() => setSourceTab('mixes')}
          >
            Stay Fit Mixes
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={sourceTab === 'library'}
            className={sourceTab === 'library' ? 'active' : ''}
            onClick={() => {
              setSourceTab('library');
              if (userPlaylists.length === 0) void fetchUserPlaylists();
            }}
          >
            Your Playlists ({userPlaylists.length})
          </button>
        </div>
      )}

      {sourceTab === 'library' && isConnected ? (
        <div className="mix-list" role="list" aria-label="Your Spotify playlists">
          {userPlaylists.length === 0 ? (
            <p className="muted">No saved playlists found on your Spotify account yet.</p>
          ) : (
            userPlaylists.map(pl => {
              const isPlayingThis = playerState.contextUri === pl.uri;
              return (
                <button
                  key={pl.id}
                  type="button"
                  role="listitem"
                  className={isPlayingThis ? 'mix-item active' : 'mix-item'}
                  onClick={() => {
                    if (isPremium) {
                      void playContext(pl.uri);
                    } else {
                      setNotice(
                        'Direct playlist playback requires Spotify Premium. Tap Open in Spotify below to listen.'
                      );
                    }
                  }}
                >
                  <div>
                    <b>{pl.name}</b>
                    <span>
                      {pl.trackCount} tracks · {pl.owner}
                    </span>
                  </div>
                  <span className="mix-play-label">
                    {isPlayingThis ? 'Playing' : 'Play'}
                  </span>
                </button>
              );
            })
          )}
        </div>
      ) : (
        <div className="mix-list" role="list" aria-label="Curated workout mixes">
          {CURATED_MIXES.map(mix => {
            const mixUri = `spotify:playlist:${mix.spotifyPlaylistId}`;
            const isSelected =
              isConnected && isPremium
                ? playerState.contextUri === mixUri
                : mix.id === activeMix.id;
            const isRecommended = mix.id === recommendedMix.id;
            return (
              <button
                key={mix.id}
                type="button"
                role="listitem"
                className={isSelected ? 'mix-item active' : 'mix-item'}
                onClick={() => {
                  setSelectedId(mix.id);
                  if (isConnected && isPremium) {
                    void playContext(mixUri);
                  }
                }}
              >
                <div>
                  <b>
                    {mix.title}
                    {isRecommended && <span className="mix-rec-tag">Best fit</span>}
                  </b>
                  <span>
                    {mix.mood} · {mix.phaseNote}
                  </span>
                </div>
                <span className="mix-play-label">
                  {isSelected
                    ? 'Playing'
                    : isConnected && isPremium
                      ? 'Play'
                      : 'Load'}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="spotify-search-row">
        <a
          href="https://open.spotify.com/search/Afrobeats%20Workout/playlists"
          target="_blank"
          rel="noopener noreferrer"
        >
          <span>Afrobeats workout</span>
          <ArrowUpRight size={13} />
        </a>
        <a
          href="https://open.spotify.com/search/African%20Heat/playlists"
          target="_blank"
          rel="noopener noreferrer"
        >
          <span>African Heat</span>
          <ArrowUpRight size={13} />
        </a>
      </div>

      {!isConnected && (
        <a
          className="spotify-open-link"
          href={openUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          <span>
            <Disc3 size={14} /> Open <strong>{activeMix.title}</strong> in Spotify
          </span>
          <ExternalLink size={13} />
        </a>
      )}

      <p className="spotify-note">
        {isConnected && isPremium
          ? 'Controlling your Spotify playback directly inside Stay Fit — no need to switch apps.'
          : 'Connect Spotify Premium for full play, pause, skip, seek, volume, and device controls right inside your workout.'}
      </p>
    </section>
  );
}
