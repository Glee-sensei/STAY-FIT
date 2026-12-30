import crypto from 'node:crypto';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_SESSIONS = 5000;

export const SPOTIFY_AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
export const SPOTIFY_TOKEN_URL = 'https://accounts.spotify.com/api/token';
export const SPOTIFY_API_BASE = 'https://api.spotify.com/v1';

export const SPOTIFY_SCOPES = [
  'streaming',
  'user-read-email',
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
  'user-read-currently-playing',
  'playlist-read-private',
  'playlist-read-collaborative',
].join(' ');

export const STATE_COOKIE_NAME = 'spotify_oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'spotify_oauth_session';

export interface SpotifyUserProfile {
  id: string;
  displayName: string;
  product: string;
  imageUrl: string | null;
}

interface PendingStateEntry {
  nonceHash: string;
  codeVerifier: string;
  expiresAt: number;
}

export interface SpotifySessionEntry {
  accessToken: string;
  refreshToken: string | null;
  tokenExpiresAt: number;
  scope: string;
  user: SpotifyUserProfile;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __spotifyPendingStates?: Map<string, PendingStateEntry>;
  __spotifySessions?: Map<string, SpotifySessionEntry>;
};

const pendingStates = (globalStore.__spotifyPendingStates ??= new Map());
const sessions = (globalStore.__spotifySessions ??= new Map());

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  return Boolean(originHeader && originHeader === getExpectedOrigin());
}

export function getRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppUrl()}${callbackPath}`;
}

export function getSpotifyClientId(): string {
  return (
    process.env['SPOTIFY_CLIENT_ID']?.trim() ||
    process.env['Client_ID']?.trim() ||
    ''
  );
}

export function getSpotifyClientSecret(): string {
  return (
    process.env['SPOTIFY_CLIENT_SECRET']?.trim() ||
    process.env['Client_secret']?.trim() ||
    ''
  );
}

export function isSpotifyConfigured(): boolean {
  return Boolean(getSpotifyClientId() && getSpotifyClientSecret());
}

function getBasicAuthHeader(): string {
  const id = getSpotifyClientId();
  const secret = getSpotifyClientSecret();
  return `Basic ${Buffer.from(`${id}:${secret}`, 'utf8').toString('base64')}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function base64UrlEncode(buf: Buffer): string {
  return buf
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function createOAuthState(): {
  state: string;
  nonce: string;
  codeChallenge: string;
} {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }

  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  const codeVerifier = base64UrlEncode(crypto.randomBytes(48));
  const codeChallenge = base64UrlEncode(
    crypto.createHash('sha256').update(codeVerifier, 'ascii').digest()
  );

  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    codeVerifier,
    expiresAt: now + STATE_TTL_MS,
  });

  return { state, nonce, codeChallenge };
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined
): { codeVerifier: string } | null {
  if (!incomingState || !cookieNonce) return null;
  const entry = pendingStates.get(incomingState);
  if (!entry) return null;
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return null;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  if (
    expectedBuf.length !== actualBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, actualBuf)
  ) {
    return null;
  }

  return { codeVerifier: entry.codeVerifier };
}

export function saveSpotifySession(
  sessionId: string,
  entry: Omit<SpotifySessionEntry, 'expiresAt'>
): void {
  const now = Date.now();
  for (const [key, item] of sessions.entries()) {
    if (item.expiresAt <= now) sessions.delete(key);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (!oldestKey) break;
    sessions.delete(oldestKey);
  }
  sessions.set(sessionId, {
    ...entry,
    expiresAt: now + SESSION_TTL_MS,
  });
}

export function getSpotifySession(
  sessionId: string | undefined
): SpotifySessionEntry | null {
  if (!sessionId) return null;
  const entry = sessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return entry;
}

export function deleteSpotifySession(sessionId: string | undefined): void {
  if (sessionId) sessions.delete(sessionId);
}

