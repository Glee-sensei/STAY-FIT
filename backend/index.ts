import { router, json, error, requireAuth, db, ai } from '@appdeploy/sdk';
type RecordValue = Record<string, unknown>;
function tableFor(id: string) {
  return 'progress_' + id.replace(/[^A-Za-z0-9_.-]/g, '_');
}
function object(v: unknown): v is RecordValue {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}
export const handler = router({
  'GET /api/profile': [
    requireAuth(),
    async c => {
      const p = await db.get<RecordValue>('profiles', [c.user!.userId]);
      return json({ profile: p[0] || null });
    },
  ],
  'PUT /api/profile': [
    requireAuth(),
    async c => {
      if (!object(c.body)) return error('Invalid profile', 400);
      const keys = [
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
      ];
      const p: RecordValue = {};
      for (const k of keys) {
        const v = c.body[k];
        if (typeof v === 'string' || typeof v === 'boolean') p[k] = v;
      }
      if (typeof p.name !== 'string' || !p.name.trim())
        return error('Name is required', 400);
      const old = await db.get<RecordValue>('profiles', [c.user!.userId], {
        consistent: true,
      });
      if (old[0]) {
        const r = await db.tx.update(
          'profiles',
          [{ id: c.user!.userId, record: p }],
          { patch: true }
        );
        if (!r[0]) return error('Profile update failed', 409);
      } else {
        const r = await db.tx.add('profiles', [{ id: c.user!.userId, ...p }]);
        if (!r[0]) return error('Profile create failed', 409);
      }
      return json({ saved: true, profile: p });
    },
  ],
  'GET /api/logs': [
    requireAuth(),
    async c => {
      const r = await db.list<RecordValue>(tableFor(c.user!.userId), {
        limit: 100,
        appdeploy_system_id: true,
      });
      return json({
        logs: r.items.map(x => ({ ...x, id: x.id || x.__appdeploy_ddb_id })),
      });
    },
  ],
  'POST /api/logs': [
    requireAuth(),
    async c => {
      if (!object(c.body)) return error('Invalid progress entry', 400);
      const b = c.body;
      if (
        typeof b.id !== 'string' ||
        !/^[a-zA-Z0-9-]{8,80}$/.test(b.id) ||
        typeof b.kind !== 'string' ||
        !['workout', 'measurement', 'weight', 'strength'].includes(b.kind) ||
        typeof b.label !== 'string' ||
        b.label.length > 80 ||
        typeof b.value !== 'string' ||
        b.value.length > 80 ||
        typeof b.date !== 'string'
      )
        return error('Please provide a valid progress entry', 400);
      const r = await db.tx.add(tableFor(c.user!.userId), [
        {
          id: b.id,
          kind: b.kind,
          label: b.label,
          value: b.value,
          date: b.date,
        },
      ]);
      if (!r[0]) return error('Entry already exists', 409);
      return json({ saved: true });
    },
  ],
  'POST /api/coach': [
    requireAuth(),
    async c => {
      if (!object(c.body)) return error('Coaching context required', 400);
      const profile = object(c.body.profile) ? c.body.profile : {};
      const logs = Array.isArray(c.body.logs) ? c.body.logs.slice(0, 10) : [];
      const weather = object(c.body.weather) ? c.body.weather : {};
      const r = await ai.generate({
        system:
          'You are Stay Fit, a careful home fitness and general wellness coach. Be supportive and safety-aware. Never diagnose or claim to be a clinician.',
        prompt:
          'Write a practical daily coaching note under 120 words based on this profile, recent progress and local weather: ' +
          JSON.stringify({ profile, logs, weather }) +
          '. Do not prescribe fluid volumes or infer illness. Mention heat precautions and drinking to thirst. If symptoms suggest pain, dizziness or unusual fatigue, prioritize stopping exercise and appropriate medical advice.',
        maxTokens: 220,
        thinkingMode: 'FAST',
      });
      return json({ advice: r.text });
    },
  ],
  'GET /api/weather': [
    requireAuth(),
    async c => {
      const city = (c.query.city || '').trim().slice(0, 100);
      if (!city) return error('City is required', 400);
      try {
        const g = await fetch(
          'https://geocoding-api.open-meteo.com/v1/search?name=' +
            encodeURIComponent(city) +
            '&count=1&language=en&format=json',
          { signal: AbortSignal.timeout(7000) }
        );
        if (!g.ok) return error('Weather lookup unavailable', 502);
        const geo = (await g.json()) as {
          results?: Array<{
            name: string;
            latitude: number;
            longitude: number;
            country?: string;
          }>;
        };
        const place = geo.results?.[0];
        if (!place) return error('City not found', 404);
        const f = await fetch(
          'https://api.open-meteo.com/v1/forecast?latitude=' +
            place.latitude +
            '&longitude=' +
            place.longitude +
            '&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code&timezone=auto',
          { signal: AbortSignal.timeout(7000) }
        );
        if (!f.ok) return error('Forecast unavailable', 502);
        const data = (await f.json()) as {
          current?: {
            temperature_2m: number;
            relative_humidity_2m: number;
            apparent_temperature: number;
            weather_code: number;
          };
        };
        const v = data.current;
        if (!v) return error('Weather unavailable', 502);
        const labels: Record<number, string> = {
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
        return json({
          city: place.name + (place.country ? ', ' + place.country : ''),
          temperature: v.temperature_2m,
          apparentTemperature: v.apparent_temperature,
          humidity: v.relative_humidity_2m,
          label: labels[v.weather_code] || 'Current conditions',
        });
      } catch {
        return error('Weather service timed out', 504);
      }
    },
  ],
});
