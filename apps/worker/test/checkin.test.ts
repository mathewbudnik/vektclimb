// POST/GET /api/checkin: one visit row per player, gym and local day, written only at the gym while it is open.
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG } from '@vekt/engine';
import { CheckInResponseSchema, type CheckInResponse } from '@vekt/shared';
import { app, type Env } from '../src/index';
import { localDay, visitStatement, type OpenHours } from '../src/visits';
import { d1, migratedDb } from './d1';

const KEY = 'a'.repeat(32);
const ORIGIN = 'http://localhost';
const HOUR = 3_600_000;
const GYM = { lat: 29.7712244, lng: -95.3774621 };
const AT_GYM = { ...GYM, accuracy: 20 };
const FAR = { lat: 29.8, lng: -95.5, accuracy: 20 }; // ~12 km away
const HOURS: OpenHours = {
  mon: ['06:00', '23:00'],
  tue: ['06:00', '23:00'],
  wed: ['06:00', '23:00'],
  thu: ['06:00', '23:00'],
  fri: ['06:00', '23:00'],
  sat: ['08:00', '22:00'],
  sun: ['08:00', '20:00'],
};
// Wednesday 18 Nov 2026, 12:00 in Houston (CST, UTC-6): the gym is open.
const NOW = Date.UTC(2026, 10, 18, 18, 0, 0);
const CLOSED = Date.UTC(2026, 10, 18, 9, 0, 0); // Wednesday 03:00 in Houston

