// GET /api/me/weeks and PUT /api/me/goal: the weekly goal and streak.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WeeksSchema } from '@vekt/shared';
import { app } from '../src/index';
import { fixture, type Fixture } from './sets-fixture';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 26, 18);
const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 30 * DAY})`);
});
afterEach(() => vi.useRealTimers());

const call = (cookie?: string) =>
  app.request(`${ORIGIN}/api/me/weeks`, { headers: { origin: ORIGIN, 'cf-connecting-ip': `10.7.0.${++ip}`, ...(cookie ? { cookie } : {}) } }, f.env);
const put = (cookie: string | undefined, body: unknown) =>
  app.request(`${ORIGIN}/api/me/goal`, {
    method: 'PUT', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.7.0.${++ip}`, ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  }, f.env);

async function player(name: string) {
  const res = await app.request(`${ORIGIN}/api/auth/preview`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.7.1.${++ip}` },
    body: JSON.stringify({ key: 'a'.repeat(32), name }),
  }, f.env);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await app.request(`${ORIGIN}/api/me/profile`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie, 'cf-connecting-ip': `10.7.2.${++ip}` },
    body: JSON.stringify({ displayName: name, birthYear: 1990 }),
  }, f.env);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

const weeks = async (cookie: string) => {
  const res = await call(cookie);
  expect(res.status).toBe(200);
  expect(res.headers.get('cache-control')).toBe('private, no-store');
  return WeeksSchema.parse(await res.json());
};
const setGoal = async (cookie: string, sessions: number | null) => {
  const res = await put(cookie, { sessions });
  expect(res.status).toBe(200);
  return WeeksSchema.parse(await res.json());
};
const send = (user: string, at: number, eff = at) => {
  const id = `a${++seq}`;
  const climbId = `c${seq}`;
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${climbId}', 's1', ${seq}, 0, 0, 'V?', 4, '#7f0f7e', '[]', 0)`);
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    values ('${id}', 'ca${seq}', '${user}', '${climbId}', 's1', 'w1', 'sst', 'vekt', 0, 'CORE', ${at}, ${eff}, 'verified', 1)`);
  return id;
};

describe('weeks route', () => {
  it('a goal set after a removal has taken effect applies this week', async () => {
    const me = await player('Mat');
    await setGoal(me.cookie, 3);
    await setGoal(me.cookie, null);
    vi.setSystemTime(NOW + 4 * DAY);
    const gone = await weeks(me.cookie);
    expect(gone.goal).toBeNull();
    expect(gone.nextGoal).toBeNull();
    const again = await setGoal(me.cookie, 4);
    expect(again.goal).toBe(4);
    expect(again.nextGoal).toBeNull();
  });

  it('going back to the goal in force leaves nothing pending', async () => {
    const me = await player('Mat');
    await setGoal(me.cookie, 3);
    expect((await setGoal(me.cookie, 4)).nextGoal).toEqual({ sessions: 4, from: '2026-11-30' });
    const back = await setGoal(me.cookie, 3);
    expect(back.goal).toBe(3);
    expect(back.nextGoal).toBeNull();
    expect(f.db.prepare('select week_start from weekly_goals where user_id = ?').all(me.id)).toEqual([{ week_start: '2026-11-23' }]);
  });

  it('removing the goal waits for next Monday', async () => {
    const me = await player('Mat');
    await setGoal(me.cookie, 3);
    const removed = await setGoal(me.cookie, null);
    expect(removed.goal).toBe(3);
    expect(removed.nextGoal).toEqual({ sessions: null, from: '2026-11-30' });
  });

  it('names the hardest wall by its piece name', async () => {
    const me = await player('Mat');
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('wz', 'sst', 'Zone 15', '[]', '{}', 9)`);
    send(me.id, NOW - HOUR);
    f.db.exec(`update ascents set wall_id = 'wz' where id = 'a${seq}'`);
    expect((await weeks(me.cookie)).weeks.at(-1)?.hardest?.wall).toBe('Comp Wall 15');
  });

  it('a streak older than the twelve weeks shown still counts toward the best streak, and the shown weeks keep their details', async () => {
    const me = await player('Mat');
    for (let w = 0; w < 20; w++) send(me.id, NOW - w * 7 * DAY);
    send(me.id, NOW - 40 * 7 * DAY); // a lone week long before
    const r = await weeks(me.cookie);
    expect(r.streak).toBe(20);
    expect(r.bestStreak).toBe(20);
    expect(r.weeks).toHaveLength(12);
    expect(r.weeks.every((w) => w.met && w.sends === 1 && w.hardest?.grade === 4 && w.hardest.wall !== '')).toBe(true);
  });

  it('signed out gets 401 on both', async () => {
    expect((await call()).status).toBe(401);
    expect((await put(undefined, { sessions: 3 })).status).toBe(401);
  });

  it('is empty for a new player: no goal, no streak, twelve weeks', async () => {
    const me = await player('Mat');
    const w = await weeks(me.cookie);
    expect(w.goal).toBeNull();
    expect(w.streak).toBe(0);
    expect(w.weeks).toHaveLength(12);
  });

  it('counts a day of sends as a session in its week', async () => {
    const me = await player('Mat');
    const id = send(me.id, NOW - HOUR);
    const w = await weeks(me.cookie);
    expect(w.weeks.at(-1)?.sessionDays).toEqual([{ day: '2026-11-26', gym: 'sst', ascentIds: [id] }]);
  });

  it('a send logged now for an earlier day counts on that day, in that day\'s week', async () => {
    const me = await player('Mat');
    const id = send(me.id, NOW - HOUR, NOW - 9 * DAY);
    const w = await weeks(me.cookie);
    expect(w.weeks.at(-1)?.sessionDays).toEqual([]);
    expect(w.weeks.at(-2)?.sessionDays).toEqual([{ day: '2026-11-17', gym: 'sst', ascentIds: [id] }]);
  });

  it('the first goal applies this week; later changes wait for next Monday', async () => {
    const me = await player('Mat');
    const first = await setGoal(me.cookie, 3);
    expect(first.goal).toBe(3);
    expect(first.nextGoal).toBeNull();

    const second = await setGoal(me.cookie, 2);
    expect(second.goal).toBe(3);
    expect(second.nextGoal).toEqual({ sessions: 2, from: '2026-11-30' });

    const cleared = await setGoal(me.cookie, null);
    expect(cleared.goal).toBe(3);
    expect(cleared.nextGoal).toEqual({ sessions: null, from: '2026-11-30' });
    expect(f.db.prepare('select week_start, sessions from weekly_goals where user_id = ? order by week_start').all(me.id)).toEqual([
      { week_start: '2026-11-23', sessions: 3 },
      { week_start: '2026-11-30', sessions: null },
    ]);
  });

  it('rejects a goal outside 1 to 7, or no body', async () => {
    const me = await player('Mat');
    for (const body of [{ sessions: 8 }, { sessions: 0 }, { sessions: 2.5 }, { sessions: 'x' }, {}, null]) {
      const res = await put(me.cookie, body);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid', field: 'sessions' });
    }
    expect(f.db.prepare('select count(*) n from weekly_goals').get()).toEqual({ n: 0 });
  });

  it('keeps one player\'s goal away from another', async () => {
    const me = await player('Mat');
    const other = await player('Zed');
    await setGoal(me.cookie, 5);
    expect((await weeks(other.cookie)).goal).toBeNull();
  });
});
