// The setting day's pieces of work (src/setter/jobs.ts, docs/plan/setting-day.md).
import { beforeEach, describe, expect, it } from 'vitest';
import type { SetterJob } from '@vekt/shared';
import { addMemorial, DAY, NOW } from './sets-fixture';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

let f: SetterFixture;
let phil: string;
let maddie: string;
let kai: string;
const OLD = NOW - 30 * DAY;

const uuid = () => crypto.randomUUID();
const places = (n: number, wallId = 'w1') => Array.from({ length: n }, (_, i) => ({ id: uuid(), wallId, order: 0.2 + i / n, pin: [20 + i, 0] as [number, number], grade: null, colorId: null }));
const post = (path: string, body: unknown = {}, who = maddie) => f.call('POST', `/api/setter${path}`, body, who);
const read = async (who = maddie) => (await f.call('GET', '/api/setter/gyms/sst/jobs', undefined, who)).json();
const job = async (id: string): Promise<SetterJob> => (await read()).jobs.find((j: SetterJob) => j.id === id);
const payload = async () => (await f.call('GET', '/api/gyms/sst')).json();
const up = async (wallId = 'w1') => ((await payload()).climbs as { id: string; wallId: string; grade: string }[]).filter((c) => c.wallId === wallId);
const grades = async (wallId = 'w1') => (await up(wallId)).map((c) => c.grade);
const strip = async (down: string[], n = 4, wallId = 'w1') => {
  const id = uuid();
  const res = await post('/gyms/sst/jobs', { id, kind: 'strip', down, setters: 1, spots: places(n, wallId) });
  return { id, res };
};
const edit = (id: string, e: unknown, who = maddie) => post(`/jobs/${id}/edit`, e, who);
let red: string;
/** Claims section 0 and sets its boulders to these grades. */
const setAll = async (id: string, gs: number[], who = maddie) => {
  expect((await edit(id, { op: 'claim', section: 0 }, who)).status).toBe(200);
  const j = await job(id);
  for (const [i, grade] of gs.entries()) expect((await edit(id, { op: 'set', id: j.spots[i]!.id, grade, colorId: red }, who)).status).toBe(200);
};
const one = (sql: string) => f.db.prepare(sql).get() as Record<string, unknown>;
const wallAge = () => (one("select set_date as d from setter_sets where wall_id = 'w1' and status = 'current'") ?? {}).d;

beforeEach(async () => {
  f = setterFixture();
  phil = (await owner(f)).cookie;
  const m = await f.signIn('maddie');
  const k = await f.signIn('kai');
  f.addStaff(m.email, 'setter');
  f.addStaff(k.email, 'setter');
  [maddie, kai] = [m.cookie, k.cookie];
  f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${OLD}), ('s2', 'w2', 'turf', ${OLD})`);
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature, set_at) values
    ('c1', 's1', 'p1', 0, 10, 0, 'V1', 1, '#7f0f7e', '#7f0f7e', '[]', 0, ${OLD}),
    ('c2', 's1', 'p2', 1, 30, 0, 'V2', 2, '#fc0d1b', '#fc0d1b', '[]', 0, ${OLD}),
    ('c3', 's1', 'p3', 2, 50, 0, 'V3', 3, '#7f0f7e', '#7f0f7e', '[]', 0, ${OLD}),
    ('d1', 's2', 'q1', 0, 10, 0, 'V8', 8, '#7f0f7e', '#7f0f7e', '[]', 0, ${OLD})`);
  await f.call('POST', '/api/setter/gyms/sst/adopt', {}, phil);
  red = (one("select id from setter_colors where hex = '#fc0d1b'") as { id: string }).id;
});

