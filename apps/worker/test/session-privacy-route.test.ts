// The private switch on one session day (the Feed).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionPrivacyListSchema } from '@vekt/shared';
import { app } from '../src/index';
import { DAY, HOUR, NOW, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  const room = { getState: async () => ({ layers: [], asOf: NOW, version: 1 }), crewChanged: vi.fn(async () => {}), forgetNames: async () => {} };
  (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 5 * DAY})`);
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, is_feature)
    values ('c1', 's1', 1, 0, 0, 'V3', 3, '#000', 1)`);
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.8.0.${++ip}`, ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    f.env,
  );

async function player(name: string) {
  const res = await call('POST', '/api/auth/preview', { key: 'a'.repeat(32), name });
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, cookie);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}
type P = Awaited<ReturnType<typeof player>>;

const ascent = (user: string, at: number, eff = at) => {
  const id = `as${++seq}`;
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    values ('${id}', 'cl${seq}', '${user}', 'c1', 's1', 'w1', 'sst', 'vekt', 'CORE', ${at}, ${eff}, 'verified', 1)`);
};
const tz = () => (f.db.prepare("select timezone from gyms where slug = 'sst'").get() as { timezone: string }).timezone;
const dayOf = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: tz(), year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms);
const put = (p: P, gym: string, day: string, body: unknown) => call('PUT', `/api/sessions/${gym}/${day}/privacy`, body, p.cookie);
const list = async (p: P) => SessionPrivacyListSchema.parse(await (await call('GET', '/api/me/session-privacy', undefined, p.cookie)).json());

describe('session privacy', () => {
  it('private:true on your own day writes a row and lists; private:false sets 0', async () => {
    const a = await player('Ada');
    ascent(a.id, NOW - HOUR);
    const day = dayOf(NOW - HOUR);
    expect((await put(a, 'sst', day, { private: true })).status).toBe(200);
    expect(await list(a)).toEqual({ private: [`${a.id}:sst:${day}`] });
    expect((await put(a, 'sst', day, { private: false })).status).toBe(200);
    expect(f.db.prepare('select private from session_privacy').all()).toEqual([{ private: 0 }]);
    expect(await list(a)).toEqual({ private: [] });
  });

  it('a day with no ascents, or only someone else\'s, is 404', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    ascent(b.id, NOW - HOUR);
    expect((await put(a, 'sst', dayOf(NOW - HOUR), { private: true })).status).toBe(404);
    expect((await put(a, 'sst', dayOf(NOW - 3 * DAY), { private: true })).status).toBe(404);
    expect(f.db.prepare('select count(*) as n from session_privacy').get()).toEqual({ n: 0 });
  });

  it('a send logged now for an earlier day can make that day private', async () => {
    const a = await player('Ada');
    ascent(a.id, NOW - HOUR, NOW - 3 * DAY);
    expect((await put(a, 'sst', dayOf(NOW - 3 * DAY), { private: true })).status).toBe(200);
    expect((await put(a, 'sst', dayOf(NOW - HOUR), { private: true })).status).toBe(404);
  });

  it('bad body, unknown gym and bad day are 400', async () => {
    const a = await player('Ada');
    ascent(a.id, NOW - HOUR);
    const day = dayOf(NOW - HOUR);
    expect((await put(a, 'sst', day, { private: 'yes' })).status).toBe(400);
    expect((await put(a, 'nowhere', day, { private: true })).status).toBe(400);
    expect((await put(a, 'sst', '2026-13-45', { private: true })).status).toBe(400);
    expect((await put(a, 'sst', 'today', { private: true })).status).toBe(400);
  });

  it('lists only your own', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    ascent(a.id, NOW - HOUR);
    await put(a, 'sst', dayOf(NOW - HOUR), { private: true });
    expect((await list(b)).private).toEqual([]);
  });
});
