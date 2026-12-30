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

function safeGetJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeSetJSON(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or privacy-mode errors.
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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

  const forecastRes = await fetch(
    'https://api.open-meteo.com/v1/forecast?latitude=' +
      place.latitude +
      '&longitude=' +
      place.longitude +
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

  return {
    city: place.name + (place.country ? ', ' + place.country : ''),
    temperature: current.temperature_2m,
    apparentTemperature: current.apparent_temperature,
    humidity: current.relative_humidity_2m,
    label: WEATHER_LABELS[current.weather_code] || 'Current conditions',
  };
}

function buildCoachingNote(payload: unknown): string {
  const body = isObject(payload) ? payload : {};
  const profile = isObject(body.profile) ? body.profile : {};
  const logs = Array.isArray(body.logs) ? body.logs : [];
  const weather = isObject(body.weather) ? body.weather : null;

  const name =
    typeof profile.name === 'string' && profile.name.trim()
      ? profile.name.trim()
      : 'there';
  const goal =
    typeof profile.goal === 'string' && profile.goal.trim()
      ? profile.goal.toLowerCase()
      : 'build steady fitness';
  const minutes =
    typeof profile.minutes === 'string' && profile.minutes.trim()
      ? profile.minutes
      : '30';
  const focus =
    typeof profile.focus === 'string' && profile.focus.trim()
      ? profile.focus.toLowerCase()
      : 'balanced full body';
  const workoutCount = logs.filter(
    item => isObject(item) && item.kind === 'workout'
  ).length;

  const temp =
    weather && typeof weather.temperature === 'number'
      ? Math.round(weather.temperature)
      : null;
  const humidity =
    weather && typeof weather.humidity === 'number' ? weather.humidity : null;

  let weatherLine =
    'Take brief rests between sets, train in a comfortable room, and drink to thirst.';
  if (temp !== null && temp >= 28) {
    weatherLine = `It is warm (${temp}°C${humidity !== null ? `, ${humidity}% humidity` : ''}), so keep your pace moderate, train indoors or during a cooler hour, rest more often, and drink to thirst.`;
  } else if (temp !== null) {
    weatherLine = `Conditions look around ${temp}°C${humidity !== null ? ` with ${humidity}% humidity` : ''}. Warm up gently, adjust effort to how you feel, and drink to thirst.`;
  }

  const momentum =
    workoutCount > 0
      ? `You have ${workoutCount} recent ${workoutCount === 1 ? 'session' : 'sessions'} logged — keep that steady rhythm.`
      : 'Start with a smooth warm-up and focus on clean control rather than speed.';

  return `Hi ${name}, aim for a calm ${minutes}-minute ${focus} session today to support your goal to ${goal}. ${momentum} ${weatherLine} Stop right away and seek appropriate medical advice if you notice pain, dizziness, or unusual fatigue.`;
}

export const auth = {
  async getUser(): Promise<AppUser | null> {
    return safeGetJSON<AppUser | null>(SESSION_KEY, null);
  },

  async signInWithRedirect(): Promise<void> {
    const savedProfile = safeGetJSON<Record<string, unknown> | null>(
      PROFILE_KEY,
      null
    );
    const existingName =
      savedProfile && typeof savedProfile.name === 'string'
        ? savedProfile.name
        : '';
    safeSetJSON(SESSION_KEY, {
      userId: 'local-user',
      name: existingName,
    });
    window.location.reload();
  },

  async signOut(): Promise<void> {
    try {
      window.localStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignore storage errors.
    }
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
        userId: 'local-user',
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
      const advice = buildCoachingNote(body);
      return { data: { advice } as T };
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