let db: DatabaseSync;
let env: Env;
let ipSeq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  db = migratedDb();
  db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values
    ('sst', 'sst', 'SST', 'America/Chicago', ${GYM.lat}, ${GYM.lng}, '${JSON.stringify(HOURS)}', '${JSON.stringify(DEFAULT_CONFIG)}')`);
  env = {
    DB: d1(db),
    ENVIRONMENT: 'preview',
    KAYA_IMPORT_ENABLED: 'false',
    BETTER_AUTH_SECRET: 's'.repeat(64),
    PREVIEW_LOGIN_KEY: KEY,
  } as unknown as Env;
});

afterEach(() => vi.useRealTimers());

const request = (method: 'GET' | 'POST', path: string, body?: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        origin: ORIGIN,
        'cf-connecting-ip': `10.0.0.${++ipSeq}`,
        ...(cookie ? { cookie } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    env,
  );
const post = (path: string, body: unknown, cookie?: string) => request('POST', path, body, cookie);

/** A signed-in player who has passed the 18+ gate; returns the cookie header and user id. */
async function player(name = 'Test Climber') {
  const res = await post('/api/auth/preview', { key: KEY, name });
  expect(res.status).toBe(200);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  expect((await post('/api/me/profile', { displayName: name, birthYear: 1990 }, cookie)).status).toBe(200);
  const { id } = db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

const checkIn = async (cookie: string, geo: unknown): Promise<CheckInResponse> => {
  const res = await post('/api/checkin', { gym: 'sst', geo }, cookie);
  expect(res.status).toBe(200);
  expect(res.headers.get('cache-control')).toBe('no-store');
  return CheckInResponseSchema.parse(await res.json());
};

const visits = () => db.prepare('select * from visits').all() as Record<string, unknown>[];

describe('POST /api/checkin', () => {
  it('at the gym while open: checked_in, and one visits row with no coordinates', async () => {
    const { cookie, id } = await player();
    expect(await checkIn(cookie, AT_GYM)).toEqual({ state: 'checked_in', day: '2026-11-18' });
    const rows = visits();
    expect(rows).toEqual([{ user_id: id, gym_id: 'sst', local_day: '2026-11-18', first_seen: NOW, last_seen: NOW }]);
    expect(Object.keys(rows[0]!)).toEqual(['user_id', 'gym_id', 'local_day', 'first_seen', 'last_seen']);
  });

  it('last_seen never moves backwards when an older sighting arrives late', async () => {
    const { cookie, id } = await player();
    await checkIn(cookie, AT_GYM);
    vi.setSystemTime(NOW + HOUR);
    await checkIn(cookie, AT_GYM);
    await visitStatement(d1(db), id, 'sst', '2026-11-18', NOW + 10 * 60_000).run();
    expect(visits()).toMatchObject([{ first_seen: NOW, last_seen: NOW + HOUR }]);
  });

  it('a second check-in the same day moves last_seen only', async () => {
    const { cookie } = await player();
    await checkIn(cookie, AT_GYM);
    vi.setSystemTime(NOW + HOUR);
    await checkIn(cookie, AT_GYM);
    expect(visits()).toMatchObject([{ first_seen: NOW, last_seen: NOW + HOUR }]);
  });

  it('far from the gym: not_at_gym, nothing written', async () => {
    const { cookie } = await player();
    expect(await checkIn(cookie, FAR)).toEqual({ state: 'not_at_gym', day: '2026-11-18' });
    expect(visits()).toEqual([]);
  });

  it('at the gym while closed: closed, nothing written', async () => {
    const { cookie } = await player();
    vi.setSystemTime(CLOSED);
    expect(await checkIn(cookie, AT_GYM)).toEqual({ state: 'closed', day: '2026-11-18' });
    expect(visits()).toEqual([]);
  });

  it('answers closed before it looks at the position', async () => {
    const { cookie } = await player();
    vi.setSystemTime(CLOSED);
    expect((await checkIn(cookie, FAR)).state).toBe('closed');
  });

  it('after a check-in, a POST from far away answers checked_in and writes nothing', async () => {
    const { cookie } = await player();
    await checkIn(cookie, AT_GYM);
    vi.setSystemTime(NOW + HOUR);
    expect(await checkIn(cookie, FAR)).toEqual({ state: 'checked_in', day: '2026-11-18' });
    expect(visits()).toMatchObject([{ first_seen: NOW, last_seen: NOW }]);
  });

  it('after a check-in, a POST while the gym is closed answers checked_in and writes nothing', async () => {
    const { cookie } = await player();
    await checkIn(cookie, AT_GYM);
    // 23:30 the same Wednesday in Houston: closed since 23:00, still the same local day.
    vi.setSystemTime(Date.UTC(2026, 10, 19, 5, 30, 0));
    expect(await checkIn(cookie, AT_GYM)).toEqual({ state: 'checked_in', day: '2026-11-18' });
    expect(await checkIn(cookie, FAR)).toEqual({ state: 'checked_in', day: '2026-11-18' });
    expect(visits()).toMatchObject([{ first_seen: NOW, last_seen: NOW }]);
  });

  it("yesterday's visit does not answer for today", async () => {
    const { cookie } = await player();
    await checkIn(cookie, AT_GYM);
    vi.setSystemTime(NOW + 24 * HOUR);
    expect(await checkIn(cookie, FAR)).toEqual({ state: 'not_at_gym', day: '2026-11-19' });
    vi.setSystemTime(Date.UTC(2026, 10, 19, 9, 0, 0)); // Thursday 03:00: closed
    expect(await checkIn(cookie, AT_GYM)).toEqual({ state: 'closed', day: '2026-11-19' });
  });

  it('is 401 without a session, 404 for an unknown gym, 400 on a bad body', async () => {
    expect((await post('/api/checkin', { gym: 'sst', geo: AT_GYM })).status).toBe(401);
    expect((await request('GET', '/api/checkin?gym=sst')).status).toBe(401);
    const { cookie } = await player();
    expect((await post('/api/checkin', { gym: 'nowhere', geo: AT_GYM }, cookie)).status).toBe(404);
    expect((await request('GET', '/api/checkin?gym=nowhere', undefined, cookie)).status).toBe(404);
    expect((await post('/api/checkin', { gym: 'sst' }, cookie)).status).toBe(400);
    expect((await post('/api/checkin', { gym: 'SST!', geo: AT_GYM }, cookie)).status).toBe(400);
    expect((await request('GET', '/api/checkin', undefined, cookie)).status).toBe(400);
  });
});

describe('GET /api/checkin', () => {
  it("reports today's state without a position", async () => {
    const { cookie } = await player();
    const get = async () => {
      const res = await request('GET', '/api/checkin?gym=sst', undefined, cookie);
      expect(res.status).toBe(200);
      expect(res.headers.get('cache-control')).toBe('no-store');
      return CheckInResponseSchema.parse(await res.json());
    };
    expect(await get()).toEqual({ state: 'not_at_gym', day: '2026-11-18' });
    await checkIn(cookie, AT_GYM);
    expect(await get()).toEqual({ state: 'checked_in', day: '2026-11-18' });
  });
});

describe('localDay', () => {
  it("follows the gym's timezone across UTC midnight", () => {
    expect(localDay(Date.UTC(2026, 10, 19, 5, 30), 'America/Chicago')).toBe('2026-11-18');
    expect(localDay(Date.UTC(2026, 10, 19, 6, 30), 'America/Chicago')).toBe('2026-11-19');
  });
});
