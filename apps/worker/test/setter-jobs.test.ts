// The setting day's pieces of work (src/setter/jobs.ts, docs/plan/setting-day.md).
import { beforeEach, describe, expect, it } from 'vitest';
import type { SetterJob } from '@vekt/shared';
import { DAY, NOW } from './sets-fixture';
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

  it('puts a wrong grade right after it is up, for the setter who set it', async () => {
    const { id } = await strip(['c2'], 1);
    await setAll(id, [5]);
    await post(`/jobs/${id}/publish`);
    const s = (await job(id)).spots[0]!;
    expect((await edit(id, { op: 'set', id: s.id, grade: 6 }, kai)).status).toBe(409);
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
