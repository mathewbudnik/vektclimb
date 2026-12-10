// K5: a send can carry the gym-local day it happened (`day`).
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG } from '@vekt/engine';
import { LogResponseSchema, type LogResponse, type LogSend } from '@vekt/shared';
import { app, type Env } from '../src/index';
import { type OpenHours, gymNoonMs, localDay } from '../src/visits';
import { d1, migratedDb } from './d1';

const { sendPush } = vi.hoisted(() => ({ sendPush: vi.fn() }));
vi.mock('../src/push/webpush', () => ({ sendPush }));

const KEY = 'a'.repeat(32);
const ORIGIN = 'http://localhost';
const HOUR = 3_600_000;
const DAY_MS = 24 * HOUR;
const TZ = 'America/Chicago';
const GYM = { lat: 29.7712244, lng: -95.3774621 };
const AT_GYM = { ...GYM, accuracy: 20 };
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
const TODAY = '2026-11-18';
const daysAgo = (n: number) => localDay(NOW - n * DAY_MS, TZ);

let db: DatabaseSync;
let env: Env;
let ipSeq = 0;

function seed() {
  db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values
    ('sst', 'sst', 'SST', '${TZ}', ${GYM.lat}, ${GYM.lng}, '${JSON.stringify(HOURS)}', '${JSON.stringify(DEFAULT_CONFIG)}')`);
  db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values
    ('w1', 'sst', 'Arch', '[]', '{}', 0), ('w2', 'sst', 'Cave', '[]', '{}', 1)`);
  db.exec(`insert into sets (id, wall_id, status, started_at, ended_at) values
    ('s1', 'w1', 'turf', ${NOW - 10 * DAY_MS}, null),
    ('s2', 'w2', 'turf', ${NOW - 10 * DAY_MS}, ${NOW + 2 * HOUR})`);
  db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color) values
    ('v1', 's1', 0, 0, 0, 'V1', 1, '#000'), ('v2', 's1', 1, 0, 0, 'V2', 2, '#000'),
    ('e1', 's2', 0, 0, 0, 'V1', 1, '#000')`);
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  db = migratedDb();
  seed();
  const room = { applyAscents: async () => [], getState: async () => ({ layers: [], asOf: NOW, version: 1 }) };
  env = {
    DB: d1(db),
    ENVIRONMENT: 'preview',
    KAYA_IMPORT_ENABLED: 'false',
    BETTER_AUTH_SECRET: 's'.repeat(64),
    PREVIEW_LOGIN_KEY: KEY,
    GYM_ROOM: { idFromName: (n: string) => n, get: () => room },
  } as unknown as Env;
});

afterEach(() => vi.useRealTimers());

const post = (path: string, body: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ORIGIN,
        'cf-connecting-ip': `10.0.0.${++ipSeq}`,
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    },
    env,
  );

/** A signed-in player who has passed the 18+ gate; returns the cookie header and user id. */
async function player(name = 'Test Climber') {
  const res = await post('/api/auth/preview', { key: KEY, name });
  expect(res.status).toBe(200);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  expect((await post('/api/me/profile', { displayName: name, birthYear: 1990 }, cookie)).status).toBe(200);
  const { id } = db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

const send = (climbId: string, over: Partial<LogSend> = {}): LogSend => ({
  clientId: crypto.randomUUID(),
  climbId,
  isFlash: false,
  isRepeat: false,
  tappedAt: NOW - 60_000,
  geo: AT_GYM,
  ...over,
});

async function log(cookie: string, sends: LogSend[]): Promise<LogResponse> {
  const res = await post('/api/log', { gym: 'sst', sends }, cookie);
  expect(res.status).toBe(200);
  return LogResponseSchema.parse(await res.json());
}

const count = (sql: string, ...args: (string | number)[]) =>
  (db.prepare(`select count(*) as n from ${sql}`).get(...args) as { n: number }).n;

const ascent = (clientId: string) =>
  db.prepare('select * from ascents where client_id = ?').get(clientId) as Record<string, unknown>;


const ascentCount = () => (db.prepare('select count(*) as n from ascents').get() as { n: number }).n;
const xpCount = () => (db.prepare('select count(*) as n from xp_ledger').get() as { n: number }).n;
const visitCount = () => (db.prepare('select count(*) as n from visits').get() as { n: number }).n;
const rawLog = (cookie: string, sends: unknown[]) => post('/api/log', { gym: 'sst', sends }, cookie);

describe('gymNoonMs', () => {
  it('is 12:00 on that local day, and round-trips through localDay', () => {
    expect(gymNoonMs('2026-11-15', TZ)).toBe(Date.UTC(2026, 10, 15, 18, 0, 0)); // CST, UTC-6
    expect(gymNoonMs('2026-07-15', TZ)).toBe(Date.UTC(2026, 6, 15, 17, 0, 0)); // CDT, UTC-5
    expect(localDay(gymNoonMs('2026-11-15', TZ), TZ)).toBe('2026-11-15');
  });
  it('is right on the spring-forward and fall-back days', () => {
    // US 2026: clocks go forward Sun 8 Mar (02:00 CST -> 03:00 CDT) and back Sun 1 Nov.
    expect(gymNoonMs('2026-03-08', TZ)).toBe(Date.UTC(2026, 2, 8, 17, 0, 0)); // noon is already CDT
    expect(gymNoonMs('2026-03-07', TZ)).toBe(Date.UTC(2026, 2, 7, 18, 0, 0)); // still CST
    expect(gymNoonMs('2026-11-01', TZ)).toBe(Date.UTC(2026, 10, 1, 18, 0, 0)); // noon is CST again
    expect(gymNoonMs('2026-10-31', TZ)).toBe(Date.UTC(2026, 9, 31, 17, 0, 0));
  });
  it('works for non-US zones, with half-hour offsets and the date line', () => {
    expect(gymNoonMs('2026-11-15', 'Asia/Kolkata')).toBe(Date.UTC(2026, 10, 15, 6, 30, 0));
    expect(gymNoonMs('2026-11-15', 'Pacific/Auckland')).toBe(Date.UTC(2026, 10, 14, 23, 0, 0)); // NZDT, UTC+13
    expect(gymNoonMs('2026-04-05', 'Australia/Sydney')).toBe(Date.UTC(2026, 3, 5, 2, 0, 0)); // fall-back day: noon is AEST, UTC+10
    for (const tz of ['Asia/Kolkata', 'Pacific/Auckland', 'Europe/London', 'America/Sao_Paulo']) {
      for (const d of ['2026-03-29', '2026-10-25', '2026-09-27', '2026-11-15']) {
        expect(localDay(gymNoonMs(d, tz), tz)).toBe(d);
      }
    }
  });
});

describe('POST /api/log: day', () => {
  it('saves a send for 3 days ago at the gym noon of that day, never counting, no visit, geo ignored', async () => {
    const { cookie } = await player();
    const day = daysAgo(3);
    const s = send('v1', { day, tappedAt: NOW - 60_000, geo: AT_GYM });
    const body = await log(cookie, [s]);
    expect(body.rejected).toEqual([]);
    expect(body.accepted[0]).toMatchObject({ countsForTerritory: false, reason: 'stale' });
    expect(ascent(s.clientId)).toMatchObject({
      effective_at: gymNoonMs(day, TZ),
      logged_at: NOW,
      counts_for_territory: 0,
      reason: 'stale',
      geo_status: 'none',
      geo_json: null,
    });
    expect(visitCount()).toBe(0);
  });

  it('with the game off saves it as game_off', async () => {
    env = { ...env, GAME_OFF_GYMS: 'sst' } as Env;
    const { cookie } = await player();
    const s = send('v1', { day: daysAgo(3) });
    const body = await log(cookie, [s]);
    expect(body.accepted[0]).toMatchObject({ reason: 'game_off', countsForTerritory: false });
    expect(ascent(s.clientId)).toMatchObject({ reason: 'game_off', counts_for_territory: 0, effective_at: gymNoonMs(daysAgo(3), TZ) });
  });

  it.each([
    ['tomorrow', () => localDay(NOW + DAY_MS, TZ)],
    ['85 days back', () => daysAgo(85)],
    ['before the set started', () => daysAgo(11)],
    ['an impossible date', () => '2026-02-30'],
  ])('rejects a day %s as bad_day and saves nothing', async (_n, dayOf) => {
    const { cookie } = await player();
    const s = send('v1', { day: dayOf() });
    const body = await log(cookie, [s]);
    expect(body.accepted).toEqual([]);
    expect(body.rejected).toEqual([{ clientId: s.clientId, reason: 'bad_day' }]);
    expect(ascentCount()).toBe(0);
  });

  it('refuses a malformed day at the schema (400)', async () => {
    const { cookie } = await player();
    expect((await rawLog(cookie, [{ ...send('v1'), day: 'not-a-date' }])).status).toBe(400);
  });

  it('rejects a day after the set ended as bad_day', async () => {
    db.exec(`update sets set ended_at = ${gymNoonMs(daysAgo(2), TZ)} where id = 's2'`);
    const { cookie } = await player();
    const s = send('e1', { day: daysAgo(1) });
    const body = await log(cookie, [s]);
    expect(body.rejected).toEqual([{ clientId: s.clientId, reason: 'bad_day' }]);
  });

  it('accepts exactly 83 days back when the set reaches it, and refuses 84', async () => {
    db.exec(`update sets set started_at = ${NOW - 100 * DAY_MS} where id = 's1'`);
    const { cookie } = await player();
    expect((await log(cookie, [send('v1', { day: daysAgo(83) })])).rejected).toEqual([]);
    const tooOld = send('v1', { day: daysAgo(84) });
    expect((await log(cookie, [tooOld])).rejected).toEqual([{ clientId: tooOld.clientId, reason: 'bad_day' }]);
  });

  it('clamps up to the set start when the set started after noon of the named day', async () => {
    const day = daysAgo(5);
    const startedAt = gymNoonMs(day, TZ) + 2 * HOUR; // 14:00 local
    db.exec(`update sets set started_at = ${startedAt} where id = 's1'`);
    const { cookie } = await player();
    const s = send('v1', { day });
    expect((await log(cookie, [s])).rejected).toEqual([]);
    expect(ascent(s.clientId).effective_at).toBe(startedAt);
  });

  it('clamps down to the set end when the set ended before noon of the named day', async () => {
    const day = daysAgo(2);
    const endedAt = gymNoonMs(day, TZ) - 3 * HOUR; // 09:00 local
    db.exec(`update sets set ended_at = ${endedAt} where id = 's2'`);
    const { cookie } = await player();
    const s = send('e1', { day });
    expect((await log(cookie, [s])).rejected).toEqual([]);
    expect(ascent(s.clientId).effective_at).toBe(endedAt - 1);
  });

  it.each([
    ['game on', undefined, 'stale'],
    ['game off', 'sst', 'game_off'],
  ])('a visit already on the back-dated day does not make it count (%s)', async (_n, off, reason) => {
    if (off) env = { ...env, GAME_OFF_GYMS: off } as Env;
    const { cookie, id } = await player();
    const day = daysAgo(3);
    db.exec(`insert into visits (user_id, gym_id, local_day, first_seen, last_seen) values ('${id}', 'sst', '${day}', 1, 1)`);
    const s = send('v1', { day });
    await log(cookie, [s]);
    expect(ascent(s.clientId)).toMatchObject({ reason, counts_for_territory: 0, geo_status: 'none' });
  });

  it('a day equal to the gym-local today behaves as no day: a proven geo still counts', async () => {
    const { cookie } = await player();
    const s = send('v1', { day: TODAY });
    const body = await log(cookie, [s]);
    expect(body.accepted[0]).toMatchObject({ countsForTerritory: true });
    expect(ascent(s.clientId)).toMatchObject({ counts_for_territory: 1, geo_status: 'verified' });
    expect(visitCount()).toBe(1);
  });

  it('uses the gym day, not the instant: just after gym midnight, "today" is still the gym day', async () => {
    // 00:30 Thursday 19 Nov in Houston = 06:30Z. A day of 18 Nov is yesterday there.
    vi.setSystemTime(Date.UTC(2026, 10, 19, 6, 30, 0));
    const { cookie } = await player();
    const s = send('v1', { day: '2026-11-18', tappedAt: Date.now() - 1000 });
    await log(cookie, [s]);
    expect(ascent(s.clientId)).toMatchObject({ effective_at: gymNoonMs('2026-11-18', TZ), counts_for_territory: 0 });
  });

  it('a back-dated send after a send of the same climb is a repeat and pays no second XP', async () => {
    const { cookie } = await player();
    const first = send('v1');
    await log(cookie, [first]);
    expect(xpCount()).toBe(1);
    const second = send('v1', { day: daysAgo(3) });
    const body = await log(cookie, [second]);
    expect(body.accepted[0]).toMatchObject({ kind: 'repeat', points: 0 });
    expect(ascent(second.clientId)).toMatchObject({ is_repeat: 1 });
    expect(xpCount()).toBe(1);
  });

  it('a back-dated first send is unique and earns no XP; a later send of it today is still its first counting send and pays XP once', async () => {
    const { cookie } = await player();
    const back = send('v1', { day: daysAgo(3) });
    await log(cookie, [back]);
    expect(ascent(back.clientId)).toMatchObject({ is_repeat: 0 });
    expect(xpCount()).toBe(0);
    // The back-dated send did not count, so today's send of the climb is still its first counting send.
    const later = send('v1');
    await log(cookie, [later]);
    expect(xpCount()).toBe(1);
    expect(ascent(later.clientId)).toMatchObject({ is_repeat: 0, counts_for_territory: 1 });
  });

  it('in one request, today then back-dated of the same climb: the back-dated one is a repeat', async () => {
    const { cookie } = await player();
    const today = send('v1');
    const back = send('v1', { day: daysAgo(3) });
    await log(cookie, [today, back]);
    expect(ascent(today.clientId)).toMatchObject({ is_repeat: 0, counts_for_territory: 1 });
    expect(ascent(back.clientId)).toMatchObject({ is_repeat: 1 });
    expect(xpCount()).toBe(1);
  });

  it('in one request, back-dated then today of the same climb: both unique rows, XP once', async () => {
    const { cookie } = await player();
    const back = send('v1', { day: daysAgo(3) });
    const today = send('v1');
    await log(cookie, [back, today]);
    expect(ascent(back.clientId)).toMatchObject({ is_repeat: 0, counts_for_territory: 0 });
    expect(ascent(today.clientId)).toMatchObject({ is_repeat: 0, counts_for_territory: 1 });
    expect(xpCount()).toBe(1);
  });

  it('an offline replay with an old tappedAt and no day is unchanged', async () => {
    const { cookie } = await player();
    const s = send('v1', { tappedAt: NOW - 3 * HOUR });
    const body = await log(cookie, [s]);
    expect(body.accepted[0]).toMatchObject({ countsForTerritory: true });
    expect(ascent(s.clientId)).toMatchObject({ effective_at: NOW - 3 * HOUR, geo_status: 'verified' });
  });
});
