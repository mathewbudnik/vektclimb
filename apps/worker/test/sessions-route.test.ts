// GET /api/me/sessions: ascents grouped by gym-local day, plus weekly volume (plan session-history).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionsSchema } from '@vekt/shared';
import { app } from '../src/index';
import { addMemorial, addPlayer, fixture, type Fixture } from './sets-fixture';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 10, 26, 18); // Thu 26 Nov 12:00 Chicago (CST, UTC-6)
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
  app.request(`${ORIGIN}/api/me/sessions`, { headers: { origin: ORIGIN, 'cf-connecting-ip': `10.6.0.${++ip}`, ...(cookie ? { cookie } : {}) } }, f.env);

async function player(name: string) {
  const res = await app.request(`${ORIGIN}/api/auth/preview`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.6.1.${++ip}` },
    body: JSON.stringify({ key: 'a'.repeat(32), name }),
  }, f.env);
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await app.request(`${ORIGIN}/api/me/profile`, {
    method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie, 'cf-connecting-ip': `10.6.2.${++ip}` },
    body: JSON.stringify({ displayName: name, birthYear: 1990 }),
  }, f.env);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

const sessions = async (cookie: string) => {
  const res = await call(cookie);
  expect(res.status).toBe(200);
  expect(res.headers.get('cache-control')).toBe('private, no-store');
  return SessionsSchema.parse(await res.json());
};
const climb = () => {
  const id = `c${++seq}`;
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${id}', 's1', ${seq}, 0, 0, 'V4', 4, '#7f0f7e', '[]', 0)`);
  return id;
};
const send = (user: string, at: number, o: { eff?: number; flash?: boolean; counts?: boolean; reason?: string; xp?: number; wall?: string; before?: number; repeat?: boolean } = {}) => {
  const id = `a${++seq}`;
  const climbId = climb();
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, is_repeat, tries_before, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, reason)
    values ('${id}', 'ca${seq}', '${user}', '${climbId}', 's1', '${o.wall ?? 'w1'}', 'sst', 'vekt', ${o.flash ? 1 : 0}, ${o.repeat ? 1 : 0}, ${o.before ?? 'null'}, 'CORE', ${at}, ${o.eff ?? at}, 'verified', ${o.counts === false ? 0 : 1}, ${o.reason ? `'${o.reason}'` : 'null'})`);
  if (o.xp) f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('x${seq}', '${user}', 'sst', ${o.xp}, 'send', '${id}', ${at})`);
  return id;
};

