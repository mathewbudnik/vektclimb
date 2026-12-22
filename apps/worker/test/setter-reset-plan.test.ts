// Planning a day with the old set still up, and Reset plan: back to how the walls were before it.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ResetWall } from '@vekt/shared';
import { endSetAndBank } from '../src/sets/lifecycle';
import { publishSet } from '../src/setter/publish';
import { DAY, HOUR, addPlayer } from './sets-fixture';
import { dayRev, owner, setterFixture, type SetterFixture } from './setter-fixture';

let f: SetterFixture;
let admin: string;
let sam: string; // a setter's cookie
let samId: string;
let purple: string;

const T = Date.now();
const dayOf = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date(ms));
const TODAY = dayOf(T);

const one = <R>(sql: string, ...a: (string | number)[]) => f.db.prepare(sql).get(...a) as R;
const n = (sql: string) => one<{ n: number }>(`select count(*) as n from ${sql}`).n;
const xpOf = (u: string) => one<{ xp: number }>('select coalesce(sum(xp), 0) as xp from xp_ledger where user_id = ?', u).xp;

let seq = 0;
const ascent = (user: string, climb: string, at: number, set = 's1') => {
  const id = `a${++seq}`;
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    values ('${id}', 'cl${id}', '${user}', '${climb}', '${set}', 'w1', 'sst', 'vekt', 'CORE', ${at}, ${at}, 'verified', 1)`);
};

beforeEach(async () => {
  f = setterFixture();
  admin = (await owner(f)).cookie;
  const s = await f.signIn('sam');
  f.addStaff(s.email, 'setter');
  sam = s.cookie;
  samId = one<{ id: string }>('select id from setter_staff where email = ?', s.email.toLowerCase()).id;
  f.db.exec(`update setter_staff set name = 'sam' where id = '${samId}'`);
  const start = T - 10 * DAY;
  for (const w of ['w1', 'w2']) f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]' where id = '${w}'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at, turf_started_at, fresh_target) values
    ('s1', 'w1', 'turf', ${start}, ${start + DAY}, 10), ('s2', 'w2', 'turf', ${start}, ${start + DAY}, 10)`);
  for (const [set, grades] of [['s1', [3, 3, 4, 4]], ['s2', [3]]] as const)
    grades.forEach((g, i) =>
      f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature)
        values ('${set}-c${i}', '${set}', '${set}p${i}', ${i}, 10, 0, 'V${g}', ${g}, '#7f0f7e', '#7f0f7e', '[]', 0)`),
    );
  for (const p of ['A', 'B']) addPlayer(f.db, p);
  for (let c = 0; c < 4; c++) ascent('A', `s1-c${c}`, start + 2 * DAY + c * HOUR);
  for (let c = 0; c < 4; c++) ascent('B', `s1-c${c}`, start + 8 * DAY + c * HOUR);
  await f.call('POST', '/api/setter/gyms/sst/adopt', {}, admin);
  f.db.exec(`update setter_sets set set_date = ${start}`);
  purple = one<{ id: string }>('select id from setter_colors').id;
});

const plan = async (walls: string[], count = 2, date = TODAY) =>
  f.call('PUT', `/api/setter/gyms/sst/day/${date}`, { rev: await dayRev(f, 'sst', date, admin), walls: walls.map((wallId) => ({ wallId, distribution: [{ colorId: purple, counts: { '5': count } }] })) }, admin);
const pendingOf = (wall: string) => one<{ id: string } | undefined>("select id from setter_sets where wall_id = ? and status = 'pending'", wall)?.id;
const list = async (cookie = admin) => (await (await f.call('GET', '/api/setter/gyms/sst/plans/reset', undefined, cookie)).json()).walls as ResetWall[];
const told = (w: ResetWall) => ({ wallId: w.wallId, setId: w.setId, boulders: w.boulders, sections: w.sections, restoreId: w.restore?.setId ?? null });
const reset = (walls: ResetWall[], cookie = admin) => f.call('POST', '/api/setter/gyms/sst/plans/reset', { walls: walls.map(told) }, cookie);
const strip = async (wall: string) => {
  const ids = (f.db.prepare("select sc.id from setter_climbs sc join setter_sets s on s.id = sc.set_id where s.wall_id = ? and s.status = 'current' and sc.stripped_at is null").all(wall) as { id: string }[]).map((r) => r.id);
  const res = await f.call('POST', '/api/setter/climbs/strip', { ids }, admin);
  expect((await res.json()).wallStripped).toBe(true);
};
const take = async (wall: string, cookie: string, boulders = 1) => {
  const setId = pendingOf(wall)!;
  expect((await f.call('POST', `/api/setter/sets/${setId}/stretches/0/claim`, {}, cookie)).status).toBe(200);
  const rows = f.db.prepare('select id from setter_climbs where set_id = ? and claimed_by is null order by created_at').all(setId) as { id: string }[];
  for (let pos = 0; pos < boulders; pos++) expect((await f.call('POST', `/api/setter/climbs/${rows[pos]!.id}/take`, { stretch: 0, pos, tag: null }, cookie)).status).toBe(200);
};
const gymWall = async (id: string) => {
  const g = await (await f.call('GET', '/api/gyms/sst')).json();
  return { wall: g.walls.find((w: { id: string }) => w.id === id), climbs: g.climbs.filter((c: { wallId: string }) => c.wallId === id) };
};
/** Everything about a wall's live set that a climber or the game reads. */
const liveState = (set: string) => ({
  set: one('select status, started_at, turf_started_at, ended_at from sets where id = ?', set),
  climbs: f.db.prepare('select id, removed_at from climbs where set_id = ? order by id').all(set),
  setter: f.db.prepare('select status, ended_at from setter_sets where live_set_id = ?').all(set),
  setterClimbs: f.db.prepare('select sc.id, sc.stripped_at, sc.deleted_at from setter_climbs sc join setter_sets s on s.id = sc.set_id where s.live_set_id = ? order by sc.id').all(set),
});

describe('a planned day leaves the live set alone', () => {
  it('the climbs stay up and loggable, nothing is banked, until the new set is published; then it banks once', async () => {
    const before = liveState('s1');
    expect((await plan(['w1'])).status).toBe(200);
    await take('w1', sam, 2);
    expect(liveState('s1')).toEqual(before);
    expect((await gymWall('w1')).climbs).toHaveLength(4);
    expect(n('bank_events')).toBe(0);

    f.db.exec(`update setter_climbs set status = 5 where set_id = '${pendingOf('w1')}'`);
    const res = await f.call('POST', `/api/setter/sets/${pendingOf('w1')}/publish`, { allFinished: true }, sam);
    expect(res.status).toBe(200);
    expect((await gymWall('w1')).climbs.map((c: { grade: string }) => c.grade)).toEqual(['V5', 'V5']);
    expect(one<{ status: string }>("select status from setter_sets where live_set_id = 's1'").status).toBe('past');
    expect(n("banners where user_id = 'A'")).toBe(1);
    expect(one<{ s: number }>("select sum(xp) as s from xp_ledger where kind = 'bank'").s).toBe(400);
    const day = await (await f.call('GET', `/api/setter/gyms/sst/day/${TODAY}`, undefined, admin)).json();
    expect(day.walls.find((w: { id: string }) => w.id === 'w1')).toMatchObject({ set: { status: 'current' }, live: [{ grade: 5 }, { grade: 5 }] });
  });

  it('publishing the day with the old set up banks once', async () => {
    await plan(['w1']);
    f.db.exec(`update setter_climbs set status = 5, pin_x = 1, pin_y = 0 where set_id = '${pendingOf('w1')}'`);
    const res = await f.call('POST', `/api/setter/gyms/sst/day/${TODAY}/publish`, {}, admin);
    expect((await res.json()).published).toEqual([{ wallId: 'w1', climbs: 2 }]);
    expect(one<{ s: number }>("select sum(xp) as s from xp_ledger where kind = 'bank'").s).toBe(400);
    expect(n("sets where wall_id = 'w1' and ended_at is null")).toBe(1);
  });

  it('two publishes at once: one goes up, the other is refused, one bank', async () => {
    await plan(['w1']);
    const id = pendingOf('w1')!;
    const out = await Promise.all([publishSet(f.env, id, T), publishSet(f.env, id, T + 1)]);
    expect(out.map((o) => !!o.lost).sort()).toEqual([false, true]);
    expect(one<{ s: number }>("select sum(xp) as s from xp_ledger where kind = 'bank'").s).toBe(400);
    expect(n("sets where wall_id = 'w1' and ended_at is null")).toBe(1);
  });

  it('a publish that fails can be pressed again at once', async () => {
    await plan(['w1']);
    const id = pendingOf('w1')!;
    f.db.exec("create trigger boom before insert on bank_events begin select raise(abort, 'forced'); end");
    await expect(publishSet(f.env, id, T)).rejects.toThrow();
    f.db.exec('drop trigger boom');
    expect((await publishSet(f.env, id, T + 1)).published).toBe(2);
  });
});

describe('the Being set label', () => {
  it('shows on a wall planned for today, its climbs still there, and goes when the plan is reset, moved or published', async () => {
    expect((await gymWall('w1')).wall).not.toHaveProperty('beingSet');
    await plan(['w1']);
    const shown = await gymWall('w1');
    expect(shown.wall).toMatchObject({ beingSet: true, setStatus: 'turf' });
    expect(shown.climbs).toHaveLength(4);
    expect((await gymWall('w2')).wall).not.toHaveProperty('beingSet');

    await f.call('PUT', `/api/setter/sets/${pendingOf('w1')}`, { name: 'x', notes: null, setDate: dayOf(T + 3 * DAY) }, admin);
    expect((await gymWall('w1')).wall).not.toHaveProperty('beingSet');
    await plan(['w1']);
    expect((await gymWall('w1')).wall.beingSet).toBe(true);
    await reset(await list());
    expect((await gymWall('w1')).wall).not.toHaveProperty('beingSet');
    await plan(['w1']);
    await publishSet(f.env, pendingOf('w1')!, Date.now());
    expect((await gymWall('w1')).wall).not.toHaveProperty('beingSet');
  });

  it('ends with the gym’s own day, not UTC’s, with nothing written', async () => {
    await plan(['w1']);
    const noon = one<{ set_date: number }>("select set_date from setter_sets where status = 'pending'").set_date;
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(noon + 11 * HOUR); // 23:00 in Houston, already tomorrow in UTC
      expect((await gymWall('w1')).wall.beingSet).toBe(true);
      vi.setSystemTime(noon + 13 * HOUR); // 01:00 the next day, the plan still pending
      expect((await gymWall('w1')).wall).not.toHaveProperty('beingSet');
      expect(pendingOf('w1')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('a wall with no live set keeps the stripped look', async () => {
    await plan(['w1']);
    await strip('w1');
    expect((await gymWall('w1')).wall).toMatchObject({ setStatus: 'stripped' });
    expect((await gymWall('w1')).wall).not.toHaveProperty('beingSet');
  });
});

describe('resetting a plan', () => {
  it('an untouched plan goes; any setter may; the live set is as it was', async () => {
    const before = liveState('s1');
    await plan(['w1', 'w2']);
    const walls = await list(sam);
    expect(walls).toEqual([
      { wallId: 'w1', name: 'The Arch', setId: pendingOf('w1'), date: TODAY, boulders: 0, sections: 0, holders: [], up: 4, restore: null, inPlastic: false, allowed: true },
      { wallId: 'w2', name: 'Cave', setId: pendingOf('w2'), date: TODAY, boulders: 0, sections: 0, holders: [], up: 1, restore: null, inPlastic: false, allowed: true },
    ]);
    const res = await reset([walls[0]!], sam);
    expect(res.status).toBe(200);
    expect((await res.json()).walls.map((w: ResetWall) => w.wallId)).toEqual(['w2']);
    expect(pendingOf('w1')).toBeUndefined();
    expect(pendingOf('w2')).toBeTruthy();
    expect(liveState('s1')).toEqual(before);
    expect(n('bank_events')).toBe(0);
  });

  it('a plan left from an earlier day is listed with its day and goes the same way', async () => {
    await plan(['w1'], 2, dayOf(T - 2 * DAY));
    const walls = await list();
    expect(walls).toMatchObject([{ wallId: 'w1', date: dayOf(T - 2 * DAY) }]);
    expect((await reset(walls)).status).toBe(200);
    expect(await list()).toEqual([]);
  });

  it('held boulders: another setter is refused by name; their own go; a head setter drops them and the holder is told', async () => {
    await plan(['w1', 'w2']);
    await take('w1', sam, 2);
    const p = await f.signIn('pat');
    f.addStaff(p.email, 'setter');
    expect((await list(p.cookie))[0]).toMatchObject({ boulders: 2, sections: 1, holders: ['sam'], allowed: false });
    const refused = await reset(await list(p.cookie), p.cookie);
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({ error: 'not_yours', holders: ['sam'] });
    expect(pendingOf('w2')).toBeTruthy(); // all or nothing

    await take('w2', sam, 1);
    const own = (await list(sam)).filter((w) => w.wallId === 'w2');
    expect(own[0]).toMatchObject({ boulders: 1, holders: [], allowed: true });
    expect((await reset(own, sam)).status).toBe(200);

    expect((await reset(await list())).status).toBe(200);
    expect(n('setter_stretches')).toBe(0);
    expect(n("setter_climbs sc where not exists (select 1 from setter_sets s where s.id = sc.set_id)")).toBe(0);
    const notices = f.db.prepare("select text from setter_notices where staff_id = ? and kind = 'plan'").all(samId) as { text: string }[];
    expect(notices).toHaveLength(1);
    expect(notices[0]!.text).toMatch(/^owner reset the plan for The Arch \(.+\)\. The 2 boulders you placed are off it\.$/);
  });

  it('a plan with real work on it goes whole: graded, finished, tagged and noted boulders, and a set already sent to Plastic', async () => {
    const before = liveState('s1');
    await plan(['w1'], 3);
    await take('w1', sam, 3);
    const id = pendingOf('w1')!;
    f.db.exec(`update setter_climbs set status = 5, grade = 6, tags_json = '["crimp"]', setter_ids_json = '["${samId}"]', notes = 'n', pin_x = 5, pin_y = 1, date_set = ${T} where set_id = '${id}'`);
    f.db.exec(`insert into plastic_sends (vekt_set_id, gym_id, plastic_wall_id, mode, climbs_json, started_at, finished_at) values ('${id}', 'sst', '1', 'new-set', '[]', 1, 2)`);
    const walls = await list();
    expect(walls).toMatchObject([{ boulders: 3, inPlastic: true }]);
    expect((await reset(walls)).status).toBe(200);
    expect(n(`setter_climbs where set_id = '${id}'`)).toBe(0);
    expect(n('plastic_sends')).toBe(1); // what was sent stays on record
    expect(liveState('s1')).toEqual(before);
    expect((await plan(['w1'])).status).toBe(200); // and the wall can be planned again
  });

  it('a boulder placed since the setter was told refuses the reset', async () => {
    await plan(['w1']);
    const walls = await list();
    await take('w1', sam);
    const res = await reset(walls);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('changed');
    expect(pendingOf('w1')).toBeTruthy();
  });

  it('refuses once the plan is published, and leaves the new set up', async () => {
    await plan(['w1']);
    const walls = await list();
    await publishSet(f.env, pendingOf('w1')!, Date.now());
    const res = await reset(walls);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('published');
    expect((await gymWall('w1')).climbs).toHaveLength(2);
  });

  it('refuses while a publish is under way', async () => {
    await plan(['w1']);
    const walls = await list();
    f.db.exec(`update setter_sets set published_at = ${Date.now()} where id = '${pendingOf('w1')}'`);
    const res = await reset(walls);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('publishing');
    expect(pendingOf('w1')).toBeTruthy();
  });

  it('twice is harmless', async () => {
    await plan(['w1']);
    const walls = await list();
    expect((await reset(walls)).status).toBe(200);
    expect((await reset(walls)).status).toBe(200);
    expect((await gymWall('w1')).climbs).toHaveLength(4);
  });

  it('a section claimed as the plan goes is a refusal, not an error', async () => {
    await plan(['w1']);
    const id = pendingOf('w1')!;
    // The reset lands between the claim's read and its write.
    const db = f.env.DB;
    const prepare = db.prepare.bind(db);
    let fired = false;
    vi.spyOn(db, 'prepare').mockImplementation((sql: string) => {
      if (sql.startsWith('INSERT INTO setter_stretches') && !fired) {
        fired = true;
        f.db.exec(`delete from setter_climbs where set_id = '${id}'; delete from setter_sets where id = '${id}'`);
      }
      return prepare(sql);
    });
    const res = await f.call('POST', `/api/setter/sets/${id}/stretches/0/claim`, {}, sam);
    expect(fired).toBe(true);
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe('set_not_found');
  });

  it('the batch itself checks again: a wall that moved on since the read stops every wall', async () => {
    await plan(['w1', 'w2']);
    const walls = await list();
    const db = f.env.DB;
    const batch = db.batch.bind(db);
    vi.spyOn(db, 'batch').mockImplementationOnce(async (stmts) => {
      f.db.exec(`insert into setter_stretches (set_id, n, staff_id, claimed_at) values ('${pendingOf('w2')}', 0, '${samId}', 1)`);
      return batch(stmts) as never;
    });
    const res = await reset(walls);
    expect(res.status).toBe(409);
    expect(pendingOf('w1')).toBeTruthy();
    expect(pendingOf('w2')).toBeTruthy();
    expect(n('setter_guard')).toBe(0);
  });
});

describe('resetting a wall that was stripped with nothing published since', () => {
  it('puts back exactly what came down in that strip and takes back what it paid', async () => {
    // One climb came down an hour before the rest: it stays down.
    const early = one<{ id: string }>("select id from setter_climbs where live_climb_id = 's1-c3'").id;
    await f.call('POST', '/api/setter/climbs/strip', { ids: [early] }, admin);
    f.db.exec(`update setter_climbs set stripped_at = ${T - HOUR} where id = '${early}'; update climbs set removed_at = ${T - HOUR} where id = 's1-c3'`);
    const before = liveState('s1');
    const ascents = f.db.prepare('select * from ascents order by id').all();

    await plan(['w1']);
    await take('w1', sam, 1);
    await strip('w1');
    expect(xpOf('A') + xpOf('B')).toBeGreaterThan(0);
    expect(f.kv.has('recap/s1/A.svg')).toBe(true);
    f.events.length = 0;

    const walls = await list();
    expect(walls).toMatchObject([{ wallId: 'w1', boulders: 1, up: 0, restore: { setId: 's1', climbs: 3 }, allowed: true }]);
    expect((await list(sam))[0]!.allowed).toBe(false);
    const refused = await reset(walls, sam);
    expect([refused.status, (await refused.json()).error]).toEqual([403, 'admin_only']);

    expect((await reset(walls)).status).toBe(200);
    expect(liveState('s1')).toEqual(before);
    expect((await gymWall('w1')).climbs).toHaveLength(3);
    expect((await gymWall('w1')).wall).toMatchObject({ setStatus: 'turf', setId: 's1' });
    expect([xpOf('A'), xpOf('B')]).toEqual([0, 0]);
    expect(n('banners')).toBe(0);
    expect(f.kv.has('recap/s1/A.svg')).toBe(false);
    expect(f.db.prepare('select * from ascents order by id').all()).toEqual(ascents);
    expect(f.events).toMatchObject([{ type: 'restored', wallId: 'w1', setId: 's1' }]);

    // again: nothing more happens
    expect((await reset(walls)).status).toBe(200);
    expect(liveState('s1')).toEqual(before);
    expect([xpOf('A'), xpOf('B')]).toEqual([0, 0]);
  });

  it('when the set really ends later, everyone is paid once, for how it ended', async () => {
    await strip('w1');
    await reset(await list());
    const paid = await endSetAndBank(f.env, 'w1', Date.now() + HOUR);
    for (const u of ['A', 'B']) expect(xpOf(u)).toBe(paid.filter((e) => e.userId === u).reduce((s, e) => s + e.xp, 0));
    expect(n("banners where user_id = 'A'")).toBe(1);
    expect(n("bank_events e where e.user_id = 'A' and e.id not like '-%' and not exists (select 1 from bank_events u where u.id = '-' || e.id)")).toBe(paid.filter((e) => e.userId === 'A').length);
  });

  it('works on a bare wall whose plan is already gone, and both ways at once for two walls', async () => {
    await plan(['w2']);
    await strip('w1');
    await strip('w2');
    const walls = await list();
    expect(walls.map((w) => [w.wallId, w.setId, w.restore?.climbs])).toEqual([['w1', null, 4], ['w2', pendingOf('w2'), 1]]);
    expect((await reset(walls)).status).toBe(200);
    expect((await gymWall('w1')).climbs).toHaveLength(4);
    expect((await gymWall('w2')).climbs).toHaveLength(1);
    expect(await list()).toEqual([]);
  });

  it('a set that never left fresh comes back fresh', async () => {
    f.db.exec("update sets set status = 'fresh', turf_started_at = null where id = 's1'");
    await strip('w1');
    await reset(await list());
    expect(one("select status, ended_at from sets where id = 's1'")).toEqual({ status: 'fresh', ended_at: null });
  });

  it('is not offered once another set went up, nor on a retired wall or for a deleted set', async () => {
    await strip('w1');
    const walls = await list();
    await plan(['w1']);
    await publishSet(f.env, pendingOf('w1')!, Date.now());
    const res = await reset(walls);
    expect([res.status, (await res.json()).error]).toEqual([409, 'published']);
    await strip('w2');
    f.db.exec("update setter_sets set deleted_at = 1 where live_set_id = 's2'");
    expect(await list()).toEqual([]);
    f.db.exec("update setter_sets set deleted_at = null where live_set_id = 's2'");
    expect(await list()).toHaveLength(1);
    f.db.exec(`insert into setter_walls (wall_id, retired_at) values ('w2', 1) on conflict (wall_id) do update set retired_at = 1`);
    expect(await list()).toEqual([]);
  });

  it('a climber’s history and replay leave out the bank that was taken back', async () => {
    const a = await f.signIn('ana');
    await f.call('POST', '/api/me/profile', { displayName: 'ana', birthYear: 1990 }, a.cookie);
    const { id } = one<{ id: string }>("select id from players where display_name = 'ana'");
    for (let c = 0; c < 4; c++) ascent(id, `s1-c${c}`, T - 5 * DAY + c * HOUR);
    await strip('w1');
    const me = async () => (await (await f.call('GET', '/api/me/profile?gym=sst', undefined, a.cookie)).json()) as { xp: number; history: unknown[] };
    const banks = async () => ((await (await f.call('GET', '/api/replay?since=0&gym=sst', undefined, a.cookie)).json()).events as { type: string }[]).filter((e) => e.type === 'banked');
    const banked = await me();
    expect(banked.history).toHaveLength(1);
    expect(banked.xp).toBeGreaterThan(0);
    expect(await banks()).toHaveLength(1);
    await reset(await list());
    expect(await banks()).toEqual([]);
    expect(await me()).toMatchObject({ xp: 0, history: [] });
  });
});