export async function exchangeSpotifyCode(
  code: string,
  codeVerifier: string
): Promise<{
  accessToken: string;
  refreshToken: string | null;
  tokenExpiresAt: number;
  scope: string;
}> {
  const tokenResp = await fetch(SPOTIFY_TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: getBasicAuthHeader(),
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: getRedirectUri('/auth/callback'),
      code_verifier: codeVerifier,
    }),
  });

  const data = (await tokenResp.json().catch(() => ({}))) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
    scope?: string;
    error_description?: string;
    error?: string;
  };

  if (!tokenResp.ok || !data.access_token) {
    throw new Error(
      data.error_description || data.error || 'Spotify token exchange failed.'
    );
  }

  const expiresInSec =
    typeof data.expires_in === 'number' && Number.isFinite(data.expires_in)
      ? data.expires_in
      : 3600;

  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || null,
    tokenExpiresAt: Date.now() + expiresInSec * 1000,
    scope: data.scope || SPOTIFY_SCOPES,
  };
}

export async function getValidSpotifyAccessToken(
  sessionId: string | undefined
): Promise<{ accessToken: string; session: SpotifySessionEntry } | null> {
  const session = getSpotifySession(sessionId);
  if (!session) return null;

  // Refresh proactively if within 60s of expiring
  if (Date.now() < session.tokenExpiresAt - 60_000) {
    return { accessToken: session.accessToken, session };
  }

  if (!session.refreshToken || !isSpotifyConfigured()) {
    deleteSpotifySession(sessionId);
    return null;
  }

  try {
    const refreshResp = await fetch(SPOTIFY_TOKEN_URL, {
      method: 'POST',
      headers: {
        Authorization: getBasicAuthHeader(),
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: session.refreshToken,
      }),
    });

    const data = (await refreshResp.json().catch(() => ({}))) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
    };

    if (!refreshResp.ok || !data.access_token) {
      deleteSpotifySession(sessionId);
      return null;
    }

    const expiresInSec =
      typeof data.expires_in === 'number' && Number.isFinite(data.expires_in)
        ? data.expires_in
        : 3600;

    session.accessToken = data.access_token;
    if (data.refresh_token) session.refreshToken = data.refresh_token;
    session.tokenExpiresAt = Date.now() + expiresInSec * 1000;
    return { accessToken: session.accessToken, session };
  } catch {
    return null;
  }
}

export async function fetchSpotifyProfile(
  accessToken: string
): Promise<SpotifyUserProfile> {
  const resp = await fetch(`${SPOTIFY_API_BASE}/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!resp.ok) {
    throw new Error('Could not load Spotify account profile.');
  }
  const data = (await resp.json()) as {
    id?: string;
    display_name?: string;
    product?: string;
    images?: Array<{ url?: string }>;
  };
  const imageUrl =
    Array.isArray(data.images) &&
    data.images[0]?.url &&
    /^https:\/\//i.test(data.images[0].url)
      ? data.images[0].url
      : null;

  return {
    id: typeof data.id === 'string' ? data.id : 'spotify-user',
    displayName:
      typeof data.display_name === 'string' && data.display_name.trim()
        ? data.display_name.trim()
        : 'Spotify Listener',
    product: typeof data.product === 'string' ? data.product : 'unknown',
    imageUrl,
  };
}

export function isValidSpotifyUri(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  return /^spotify:(playlist|album|track|artist|show|episode):[A-Za-z0-9]{15,32}$/.test(
    value.trim()
  );
}

export function renderOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string
): string {
  const payload = success
    ? { type: 'OAUTH_AUTH_SUCCESS' }
    : { type: 'OAUTH_AUTH_ERROR', error: errorMessage || 'Authentication failed' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Spotify connected! This window will close automatically.'
    : 'Could not connect Spotify. You can close this window and try again.';

  return `<!doctype html>
<html>
  <head><meta charset="utf-8" /><title>Stay Fit · Spotify</title></head>
  <body style="font-family:system-ui,sans-serif;background:#172e23;color:#eaf1e9;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}