describe('sessions route', () => {
  it('signed out gets 401', async () => {
    expect((await call()).status).toBe(401);
  });

  it('is empty for a player with nothing yet, with 8 zero weeks', async () => {
    const me = await player('Mat');
    const r = await sessions(me.cookie);
    expect(r.sessions).toEqual([]);
    expect(r.weeks).toHaveLength(8);
    expect(r.weeks.every((w) => w.sends === 0)).toBe(true);
  });

  it("a session's XP is its send XP plus any capture XP, as the climber was shown", async () => {
    const me = await player('Mat');
    const id = send(me.id, NOW - HOUR, { xp: 10 });
    f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values
      ('cap1', '${me.id}', 'sst', 15, 'capture', '${id}', ${NOW - HOUR}), ('cap2', '${me.id}', 'sst', 30, 'capture_wall', '${id}', ${NOW - HOUR})`);
    const { sessions: s } = await sessions(me.cookie);
    expect(s[0]!.xp).toBe(55);
  });

  it('a send logged now for an earlier day lands in that day\'s session, inside the 84-day window', async () => {
    const me = await player('Mat');
    send(me.id, NOW - HOUR, { eff: NOW - 2 * DAY, xp: 7 });
    send(me.id, NOW - HOUR, { eff: NOW - 80 * DAY });
    const { sessions: s } = await sessions(me.cookie);
    expect(s.map((x) => x.day)).toEqual(['2026-11-24', '2026-09-07']);
    expect(s[0]).toMatchObject({ sends: 1, xp: 7, start: NOW - 2 * DAY, end: NOW - 2 * DAY });
    expect(s[0]?.climbs[0]).toMatchObject({ at: NOW - 2 * DAY });
  });

  it('two days make two sessions, newest first, with totals, walls and climbs', async () => {
    const me = await player('Mat');
    send(me.id, NOW - 2 * HOUR, { flash: true, xp: 30 });
    send(me.id, NOW - 3 * HOUR, { xp: 10, wall: 'w2' });
    send(me.id, NOW - DAY, { xp: 5 });
    const { sessions: s } = await sessions(me.cookie);
    expect(s.map((x) => x.day)).toEqual(['2026-11-26', '2026-11-25']);
    expect(s[0]).toMatchObject({ sends: 2, flashes: 1, scored: 2, xp: 40, walls: ['The Arch', 'Cave'], start: NOW - 3 * HOUR, end: NOW - 2 * HOUR });
    expect(s[0]?.climbs[0]).toMatchObject({ grade: 'V4', hold: 'Purple', wall: 'The Arch', flash: true, scored: true, reason: null, at: NOW - 2 * HOUR });
    expect(s[1]).toMatchObject({ sends: 1, xp: 5 });
  });

  it('climb carries sentOnTry and the session its day\'s tries', async () => {
    const me = await player('Mat');
    send(me.id, NOW - HOUR, { before: 5 });
    send(me.id, NOW - 2 * HOUR, { flash: true });
    send(me.id, NOW - 3 * HOUR);
    send(me.id, NOW - 4 * HOUR, { before: 2, repeat: true });
    send(me.id, NOW - DAY, { before: 0 });
    const tries = (day: string, n: number, gym = 'sst') =>
      f.db.exec(`insert into climb_tries (user_id, climb_id, gym_id, day, tries, updated_at) values ('${me.id}', 'c${++seq}', '${gym}', '${day}', ${n}, ${NOW})`);
    tries('2026-11-26', 3);
    tries('2026-11-26', 4);
    tries('2026-11-20', 9); // a day with tries but no send is a session too
    const { sessions: s } = await sessions(me.cookie);
    expect(s.map((x) => [x.day, x.tries])).toEqual([['2026-11-26', 7], ['2026-11-25', 0], ['2026-11-20', 9]]);
    expect(s[0]!.climbs.map((c) => c.sentOnTry)).toEqual([6, 1, null, null]);
    expect(s[1]!.climbs[0]!.sentOnTry).toBeNull(); // before 0, not a flash: unknown
  });

  it('a day with only tries is a session: no sends, its tried walls, timed by the taps', async () => {
    const me = await player('Mat');
    send(me.id, NOW - HOUR);
    const tried = (day: string, n: number, wall: 'w1' | 'w2', at: number) => {
      const id = climb();
      f.db.exec(`update climbs set set_id = 's${wall}' where id = '${id}'`);
      f.db.exec(`insert into climb_tries (user_id, climb_id, gym_id, day, tries, updated_at) values ('${me.id}', '${id}', 'sst', '${day}', ${n}, ${at})`);
      return id;
    };
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('sw1', 'w1', 'turf', ${NOW - 30 * DAY}), ('sw2', 'w2', 'turf', ${NOW - 30 * DAY})`);
    tried('2026-11-23', 4, 'w2', NOW - 3 * DAY - 2 * HOUR);
    tried('2026-11-23', 2, 'w1', NOW - 3 * DAY - HOUR);
    const { sessions: s } = await sessions(me.cookie);
    expect(s.map((x) => x.day)).toEqual(['2026-11-26', '2026-11-23']);
    expect(s[1]).toMatchObject({
      gym: 'sst', sends: 0, flashes: 0, scored: 0, xp: 0, tries: 6, climbs: [], walls: ['Cave', 'The Arch'],
      start: NOW - 3 * DAY - 2 * HOUR, end: NOW - 3 * DAY - HOUR,
    });
  });

  it('tries on Monday and the send on Wednesday: Monday stays a session', async () => {
    const me = await player('Mat');
    const sent = send(me.id, NOW - HOUR, { before: 5 });
    const { climb_id: id } = f.db.prepare('select climb_id from ascents where id = ?').get(sent) as { climb_id: string };
    f.db.exec(`insert into climb_tries (user_id, climb_id, gym_id, day, tries, updated_at) values ('${me.id}', '${id}', 'sst', '2026-11-23', 5, ${NOW - 3 * DAY})`);
    const { sessions: s } = await sessions(me.cookie);
    expect(s.map((x) => [x.day, x.sends, x.tries])).toEqual([['2026-11-26', 1, 0], ['2026-11-23', 0, 5]]);
    expect(s[0]!.climbs[0]!.sentOnTry).toBe(6);
  });

  it('tries undone back to 0, another player\'s tries and tries older than 12 weeks make no session', async () => {
    const me = await player('Mat');
    const other = await player('Bo');
    const t = (user: string, day: string, n: number) =>
      f.db.exec(`insert into climb_tries (user_id, climb_id, gym_id, day, tries, updated_at) values ('${user}', 'c${++seq}', 'sst', '${day}', ${n}, ${NOW})`);
    t(me.id, '2026-11-24', 0);
    t(other.id, '2026-11-24', 3);
    t(me.id, '2026-08-01', 3);
    expect((await sessions(me.cookie)).sessions).toEqual([]);
  });

  it('adds the check-in window when there was a visit, for Apple Health', async () => {
    const me = await player('Mat');
    send(me.id, NOW - HOUR);
    send(me.id, NOW - DAY);
    f.db.exec(`insert into visits (user_id, gym_id, local_day, first_seen, last_seen) values ('${me.id}', 'sst', '2026-11-26', ${NOW - 2 * HOUR}, ${NOW - HOUR / 2})`);
    const { sessions: s } = await sessions(me.cookie);
    expect(s.map((x) => [x.day, x.seenFrom, x.seenTo])).toEqual([['2026-11-26', NOW - 2 * HOUR, NOW - HOUR / 2], ['2026-11-25', undefined, undefined]]);
  });

  it('splits at gym-local midnight: 23:30 and 00:30 Chicago are different days', async () => {
    const me = await player('Mat');
    // 2026-11-24 23:30 CST = 2026-11-25 05:30 UTC; 2026-11-25 00:30 CST = 06:30 UTC (same UTC day).
    send(me.id, Date.UTC(2026, 10, 25, 5, 30));
    send(me.id, Date.UTC(2026, 10, 25, 6, 30));
    expect((await sessions(me.cookie)).sessions.map((x) => x.day)).toEqual(['2026-11-25', '2026-11-24']);
  });

  it('an unscored send is counted, with its reason', async () => {
    const me = await player('Mat');
    send(me.id, NOW - HOUR);
    send(me.id, NOW - 2 * HOUR, { counts: false, reason: 'outside_hours' });
    const { sessions: s } = await sessions(me.cookie);
    expect(s[0]).toMatchObject({ sends: 2, scored: 1 });
    expect(s[0]?.climbs.map((c) => [c.scored, c.reason])).toEqual([[true, null], [false, 'outside_hours']]);
  });

  it('a held send is unscored until its hold passes', async () => {
    const me = await player('Mat');
    const id = send(me.id, NOW - HOUR, { reason: 'held' });
    f.db.exec(`update ascents set hold_until = ${NOW + HOUR} where id = '${id}'`);
    let s = (await sessions(me.cookie)).sessions[0];
    expect(s).toMatchObject({ sends: 1, scored: 0 });
    expect(s?.climbs[0]).toMatchObject({ scored: false, reason: 'held' });
    f.db.exec(`update ascents set hold_until = ${NOW - 1} where id = '${id}'`);
    s = (await sessions(me.cookie)).sessions[0];
    expect(s?.climbs[0]).toMatchObject({ scored: true, reason: null });
  });

  it('leaves out another player and sends older than 12 weeks', async () => {
    const me = await player('Mat');
    addPlayer(f.db, 'sam', 'Sam');
    send('sam', NOW - HOUR, { xp: 99 });
    send(me.id, NOW - 85 * DAY);
    send(me.id, NOW - 80 * DAY);
    const r = await sessions(me.cookie);
    expect(r.sessions.map((x) => x.sends)).toEqual([1]);
    expect(r.sessions[0]?.xp).toBe(0);
  });

  it('weeks: 8 Monday-start entries, oldest first, zero weeks included', async () => {
    const me = await player('Mat');
    send(me.id, NOW - HOUR); // this week (Mon 23 Nov)
    send(me.id, NOW - 2 * HOUR);
    send(me.id, NOW - 3 * DAY); // Mon 23 Nov 12:00 Chicago: still this week
    send(me.id, NOW - 10 * DAY); // week of 16 Nov
    send(me.id, NOW - 80 * DAY); // inside the 12-week list, outside the 8-week chart
    const { weeks } = await sessions(me.cookie);
    expect(weeks).toHaveLength(8);
    expect(weeks[0]?.weekStart).toBe('2026-10-05');
    expect(weeks.map((w) => w.sends)).toEqual([0, 0, 0, 0, 0, 0, 1, 3]);
    expect(weeks[7]?.weekStart).toBe('2026-11-23');
  });

  it('sessions split by gym on the same day', async () => {
    addMemorial(f.db);
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('ms1', 'memorial-w1', 'turf', ${NOW - 30 * DAY})`);
    const me = await player('Mat');
    send(me.id, NOW - 2 * HOUR);
    const climbId = climb();
    f.db.exec(`update climbs set set_id = 'ms1' where id = '${climbId}'`);
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
      values ('am1', 'cam1', '${me.id}', '${climbId}', 'ms1', 'memorial-w1', 'memorial', 'vekt', 0, 'CORE', ${NOW - 3 * HOUR}, ${NOW - 3 * HOUR}, 'verified', 1)`);
    const { sessions: s, weeks } = await sessions(me.cookie);
    expect(s.map((x) => [x.day, x.gym, x.sends])).toEqual([['2026-11-26', 'sst', 1], ['2026-11-26', 'memorial', 1]]);
    expect(weeks[7]?.sends).toBe(2);
  });

  it('imported days: grouped, newest first, capped at 100 days with the rest counted, and not mixed into sessions', async () => {
    const me = await player('Mat');
    send(me.id, NOW - 2 * HOUR);
    f.db.exec(`insert into logbook_imports (id, user_id, created_at, rows_added) values ('li1', '${me.id}', ${NOW}, 1)`);
    const insert = (id: string, day: string, label: string, n: number, flash: number) =>
      f.db.exec(`insert into imported_sends (id, import_id, user_id, day, at, grade_label, grade_numeric, flash, stars, note, row_key, created_at)
        values ('${id}', 'li1', '${me.id}', '${day}', 1, '${label}', ${n}, ${flash}, null, null, 'k-${id}', 1)`);
    insert('i1', '2024-03-15', 'V4', 4, 1);
    insert('i2', '2024-03-15', 'V6', 6, 0);
    insert('i3', '2024-03-22', 'VB', 0, 0);
    const out = await sessions(me.cookie);
    expect(out.sessions).toHaveLength(1);
    expect(out.imported?.map((d) => [d.day, d.sends, d.flashes, d.hardest])).toEqual([['2024-03-22', 1, 0, 'VB'], ['2024-03-15', 2, 1, 'V6']]);
    expect(out.importedMoreDays).toBe(0);

    for (let d = 0; d < 101; d++) {
      const day = new Date(Date.UTC(2020, 0, 1 + d)).toISOString().slice(0, 10);
      insert(`j${d}`, day, 'V1', 1, 0);
    }
    const big = await sessions(me.cookie);
    expect(big.imported).toHaveLength(100);
    expect(big.importedMoreDays).toBe(3);
    expect(big.imported?.[0]?.day).toBe('2024-03-22');
  });
});
