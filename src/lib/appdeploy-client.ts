import { safeRandomId } from './safe-id';

export interface AppUser {
  userId: string;
  name?: string;
}

export interface ApiResponse<T = any> {
  data: T;
}

export interface ApiRequestOptions {
  params?: Record<string, string | number | boolean | undefined>;
}

const SESSION_KEY = 'stayfit_session_user';
const PROFILE_KEY = 'stayfit_profile';
const LOGS_KEY = 'stayfit_logs';

const PROFILE_FIELDS = [
  'name',
  'city',
  'goal',
  'level',
  'days',
  'minutes',
  'focus',
  'weight',
  'height',
  'age',
  'waist',
  'chest',
  'leftArm',
  'rightArm',
  'leftThigh',
  'rightThigh',
  'units',
  'photoOptIn',
  'hydrationReminders',
] as const;

const WEATHER_LABELS: Record<number, string> = {
  0: 'Clear',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Foggy',
  51: 'Light drizzle',
  53: 'Drizzle',
  55: 'Dense drizzle',
  61: 'Light rain',
  63: 'Rain',
  65: 'Heavy rain',
  80: 'Rain showers',
  81: 'Rain showers',
  82: 'Heavy showers',
  95: 'Thunderstorm',
};

const memoryStore = new Map<string, string>();

function storageGet(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const value = window.localStorage.getItem(key);
      if (value !== null) return value;
    }
  } catch {
    // Safari Private Browsing or blocked storage — fall back to memoryStore.
  }
  return memoryStore.has(key) ? (memoryStore.get(key) ?? null) : null;
}

function storageSet(key: string, value: string): void {
  memoryStore.set(key, value);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Keep session usable in memory even when Safari blocks localStorage.
  }
}

function storageRemove(key: string): void {
  memoryStore.delete(key);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage removal errors.
  }
}