describe('stripping part of a wall', () => {
  it('hides only the marked climbs, says so to climbers, and banks nothing', async () => {
    const { id, res } = await strip(['c2']);
    expect(res.status).toBe(200);
    expect(await grades()).toEqual(['V1', 'V3']);
    expect((await payload()).walls.find((w: { id: string }) => w.id === 'w1').beingSet).toBe(true);
    expect(one("select status, ended_at from sets where id = 's1'")).toEqual({ status: 'turf', ended_at: null });
    expect((await job(id)).climbs).toEqual([{ id: 'c2', wallId: 'w1', grade: 'V2', hex: '#fc0d1b', pin: [30, 0], index: 1 }]);
    expect(f.events.at(-1)).toMatchObject({ type: 'restored', wallId: 'w1' });
  });

  it('puts exactly those climbs back, and undo strips them again', async () => {
    await post('/climbs/strip', { ids: [(one("select id from setter_climbs where live_climb_id = 'c1'") as { id: string }).id] });
    const { id } = await strip(['c2', 'c3']);
    expect(await grades()).toEqual([]);
    expect((await post(`/jobs/${id}/off`, {}, kai)).status).toBe(200);
    expect(await grades()).toEqual(['V2', 'V3']);
    expect(one("select count(*) as n from setter_climbs where stripped_at is null and wall_id = 'w1'").n).toBe(2);
    expect((await read()).jobs).toEqual([]);
    expect((await post(`/jobs/${id}/open`)).status).toBe(200);
    expect(await grades()).toEqual([]);
  });

  it('refuses a climb someone else already stripped, and leaves the rest alone', async () => {
    await strip(['c2']);
    const { res } = await strip(['c2', 'c3']);
    expect([res.status, await res.json()]).toEqual([409, { error: 'already_down' }]);
    expect(await grades()).toEqual(['V1', 'V3']);
  });

  it('takes a press sent twice once', async () => {
    const b = { id: uuid(), kind: 'strip', down: ['c2'], setters: 1, spots: places(4) };
    const both = await Promise.all([post('/gyms/sst/jobs', b), post('/gyms/sst/jobs', b)]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    expect((await read()).jobs).toHaveLength(1);
  });

  it('is for this gym’s staff, walls and colors', async () => {
    const x = await f.signIn('stranger');
    expect((await post('/gyms/sst/jobs', { id: uuid(), kind: 'strip', down: ['c2'], setters: 1, spots: places(4) }, x.cookie)).status).toBe(403);
    expect((await strip(['c2'], 4, 'nowhere')).res.status).toBe(400);
    const { id } = await strip(['c2']);
    await edit(id, { op: 'claim', section: 0 });
    expect((await edit(id, { op: 'set', id: (await job(id)).spots[0]!.id, colorId: 'nope' })).status).toBe(400);
    expect((await edit(id, { op: 'claim', section: 0 }, x.cookie)).status).toBe(403);
  });
});

describe('working on it', () => {
  it('gives a section to one of two who ask at once, and tells the other who has it', async () => {
    const { id } = await strip(['c2'], 8);
    const both = await Promise.all([edit(id, { op: 'claim', section: 0 }, maddie), edit(id, { op: 'claim', section: 0 }, kai)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    const lost = await both.find((r) => r.status === 409)!.json();
    const { jobs, names } = await read();
    expect(lost).toEqual({ error: 'taken', holder: names[jobs[0].who[0]] });
  });

  it('keeps both edits when two sections change at once', async () => {
    const { id } = await strip(['c2'], 8);
    await edit(id, { op: 'claim', section: 0 }, maddie);
    await edit(id, { op: 'claim', section: 1 }, kai);
    const s = (await job(id)).spots;
    const all = await Promise.all(s.map((x, i) => edit(id, { op: 'set', id: x.id, grade: i, colorId: red }, i < 4 ? maddie : kai)));
    expect(all.map((r) => r.status)).toEqual(Array(8).fill(200));
    expect((await job(id)).spots.map((x) => x.grade)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('answers 204 until something changes', async () => {
    const { id } = await strip(['c2']);
    const { rev } = await read();
    const again = () => f.call('GET', `/api/setter/gyms/sst/jobs?rev=${encodeURIComponent(rev)}`, undefined, maddie);
    expect((await again()).status).toBe(204);
    await edit(id, { op: 'claim', section: 0 }, kai);
    expect((await again()).status).toBe(200);
  });
});

describe('publishing', () => {
  it('waits until every boulder is set, then adds them to the climbs still up', async () => {
    const { id } = await strip(['c2'], 2);
    await setAll(id, [5]);
    // A set goes up whole: never half of it.
    expect(await (await post(`/jobs/${id}/publish`, {}, kai)).json()).toEqual({ error: 'not_finished' });
    expect(await grades()).toEqual(['V1', 'V3']);
    await edit(id, { op: 'set', id: (await job(id)).spots[1]!.id, grade: 14, colorId: red });
    expect((await post(`/jobs/${id}/publish`, {}, kai)).status).toBe(200);
    expect((await grades()).sort()).toEqual(['V1', 'V14', 'V3', 'V5']);
    expect((await payload()).walls.find((w: { id: string }) => w.id === 'w1').beingSet).toBeUndefined();
    expect(one("select count(*) as n from sets where wall_id = 'w1'").n).toBe(1);
    // In the row where they stand on the wall, not at its end.
    expect(await grades()).toEqual(['V1', 'V5', 'V14', 'V3']);
    const j = await job(id);
    expect(j.state).toBe('up');
    expect(Object.keys(j.live)).toEqual([j.spots[0]!.id, j.spots[1]!.id]);
    const sc = one(`select status, setter_ids_json, claimed_by from setter_climbs where id = '${j.spots[0]!.id}'`);
    expect(sc).toEqual({ status: 5, setter_ids_json: JSON.stringify([j.who[0]]), claimed_by: j.who[0] });
    expect(wallAge()).toBe(OLD);
  });

  it('puts a wrong grade right after it is up, whoever set it', async () => {
    const { id } = await strip(['c2'], 1);
    await setAll(id, [5]);
    await post(`/jobs/${id}/publish`);
    const s = (await job(id)).spots[0]!;
    expect((await edit(id, { op: 'set', id: s.id, grade: 7 }, kai)).status).toBe(200);
    expect((await edit(id, { op: 'set', id: s.id, grade: 6 })).status).toBe(200);
    expect(await grades()).toEqual(['V1', 'V6', 'V3']);
    expect((await job(id)).state).toBe('up');
    expect((await edit(id, { op: 'set', id: s.id, grade: null })).status).toBe(409);
    expect((await edit(id, { op: 'release', section: 0, clear: true })).status).toBe(409);
  });

  it('refuses when nothing is set', async () => {
    const { id } = await strip(['c2']);
    expect(await (await post(`/jobs/${id}/publish`)).json()).toEqual({ error: 'nothing_set' });
  });

  it('on a bare wall ends the old set and opens a new one', async () => {
    const { id } = await strip(['c1', 'c2', 'c3'], 2);
    expect((await payload()).walls.find((w: { id: string }) => w.id === 'w1')).toMatchObject({ beingSet: true, setId: 's1' });
    await setAll(id, [4, 6]);
    expect((await post(`/jobs/${id}/publish`)).status).toBe(200);
    expect(await grades()).toEqual(['V4', 'V6']);
    expect(one("select status from sets where id = 's1'").status).toBe('archived');
    expect(one("select count(*) as n from setter_sets where wall_id = 'w1' and status = 'current'").n).toBe(1);
    expect(f.events.some((e) => e.type === 'new_set')).toBe(true);
    expect(wallAge()).toBeGreaterThan(OLD);
  });

  it('keeps the set open while another job has part of it down, and dates the wall once both halves are new', async () => {
    const a = await strip(['c1', 'c2'], 1);
    const b = await strip(['c3'], 1);
    await setAll(a.id, [4]);
    await post(`/jobs/${a.id}/publish`);
    expect(one("select status from sets where id = 's1'").status).toBe('turf');
    await setAll(b.id, [6]);
    await post(`/jobs/${b.id}/off`);
    expect((await grades()).sort()).toEqual(['V3', 'V4']);
    await post(`/jobs/${b.id}/open`);
    await post(`/jobs/${b.id}/publish`);
    expect((await grades()).sort()).toEqual(['V4', 'V6']);
    expect(wallAge()).toBeGreaterThan(OLD);
  });

  it('publishes a stretch over two walls', async () => {
    const id = uuid();
    const spots = [...places(2, 'w1'), ...places(2, 'w2')];
    await post('/gyms/sst/jobs', { id, kind: 'strip', down: ['c3', 'd1'], setters: 1, spots });
    await setAll(id, [1, 2, 3, 4]);
    await post(`/jobs/${id}/publish`);
    expect([(await grades('w1')).sort(), (await grades('w2')).sort()]).toEqual([['V1', 'V1', 'V2', 'V2'], ['V3', 'V4']]);
    expect(one("select status from sets where id = 's2'").status).toBe('archived');
  });

  it('two presses at once put it up once', async () => {
    const { id } = await strip(['c1', 'c2', 'c3'], 2);
    await setAll(id, [4, 6]);
    await Promise.all([post(`/jobs/${id}/publish`), post(`/jobs/${id}/publish`, {}, kai)]);
    await post(`/jobs/${id}/publish`);
    expect(await grades()).toEqual(['V4', 'V6']);
    expect(one("select count(*) as n from sets where wall_id = 'w1'").n).toBe(2);
  });

  it('finishes on the next press when the first was cut off halfway', async () => {
    const { id } = await strip(['c1', 'c2', 'c3'], 2);
    await setAll(id, [4, 6]);
    f.db.exec("create trigger cut before insert on setter_climbs begin select raise(abort, 'cut off'); end");
    expect((await post(`/jobs/${id}/publish`)).status).toBe(500);
    f.db.exec('drop trigger cut');
    expect((await job(id)).state).toBe('open');
    expect((await post(`/jobs/${id}/publish`)).status).toBe(200);
    expect(await grades()).toEqual(['V4', 'V6']);
    expect(one("select count(*) as n from sets where wall_id = 'w1' and ended_at is null").n).toBe(1);
    expect(one("select count(*) as n from setter_sets where wall_id = 'w1' and status = 'current'").n).toBe(1);
  });
});

describe('taking it back', () => {
  it('hides the new boulders, keeps the same climbs for the next publish, and follows a change of grade', async () => {
    const { id } = await strip(['c2'], 2);
    await setAll(id, [5, 6]);
    await post(`/jobs/${id}/publish`);
    const was = (await up()).find((c) => c.grade === 'V5')!.id;
    expect((await post(`/jobs/${id}/open`)).status).toBe(200);
    expect(await grades()).toEqual(['V1', 'V3']);
    const j = await job(id);
    await edit(id, { op: 'set', id: j.spots[0]!.id, grade: 7 });
    await edit(id, { op: 'set', id: j.spots[1]!.id, grade: 8 });
    await post(`/jobs/${id}/publish`);
    expect((await up()).map((c) => c.grade).sort()).toEqual(['V1', 'V3', 'V7', 'V8']);
    expect((await up()).find((c) => c.grade === 'V7')!.id).toBe(was);
  });

  it('after a whole wall went up, puts the old climbs, set, date and bank back', async () => {
    const { id } = await strip(['c1', 'c2', 'c3'], 1);
    await setAll(id, [4]);
    await post(`/jobs/${id}/publish`);
    await post(`/jobs/${id}/open`);
    expect(await grades()).toEqual([]);
    expect((await post(`/jobs/${id}/off`)).status).toBe(200);
    expect(await grades()).toEqual(['V1', 'V2', 'V3']);
    expect(one("select status, ended_at from sets where id = 's1'")).toEqual({ status: 'turf', ended_at: null });
    expect(one("select count(*) as n from sets where wall_id = 'w1' and ended_at is null").n).toBe(1);
    expect(wallAge()).toBe(OLD);
    expect(one('select coalesce(sum(xp), 0) as n from xp_ledger').n).toBe(0);
  });

  it('republishes onto the set it opened, not another', async () => {
    const { id } = await strip(['c1', 'c2', 'c3'], 1);
    await setAll(id, [4]);
    await post(`/jobs/${id}/publish`);
    await post(`/jobs/${id}/open`);
    await post(`/jobs/${id}/publish`);
    expect(await grades()).toEqual(['V4']);
    expect(one("select count(*) as n from sets where wall_id = 'w1'").n).toBe(2);
  });

  it('says so when other boulders went up on the new set, or its own came down again', async () => {
    const { id } = await strip(['c1', 'c2', 'c3'], 1);
    await setAll(id, [4]);
    await post(`/jobs/${id}/publish`);
    const fill = uuid();
    await post('/gyms/sst/jobs', { id: fill, kind: 'fill', down: [], setters: 1, spots: [{ ...places(1)[0]!, grade: 2, colorId: red }] });
    await post(`/jobs/${fill}/publish`);
    await post(`/jobs/${id}/open`);
    expect(await (await post(`/jobs/${id}/off`)).json()).toEqual({ error: 'newer_climbs' });
    await post(`/jobs/${id}/publish`);
    await strip([(await up()).find((c) => c.grade === 'V4')!.id]);
    expect(await (await post(`/jobs/${id}/open`)).json()).toEqual({ error: 'in_use' });
  });
});

describe('adding boulders', () => {
  it('takes nothing down, goes up with the rest, and can be taken off', async () => {
    const id = uuid();
    const [a, b] = places(2);
    expect((await post('/gyms/sst/jobs', { id, kind: 'fill', down: [], setters: 1, spots: [{ ...a!, grade: 9, colorId: red }] })).status).toBe(200);
    await edit(id, { op: 'add', spot: { ...b!, grade: 2, colorId: red } }, kai);
    expect((await payload()).walls.find((w: { id: string }) => w.id === 'w1').beingSet).toBeUndefined();
    await post(`/jobs/${id}/publish`);
    expect((await grades()).sort()).toEqual(['V1', 'V2', 'V2', 'V3', 'V9']);
    await post(`/jobs/${id}/open`);
    await post(`/jobs/${id}/off`);
    expect(await grades()).toEqual(['V1', 'V2', 'V3']);
  });
});

describe('changing any climb', () => {
  it('sets a boulder in someone else’s section, which stays theirs, and two at once leave a whole boulder', async () => {
    const { id } = await strip(['c2']);
    await edit(id, { op: 'claim', section: 0 }, kai);
    const { spots, who } = await job(id);
    const both = await Promise.all([edit(id, { op: 'set', id: spots[0]!.id, grade: 4 }, maddie), edit(id, { op: 'set', id: spots[0]!.id, colorId: red }, kai)]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    expect((await job(id)).spots[0]).toMatchObject({ grade: 4, colorId: red });
    expect((await job(id)).who).toEqual(who);
    expect((await edit(id, { op: 'claim', section: 0 }, maddie)).status).toBe(409);
  });

  const set = (climb: string, e: unknown, who = maddie) => post(`/gyms/sst/climbs/${climb}/set`, e, who);
  it('changes a climb that is already up, on both maps, for anyone on the crew', async () => {
    expect((await set('c1', { grade: 5 }, kai)).status).toBe(200);
    expect(await grades()).toEqual(['V5', 'V2', 'V3']);
    // Two at once: both land, on the climb and on the setter's side of it.
    const both = await Promise.all([set('c1', { grade: 6 }), set('c1', { colorId: red }, kai)]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    expect(one("select c.grade_numeric as g, c.hold_color as h, s.grade as sg, s.color_id as k from climbs c join setter_climbs s on s.live_climb_id = c.id where c.id = 'c1'")).toEqual({ g: 6, h: '#fc0d1b', sg: 6, k: red });
    expect(f.events.at(-1)).toMatchObject({ type: 'restored', wallId: 'w1' });
    const x = await f.signIn('stranger');
    expect((await set('c1', { grade: 1 }, x.cookie)).status).toBe(403);
    expect((await set('c1', { colorId: 'nope' })).status).toBe(400);
    await strip(['c2']);
    expect(await (await set('c2', { grade: 1 })).json()).toEqual({ error: 'climb_gone' });
  });

  it('tells the setter’s map which of its climbs is which on the climber map', async () => {
    const floor = await (await f.call('GET', '/api/setter/gyms/sst/floor', undefined, maddie)).json();
    expect(floor.walls.find((w: { id: string }) => w.id === 'w1').climbs.map((c: { live: string }) => c.live).sort()).toEqual(['c1', 'c2', 'c3']);
  });

  it('changes nothing where the gym follows Plastic', async () => {
    f.db.exec("update setter_gyms set run_by_vekt = 0 where gym_id = 'sst'");
    expect([(await set('c1', { grade: 5 })).status, (await swap(old('c1', 'w1', 0), old('d1', 'w2', 0))).status]).toEqual([409, 409]);
    expect(await grades()).toEqual(['V1', 'V2', 'V3']);
  });
});

type Side = { job: string | null; id: string; wallId: string; order: number; pin: [number, number] };
const old = (id: string, wallId: string, order: number): Side => ({ job: null, id, wallId, order, pin: [0, 0] });
const of = (j: SetterJob, i: number): Side => ({ job: j.id, id: j.spots[i]!.id, wallId: j.spots[i]!.wallId, order: j.spots[i]!.order, pin: j.spots[i]!.pin });
const at = (s: Side, p: Side): Side => ({ ...s, wallId: p.wallId, order: p.order, pin: p.pin });
const swap = (a: Side, b: Side, who = maddie) => post('/gyms/sst/swap', { a, b }, who);
/** Puts one of the crew's sends on a climb. */
const send = (climb: string, setId: string, wallId: string) => {
  const user = (one('select id from user limit 1') as { id: string }).id;
  f.db.exec(`insert or ignore into players (id, display_name) values ('${user}', 'x')`);
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    values ('${uuid()}', '${uuid()}', '${user}', '${climb}', '${setId}', '${wallId}', 'sst', 'vekt', 'BASE', ${NOW}, ${NOW}, 'none', 1)`);
};
const sends = () => f.db.prepare('select a.climb_id as c, a.wall_id as w, a.set_id = k.set_id as same, k.grade_label as g from ascents a join climbs k on k.id = a.climb_id').all();

describe('swapping two climbs', () => {
  it('that are up, on two walls: each keeps its id, grade, color and sends, and the way back is exact', async () => {
    send('c2', 's1', 'w1');
    f.db.exec("update setter_climbs set stretch = 0, pos = 1 where live_climb_id in ('c2', 'd1')");
    const rows = () => f.db.prepare('select id, set_id, spatial_index, pin_x, grade_label, hold_color from climbs order by id').all();
    const setters = () => f.db.prepare('select live_climb_id, set_id, wall_id, pin_x, stretch, pos, grade, setter_ids_json from setter_climbs order by live_climb_id').all();
    const [was, wasS] = [rows(), setters()];
    const [a, b] = [old('c2', 'w1', 1), old('d1', 'w2', 0)];
    expect((await swap(a, b, kai)).status).toBe(200);
    expect([await grades('w1'), await grades('w2')]).toEqual([['V1', 'V8', 'V3'], ['V2']]);
    expect(one("select wall_id as w, stretch, pos from setter_climbs where live_climb_id = 'c2'")).toEqual({ w: 'w2', stretch: 0, pos: 1 });
    expect(sends()).toEqual([{ c: 'c2', w: 'w2', same: 1, g: 'V2' }]);
    expect((await swap(a, b, kai)).status).toBe(200); // sent twice
    expect(await grades('w2')).toEqual(['V2']);
    expect((await swap(at(a, b), at(b, a))).status).toBe(200);
    expect([rows(), setters()]).toEqual([was, wasS]);
    expect(sends()).toEqual([{ c: 'c2', w: 'w1', same: 1, g: 'V2' }]);
  });

  it('banks the sends with the set the climb is on when that wall is set again, once', async () => {
    send('c2', 's1', 'w1');
    await swap(old('c2', 'w1', 1), old('d1', 'w2', 0));
    const { id } = await strip(['c2'], 1, 'w2');
    await setAll(id, [5]);
    expect((await post(`/jobs/${id}/publish`)).status).toBe(200);
    expect(f.db.prepare('select distinct set_id from bank_events').all()).toEqual([{ set_id: 's2' }]);
    const all = await strip(['c1', 'd1', 'c3'], 1);
    await setAll(all.id, [5]);
    expect((await post(`/jobs/${all.id}/publish`)).status).toBe(200);
    expect(f.db.prepare('select distinct set_id from bank_events').all()).toEqual([{ set_id: 's2' }]);
  });

  it('two on one wall trade places in its row', async () => {
    expect((await swap(old('c1', 'w1', 0), old('c3', 'w1', 2))).status).toBe(200);
    expect(await grades()).toEqual(['V3', 'V2', 'V1']);
  });

  it('leaves a climb someone moved first, or stripped, where it is', async () => {
    const [a, b] = [old('c1', 'w1', 0), old('c3', 'w1', 2)];
    const both = await Promise.all([swap(a, b), swap(a, old('c2', 'w1', 1), kai)]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await grades()).sort()).toEqual(['V1', 'V2', 'V3']);
    await strip(['d1'], 4, 'w2');
    expect(await (await swap(old('c1', 'w1', 0), old('d1', 'w2', 0))).json()).toEqual({ error: 'changed' });
  });

  it('in sets still going up: boulders cross sections and sets, sections stay with their setters, and an empty spot takes one', async () => {
    const { id } = await strip(['c2'], 8);
    const two = await strip(['d1'], 4, 'w2');
    await setAll(id, [1, 2, 3, 4]);
    await edit(id, { op: 'claim', section: 1 }, kai);
    let [j, k] = [await job(id), await job(two.id)];
    expect((await swap(of(j, 0), of(j, 5), kai)).status).toBe(200);
    expect((await swap(of(j, 1), of(k, 2))).status).toBe(200);
    const [n, m] = [await job(id), await job(two.id)];
    expect(n.spots.map((s) => s.grade)).toEqual([null, null, 3, 4, null, 1, null, null]);
    expect(m.spots[2]).toEqual({ ...k.spots[2], id: j.spots[1]!.id, grade: 2, colorId: red });
    expect([n.who, m.who]).toEqual([j.who, k.who]);
    expect((await swap(at(of(j, 1), of(k, 2)), at(of(k, 2), of(j, 1)))).status).toBe(200); // undo: it is in the other job now
    [j, k] = [await job(id), await job(two.id)];
    expect([j.spots[1]!.grade, k.spots[2]!.grade]).toEqual([2, null]);
  });

  it('won’t trade a climb that is up for one that isn’t', async () => {
    const { id } = await strip(['c2']);
    await setAll(id, [5]);
    expect(await (await swap(old('c1', 'w1', 0), of(await job(id), 0))).json()).toEqual({ error: 'not_up' });
  });

  it('one that went up today with an old one: taking the set back hides the right boulder, and it goes up again with its sends', async () => {
    const { id } = await strip(['c2'], 2);
    await setAll(id, [5, 6]);
    await post(`/jobs/${id}/publish`);
    const j = await job(id);
    send(j.live[j.spots[0]!.id]!, 's1', 'w1');
    expect((await swap(of(j, 0), old('d1', 'w2', 0))).status).toBe(200);
    expect([(await grades('w1')).sort(), await grades('w2')]).toEqual([['V1', 'V3', 'V6', 'V8'], ['V5']]);
    expect((await job(id)).spots[0]).toMatchObject({ id: j.spots[0]!.id, wallId: 'w2', order: 0, grade: 5 });
    expect((await post(`/jobs/${id}/open`)).status).toBe(200);
    expect([(await grades('w1')).sort(), await grades('w2')]).toEqual([['V1', 'V3', 'V8'], []]);
    expect((await post(`/jobs/${id}/publish`)).status).toBe(200);
    expect([(await grades('w1')).sort(), await grades('w2')]).toEqual([['V1', 'V3', 'V6', 'V8'], ['V5']]);
    expect((await job(id)).live).toEqual(j.live);
    expect(sends()).toMatchObject([{ w: 'w2', same: 1, g: 'V5' }]);
  });

  it('two that went up today: the credit stays with each section, before and after taking it back', async () => {
    const { id } = await strip(['c2'], 5);
    await setAll(id, [1, 2, 3, 4]);
    await edit(id, { op: 'claim', section: 1 }, kai);
    const j = await job(id);
    await edit(id, { op: 'set', id: j.spots[4]!.id, grade: 9, colorId: red }, kai);
    await post(`/jobs/${id}/publish`);
    const by = (i: number) => one(`select claimed_by as c from setter_climbs where id = '${j.spots[i]!.id}'`).c;
    const [m, k] = [by(0), by(4)];
    expect(m).not.toBe(k);
    expect((await swap(of(j, 0), of(j, 4))).status).toBe(200);
    expect([by(0), by(4)]).toEqual([k, m]);
    await post(`/jobs/${id}/open`);
    await post(`/jobs/${id}/publish`);
    expect([by(0), by(4)]).toEqual([k, m]);
  });

  it('two that went up today, and a boulder taken back then swapped onto another wall, keep their climbs and sends', async () => {
    const { id, res } = await strip(['c2', 'd1'], 2);
    expect(res.status).toBe(200);
    const s = await job(id);
    await edit(id, { op: 'resize', setters: 1, spots: [{ ...s.spots[0]! }, { ...s.spots[1]!, wallId: 'w2' }] });
    await setAll(id, [5, 6]);
    await post(`/jobs/${id}/publish`);
    const j = await job(id);
    send(j.live[j.spots[0]!.id]!, one(`select set_id as s from climbs where source_id = '${j.spots[0]!.id}'`).s as string, 'w1');
    const [a, b] = [of(j, 0), of(j, 1)];
    expect((await swap(a, b)).status).toBe(200);
    expect(await grades('w2')).toEqual(['V5']);
    expect(sends()).toMatchObject([{ w: 'w2', same: 1, g: 'V5' }]);
    await post(`/jobs/${id}/open`);
    expect((await swap(at(a, b), at(b, a))).status).toBe(200);
    expect((await post(`/jobs/${id}/publish`)).status).toBe(200);
    expect(await grades('w2')).toEqual(['V6']);
    expect((await job(id)).live).toEqual(j.live);
    expect(one(`select count(*) as n from climbs where source_id in ('${a.id}', '${b.id}')`).n).toBe(2);
    expect(sends()).toMatchObject([{ w: 'w1', same: 1, g: 'V5' }]);
  });
});

describe('ids that belong to another climb', () => {
  const foreign = () => {
    addMemorial(f.db);
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('mss', 'memorial', 'memorial-w1', 'M', ${OLD}, 'current', ${OLD})`);
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('ms', 'memorial-w1', 'turf', ${OLD})`);
    const id = uuid();
    f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature, set_at) values
      ('mc', 'ms', '${id}', 0, 10, 0, 'V9', 9, '#7f0f7e', '#7f0f7e', '[]', 0, ${OLD})`);
    f.db.exec(`insert into setter_climbs (id, set_id, wall_id, live_climb_id, created_at, updated_at) values ('${id}', 'mss', 'memorial-w1', 'mc', ${OLD}, ${OLD})`);
    return id;
  };
  const theirs = () => one("select c.set_id, c.removed_at, sc.set_id as ss, sc.wall_id, sc.deleted_at from climbs c join setter_climbs sc on sc.live_climb_id = c.id where c.id = 'mc'");
  const untouched = { set_id: 'ms', removed_at: null, ss: 'mss', wall_id: 'memorial-w1', deleted_at: null };

  it('refuses a new job or an added boulder that takes another gym’s climb id', async () => {
    const id = foreign();
    const res = await post('/gyms/sst/jobs', { id: uuid(), kind: 'strip', down: ['c2'], setters: 1, spots: [{ ...places(1)[0]!, id }] });
    expect(res.status).toBe(409);
    expect(await grades()).toEqual(['V1', 'V2', 'V3']);
    const { id: j } = await strip(['c2'], 1);
    expect((await edit(j, { op: 'add', spot: { ...places(1)[0]!, id } })).status).toBe(409);
    expect((await edit(j, { op: 'resize', setters: 1, spots: [...(await job(j)).spots, { ...places(1)[0]!, id }] })).status).toBe(409);
    expect(theirs()).toEqual(untouched);
  });

  it('leaves another gym’s climb alone when a job with the same id goes up and is taken back', async () => {
    const { id } = await strip(['c2'], 1);
    await setAll(id, [5]);
    const spot = (await job(id)).spots[0]!.id;
    // An id that landed in another gym after this job started.
    addMemorial(f.db);
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('ms', 'memorial-w1', 'turf', ${OLD})`);
    f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature, set_at) values
      ('mc', 'ms', '${spot}', 0, 10, 0, 'V9', 9, '#7f0f7e', '#7f0f7e', '[]', 0, ${OLD})`);
    expect((await post(`/jobs/${id}/publish`)).status).toBe(200);
    expect(one("select set_id, removed_at from climbs where id = 'mc'")).toEqual({ set_id: 'ms', removed_at: null });
    expect((await edit(id, { op: 'set', id: spot, grade: 7 })).status).toBe(200);
    expect(one("select grade_label from climbs where id = 'mc'").grade_label).toBe('V9');
    expect((await post(`/jobs/${id}/open`)).status).toBe(200);
    expect(one("select set_id, removed_at from climbs where id = 'mc'")).toEqual({ set_id: 'ms', removed_at: null });
  });

  it('lets a taken-back job put back a boulder it took off (undo of remove)', async () => {
    const id = uuid();
    const [a, b] = places(2);
    await post('/gyms/sst/jobs', { id, kind: 'fill', down: [], setters: 1, spots: [{ ...a!, grade: 9, colorId: red }, { ...b!, grade: 2, colorId: red }] });
    expect((await post(`/jobs/${id}/publish`)).status).toBe(200);
    expect((await post(`/jobs/${id}/open`)).status).toBe(200);
    const spot = (await job(id)).spots[1]!;
    expect((await edit(id, { op: 'remove', id: spot.id })).status).toBe(200);
    expect((await edit(id, { op: 'add', spot, at: 1 })).status).toBe(200);
    expect((await job(id)).spots.map((s) => s.id)).toEqual([a!.id, b!.id]);
  });

  it('refuses to publish over another gym’s setter climb with the same id', async () => {
    const { id } = await strip(['c2'], 1);
    await setAll(id, [5]);
    const spot = (await job(id)).spots[0]!.id;
    addMemorial(f.db);
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('mss', 'memorial', 'memorial-w1', 'M', ${OLD}, 'current', ${OLD})`);
    f.db.exec(`insert into setter_climbs (id, set_id, wall_id, created_at, updated_at) values ('${spot}', 'mss', 'memorial-w1', ${OLD}, ${OLD})`);
    expect((await post(`/jobs/${id}/publish`)).status).toBe(409);
    expect(one(`select set_id, wall_id from setter_climbs where id = '${spot}'`)).toEqual({ set_id: 'mss', wall_id: 'memorial-w1' });
    expect(await grades()).toEqual(['V1', 'V3']);
    expect((await job(id)).state).toBe('open');
  });
});
