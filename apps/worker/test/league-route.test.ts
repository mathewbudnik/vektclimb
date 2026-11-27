// GET /api/gyms/:slug/league, POST …/league/seen, GET /api/me grade, and the weekly cron (spec 2026-11-25).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LeagueBoardSchema, MeSchema } from '@vekt/shared';
import worker, { app } from '../src/index';
import { addPlayer, fixture, type Fixture } from './sets-fixture';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const THIS_MON = Date.UTC(2026, 10, 23, 6); // Mon 23 Nov 00:00 CST
const LAST_MON = Date.UTC(2026, 10, 16, 6);
const NOW = THIS_MON + 2 * DAY + 18 * HOUR; // Wed 25 Nov, 12:00 CST
const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 90 * DAY})`);
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, cookie?: string) =>
  app.request(`${ORIGIN}${path}`, { method, headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.3.0.${++ip}`, ...(cookie ? { cookie } : {}) } }, f.env);

async function player(name: string) {
  const res = await app.request(`${ORIGIN}/api/auth/preview`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.3.1.${++ip}` },
    body: JSON.stringify({ key: 'a'.repeat(32), name }),
  }, f.env);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await app.request(`${ORIGIN}/api/me/profile`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie, 'cf-connecting-ip': `10.3.2.${++ip}` },
    body: JSON.stringify({ displayName: name, birthYear: 1990 }),
  }, f.env);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

const xp = (user: string, n: number, at = NOW - HOUR) =>
  f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('x${++seq}', '${user}', 'sst', ${n}, 'send', 'r${seq}', ${at})`);
const row = (user: string, week: number, floor: number, over: { group?: number; result?: string; rank?: number; veks?: number } = {}) =>
  f.db.exec(`insert into league_members (gym_id, week_start, user_id, floor, group_no, result, final_rank, final_veks)
    values ('sst', ${week}, '${user}', ${floor}, ${over.group ?? 0}, ${over.result ? `'${over.result}'` : 'null'}, ${over.rank ?? 'null'}, ${over.veks ?? 'null'})`);
function sendGrade(user: string, grade: number, at = NOW - DAY) {
  const c = `c${++seq}`;
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${c}', 's1', ${seq}, 0, 0, 'V${grade}', ${grade}, '#000', '[]', 0)`);
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, hold_until)
    values ('a${seq}', 'ca${seq}', '${user}', '${c}', 's1', 'w1', 'sst', 'vekt', 'CORE', ${at}, ${at}, 'verified', 1, null)`);
}
const board = async (q = '', cookie?: string) => {
  const res = await call('GET', `/api/gyms/sst/league${q}`, cookie);
  expect(res.status).toBe(200);
  expect(res.headers.get('cache-control')).toBe('no-store');
  return LeagueBoardSchema.parse(await res.json());
};

describe('league route', () => {
  it('signed out gets the first group of the asked floor', async () => {
    for (const p of ['p1', 'p2', 'p3', 'p4']) addPlayer(f.db, p);
    row('p1', THIS_MON, 1, { group: 1 }); row('p2', THIS_MON, 1, { group: 0 }); row('p3', THIS_MON, 1, { group: 0 }); row('p4', THIS_MON, 0);
    xp('p2', 20); xp('p3', 40);
    const b = await board('?floor=1');
    expect(b.me).toBeNull();
    expect(b.floor).toBe(1);
    expect(b.rows.map((r) => [r.rank, r.userId, r.veks])).toEqual([[1, 'p3', 40], [2, 'p2', 20]]);
    expect(b.floors).toEqual(['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Spectre', 'Jade', 'Terranova', 'Alphane']);
    expect(b.endsAt).toBe(THIS_MON + 7 * DAY);
    expect((await board()).floor).toBe(0);
  });

  it('shows a player with show_name off as A climber and keeps their row', async () => {
    addPlayer(f.db, 'p1', 'Ada'); addPlayer(f.db, 'p2', 'Bo');
    f.db.exec(`update players set show_name = 0 where id = 'p2'`);
    row('p1', THIS_MON, 0); row('p2', THIS_MON, 0);
    xp('p1', 10); xp('p2', 20);
    const b = await board();
    expect(b.rows.map((r) => [r.userId, r.displayName])).toEqual([['p2', 'A climber'], ['p1', 'Ada']]);
  });

  it('signed in defaults to your floor and marks your rank', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'sam', 'Sam');
    row(me.id, LAST_MON - 7 * DAY, 3, { result: 'stay', rank: 3, veks: 10 });
    row(me.id, THIS_MON, 2); row('sam', THIS_MON, 2);
    xp(me.id, 10); xp('sam', 30);
    const b = await board('', me.cookie);
    expect(b.floor).toBe(2);
    expect(b.me).toEqual({ floor: 2, maxFloor: 3, rank: 2 });
    expect(b.rows.map((r) => r.displayName)).toEqual(['Sam', 'Mat']);
    expect(b.up).toBe(1);
    expect(b.down).toBe(0);
  });

  it('week=last returns frozen results', async () => {
    for (const p of ['p1', 'p2']) addPlayer(f.db, p);
    row('p1', LAST_MON, 0, { result: 'up', rank: 1, veks: 50 }); row('p2', LAST_MON, 0, { result: 'stay', rank: 2, veks: 10 });
    xp('p1', 999, LAST_MON + DAY); // the board reads the frozen total, not the ledger
    const b = await board('?week=last&floor=0');
    expect(b.week).toBe('last');
    expect(b.rows.map((r) => [r.rank, r.userId, r.veks, r.result])).toEqual([[1, 'p1', 50, 'up'], [2, 'p2', 10, 'stay']]);
  });

  it('lastResult shows once, then seen clears it', async () => {
    const me = await player('Mat');
    row(me.id, LAST_MON, 1, { result: 'up', rank: 2, veks: 80 });
    row(me.id, THIS_MON, 2);
    const b = await board('', me.cookie);
    expect(b.lastResult).toEqual({ fromFloor: 1, toFloor: 2, rank: 2, veks: 80, result: 'up', podiums: [] });
    expect((await call('POST', '/api/gyms/sst/league/seen', me.cookie)).status).toBe(200);
    expect((await board('', me.cookie)).lastResult).toBeNull();
    expect((await call('POST', '/api/gyms/sst/league/seen')).status).toBe(401);
  });

  it('lastResult lists your podiums from last week, best place first, named from regions', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'sam', 'Sam');
    row(me.id, LAST_MON, 1, { result: 'stay', rank: 2, veks: 80 });
    row(me.id, THIS_MON, 1);
    f.db.exec(`insert into regions (id, gym_id, name, wall_ids_json, override) values ('r1', 'sst', 'Portside', '["w1"]', 0), ('r:2', 'sst', 'Arch', '["w2"]', 0)`);
    const pod = (user: string, region: string, place: number, xpv: number, at = THIS_MON - 1) =>
      f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('p${++seq}', '${user}', 'sst', ${xpv}, 'podium', 'podium:sst:${LAST_MON}:${region}:CORE:${place}', ${at})`);
    pod(me.id, 'r1', 2, 20);
    pod(me.id, 'r:2', 1, 30);
    pod(me.id, 'r1', 1, 30, LAST_MON - 1); // the week before: not shown
    pod('sam', 'r1', 1, 30); // someone else's
    const b = await board('', me.cookie);
    expect(b.lastResult?.podiums).toEqual([{ place: 1, area: 'Arch', xp: 30 }, { place: 2, area: 'Portside', xp: 20 }]);
  });

  it('rows carry grade badges: 4th-hardest in 60 days and hardest ever', async () => {
    for (const p of ['p1', 'p2']) addPlayer(f.db, p);
    row('p1', THIS_MON, 0); row('p2', THIS_MON, 0);
    xp('p1', 20); xp('p2', 10);
    for (const g of [2, 4, 5, 6]) sendGrade('p1', g);
    sendGrade('p1', 9, NOW - 200 * DAY); // hardest ever, outside the 60-day window
    for (const g of [3, 4, 5]) sendGrade('p2', g);
    const b = await board('?floor=0');
    expect(b.rows.map((r) => r.grade)).toEqual([{ consistent: 2, hardest: 9 }, { consistent: null, hardest: 5 }]);
  });

  it('GET /api/me includes grade', async () => {
    const me = await player('Mat');
    for (const g of [2, 4, 5, 6, 7]) sendGrade(me.id, g);
    const res = await call('GET', '/api/me', me.cookie);
    expect(MeSchema.parse(await res.json()).grade).toEqual({ consistent: 4, hardest: 7 });
  });

  it('gradeSeen is null until seen, then holds the values from when it was seen', async () => {
    const me = await player('Mat');
    for (const g of [2, 4, 5, 6]) sendGrade(me.id, g);
    const get = async () => MeSchema.parse(await (await call('GET', '/api/me', me.cookie)).json());
    expect((await get()).gradeSeen).toBeNull();
    expect((await call('POST', '/api/me/grade/seen', me.cookie)).status).toBe(200);
    expect((await get()).gradeSeen).toEqual({ consistent: 2, hardest: 6 });
    sendGrade(me.id, 7); // a new hardest: grade moves, the seen value waits for the moment
    const after = await get();
    expect(after.grade).toEqual({ consistent: 4, hardest: 7 });
    expect(after.gradeSeen).toEqual({ consistent: 2, hardest: 6 });
    expect((await call('POST', '/api/me/grade/seen')).status).toBe(401);
  });

  it("the cron rolls every gym's week", async () => {
    addPlayer(f.db, 'p1');
    xp('p1', 10);
    await worker.scheduled!({ cron: '*/10 * * * *', scheduledTime: NOW } as ScheduledController, f.env, {} as ExecutionContext);
    expect(f.db.prepare('select count(*) as n from league_members where week_start = ?').get(THIS_MON)).toEqual({ n: 1 });
  });
  it('a failing podium payout does not 500 the board; the finished week stays open', async () => {
    const u = await player('Ada');
    row(u.id, LAST_MON, 0);
    xp(u.id, 10, LAST_MON + DAY);
    xp(u.id, 5);
    (f.env.GYM_ROOM as unknown as { get: () => unknown }).get = () => ({ podiumAt: async () => { throw new Error('room down'); } });
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await call('GET', '/api/gyms/sst/league');
    expect(res.status).toBe(200);
    expect(err).toHaveBeenCalled();
    expect(f.db.prepare('select result from league_members where week_start = ?').get(LAST_MON)).toEqual({ result: null });
    err.mockRestore();
  });

  it("one gym's failing close does not stop the cron rolling the next gym", async () => {
    const u = await player('Ada');
    row(u.id, LAST_MON, 0);
    f.db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json)
      select 'zzz', 'zzz', 'ZZZ', timezone, lat, lng, open_hours_json, config_json from gyms where id = 'sst'`);
    xp(u.id, 10, LAST_MON + DAY);
    f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('zx', '${u.id}', 'zzz', 7, 'send', 'zr', ${NOW - HOUR})`);
    (f.env.GYM_ROOM as unknown as { get: (n: string) => unknown }).get = (n: string) => ({
      podiumAt: async () => { if (n === 'sst') throw new Error('room down'); return []; },
    });
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    await worker.scheduled!({ cron: '*/10 * * * *', scheduledTime: NOW } as ScheduledController, f.env, {} as ExecutionContext);
    expect(err).toHaveBeenCalled();
    expect(f.db.prepare("select count(*) as n from league_members where gym_id = 'zzz' and week_start = ?").get(THIS_MON)).toEqual({ n: 1 });
    err.mockRestore();
  });
});