function safeGetJSON<T>(key: string, fallback: T): T {
  try {
    const raw = storageGet(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeSetJSON(key: string, value: unknown): void {
  try {
    storageSet(key, JSON.stringify(value));
  } catch {
    // Ignore serialization errors.
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function fetchForecastByCoords(
  latitude: number,
  longitude: number
) {
  const forecastRes = await fetch(
    'https://api.open-meteo.com/v1/forecast?latitude=' +
      encodeURIComponent(String(latitude)) +
      '&longitude=' +
      encodeURIComponent(String(longitude)) +
      '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code&timezone=auto'
  );
  if (!forecastRes.ok) throw new Error('Forecast unavailable');

  const data = (await forecastRes.json()) as {
    current?: {
      temperature_2m: number;
      relative_humidity_2m: number;
      apparent_temperature: number;
      weather_code: number;
    };
  };
  const current = data.current;
  if (!current) throw new Error('Weather unavailable');
  return current;
}

async function reverseGeocodeLabel(
  latitude: number,
  longitude: number
): Promise<string> {
  try {
    const res = await fetch(
      'https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' +
        encodeURIComponent(String(latitude)) +
        '&longitude=' +
        encodeURIComponent(String(longitude)) +
        '&localityLanguage=en'
    );
    if (!res.ok) return 'Current location';
    const geo = (await res.json()) as {
      city?: string;
      locality?: string;
      principalSubdivision?: string;
      countryName?: string;
    };
    const place = geo.city || geo.locality || geo.principalSubdivision || '';
    const country = geo.countryName || '';
    if (place && country) return `${place}, ${country}`;
    if (place) return place;
    if (country) return country;
  } catch {
    // Graceful fallback if reverse geocoding is blocked or offline.
  }
  return 'Current location';
}

export async function fetchWeatherByCoords(
  latitude: number,
  longitude: number
) {
  const [current, city] = await Promise.all([
    fetchForecastByCoords(latitude, longitude),
    reverseGeocodeLabel(latitude, longitude),
  ]);
  return {
    city,
    temperature: current.temperature_2m,
    apparentTemperature: current.apparent_temperature,
    humidity: current.relative_humidity_2m,
    label: WEATHER_LABELS[current.weather_code] || 'Current conditions',
    source: 'gps' as const,
    updatedAt: new Date().toISOString(),
  };
}

async function fetchWeather(cityInput: string) {
  const city = cityInput.trim().slice(0, 100);
  if (!city) throw new Error('City is required');

  const geoRes = await fetch(
    'https://geocoding-api.open-meteo.com/v1/search?name=' +
      encodeURIComponent(city) +
      '&count=1&language=en&format=json'
  );
  if (!geoRes.ok) throw new Error('Weather lookup unavailable');

  const geo = (await geoRes.json()) as {
    results?: Array<{
      name: string;
      latitude: number;
      longitude: number;
      country?: string;
    }>;
  };
  const place = geo.results?.[0];
  if (!place) throw new Error('City not found');

  const current = await fetchForecastByCoords(place.latitude, place.longitude);

  return {
    city: place.name + (place.country ? ', ' + place.country : ''),
    temperature: current.temperature_2m,
    apparentTemperature: current.apparent_temperature,
    humidity: current.relative_humidity_2m,
    label: WEATHER_LABELS[current.weather_code] || 'Current conditions',
    source: 'city' as const,
    updatedAt: new Date().toISOString(),
  };
}

const DEVICE_UID_KEY = 'stayfit_device_uid';

function getOrCreateDeviceUserId(): string {
  try {
    const existing = storageGet(DEVICE_UID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const generated = safeRandomId('u_').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
    storageSet(DEVICE_UID_KEY, generated);
    return generated;
  } catch {
    return 'local-user';
  }
}

export const auth = {
  async getUser(): Promise<AppUser | null> {
    const candidate = safeGetJSON<unknown>(SESSION_KEY, null);
    if (
      isObject(candidate) &&
      typeof candidate.userId === 'string' &&
      candidate.userId.trim().length > 0
    ) {
      return {
        userId: candidate.userId,
        name: typeof candidate.name === 'string' ? candidate.name : undefined,
      };
    }
    return null;
  },

  async signIn(): Promise<AppUser> {
    const savedProfile = safeGetJSON<Record<string, unknown> | null>(
      PROFILE_KEY,
      null
    );
    const existingName =
      savedProfile && typeof savedProfile.name === 'string'
        ? savedProfile.name
        : '';
    const sessionUser: AppUser = {
      userId: getOrCreateDeviceUserId(),
      name: existingName,
    };
    safeSetJSON(SESSION_KEY, sessionUser);
    return sessionUser;
  },

  async signInWithRedirect(): Promise<void> {
    await auth.signIn();
  },

  async signOut(): Promise<void> {
    storageRemove(SESSION_KEY);
  },
};

export const api = {
  async get<T = any>(
    path: string,
    options?: ApiRequestOptions
  ): Promise<ApiResponse<T>> {
    if (path === '/api/profile') {
      const profile = safeGetJSON<Record<string, unknown> | null>(
        PROFILE_KEY,
        null
      );
      return { data: { profile } as T };
    }
    if (path === '/api/logs') {
      const logs = safeGetJSON<Array<Record<string, unknown>>>(LOGS_KEY, []);
      return { data: { logs } as T };
    }
    if (path === '/api/weather') {
      const city = String(options?.params?.city || '');
      const weather = await fetchWeather(city);
      return { data: weather as T };
    }
    throw new Error(`Unsupported GET route: ${path}`);
  },

  async put<T = any>(path: string, body: unknown): Promise<ApiResponse<T>> {
    if (path === '/api/profile') {
      if (!isObject(body)) throw new Error('Invalid profile');
      const cleaned: Record<string, string | boolean> = {};
      for (const key of PROFILE_FIELDS) {
        const value = body[key];
        if (typeof value === 'string' || typeof value === 'boolean') {
          cleaned[key] = value;
        }
      }
      if (typeof cleaned.name !== 'string' || !cleaned.name.trim()) {
        throw new Error('Name is required');
      }
      const existing = safeGetJSON<Record<string, unknown>>(PROFILE_KEY, {});
      const merged = { ...existing, ...cleaned };
      safeSetJSON(PROFILE_KEY, merged);
      safeSetJSON(SESSION_KEY, {
        userId:
          safeGetJSON<AppUser | null>(SESSION_KEY, null)?.userId ||
          getOrCreateDeviceUserId(),
        name: cleaned.name,
      });
      return { data: { saved: true, profile: merged } as T };
    }
    throw new Error(`Unsupported PUT route: ${path}`);
  },

  async post<T = any>(path: string, body: unknown): Promise<ApiResponse<T>> {
    if (path === '/api/logs') {
      if (!isObject(body)) throw new Error('Invalid progress entry');
      const { id, kind, label, value, date } = body;
      if (
        typeof id !== 'string' ||
        !/^[a-zA-Z0-9-]{8,80}$/.test(id) ||
        typeof kind !== 'string' ||
        !['workout', 'measurement', 'weight', 'strength'].includes(kind) ||
        typeof label !== 'string' ||
        label.length > 80 ||
        typeof value !== 'string' ||
        value.length > 80 ||
        typeof date !== 'string'
      ) {
        throw new Error('Please provide a valid progress entry');
      }
      const logs = safeGetJSON<Array<Record<string, unknown>>>(LOGS_KEY, []);
      if (logs.some(entry => entry.id === id)) {
        throw new Error('Entry already exists');
      }
      const next = [{ id, kind, label, value, date }, ...logs].slice(0, 100);
      safeSetJSON(LOGS_KEY, next);
      return { data: { saved: true } as T };
    }
    if (path === '/api/coach') {
      const response = await fetch('/api/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Unable to reach your coach right now.');
      }
      return { data: data as T };
    }
    throw new Error(`Unsupported POST route: ${path}`);
  },
};

export const notifications = {
  onMessage(
    _handler: (payload: { notification?: { title?: string } }) => void
  ): () => void {
    return () => {};
  },

  async subscribe(): Promise<void> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      throw new Error('Notifications are not supported in this browser');
    }
    const permission = await window.Notification.requestPermission();
    if (permission !== 'granted') {
      throw new Error('Notification permission was not granted');
    }
  },
};
