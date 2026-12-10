// Stage 7: the setters, spread and climbs reports. Read-only; any staff may read.
import { beforeEach, describe, expect, it } from 'vitest';
import { SetterReportClimbsSchema, SetterReportSettersSchema, SetterReportSpreadSchema } from '@vekt/shared';
import { noonOn } from '../src/setter/day';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

const API = '/api/setter/gyms/sst/reports';
const DAY_MS = 86_400_000;
const ZONE = 'America/Chicago';
let f: SetterFixture;
let cookie: string;
let seq = 0;

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(new Date());
const shift = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const get = (path: string, as = cookie) => f.call('GET', `${API}/${path}`, undefined, as);
const json = async (path: string, as = cookie) => (await get(path, as)).json();

const staff = (id: string, name: string, removed = false) =>
  f.db.prepare('insert into setter_staff (id, gym_id, email, name, role, added_at, removed_at) values (?, ?, ?, ?, ?, 0, ?)').run(id, 'sst', `${id}@x.test`, name, 'setter', removed ? 1 : null);
const color = (id: string, name: string, hex: string) =>
  f.db.prepare('insert into setter_colors (id, gym_id, name, hex, sort) values (?, ?, ?, ?, 0)').run(id, 'sst', name, hex);
const setterSet = (id: string, day: string, wall = 'w1', status = 'past') =>
  f.db.prepare('insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values (?, ?, ?, ?, ?, ?, 0)').run(id, 'sst', wall, id, noonOn(day, ZONE), status);
type SC = { set: string; grade?: number | null; setters?: string[]; tags?: string[]; gem?: number; dateSet?: number | null; deleted?: boolean; stripped?: boolean; color?: string | null; live?: string | null; wall?: string };
const setterClimb = (o: SC) =>
  f.db
    .prepare(
      `insert into setter_climbs (id, set_id, wall_id, color_id, grade, setter_ids_json, tags_json, gem, date_set, live_climb_id, stripped_at, deleted_at, created_at, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
    )
    .run(`sc${++seq}`, o.set, o.wall ?? 'w1', o.color ?? null, o.grade === undefined ? 3 : o.grade, JSON.stringify(o.setters ?? []), JSON.stringify(o.tags ?? []), o.gem ?? 0, o.dateSet ?? null, o.live ?? null, o.stripped ? 1 : null, o.deleted ? 1 : null);
const liveSet = (id: string, wall = 'w1', over: { status?: string; ended?: number | null; started?: number } = {}) =>
  f.db.prepare('insert into sets (id, wall_id, status, started_at, ended_at) values (?, ?, ?, ?, ?)').run(id, wall, over.status ?? 'turf', over.started ?? Date.now() - 10 * DAY_MS, over.ended ?? null);
type LC = { set: string; grade?: number | null; hex?: string; tags?: string[]; removed?: boolean; setAt?: number | null; consensus?: number | null };
const liveClimb = (id: string, o: LC) =>
  f.db
    .prepare(
      `insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, set_at, style_tags_json, is_feature, removed_at, consensus_grade)
       values (?, ?, ?, 0, 0, 'V', ?, ?, ?, ?, 0, ?, ?)`,
    )
    .run(id, o.set, ++seq, o.grade === undefined ? 3 : o.grade, o.hex ?? '#ff0000', o.setAt === undefined ? Date.now() - 10 * DAY_MS : o.setAt, JSON.stringify(o.tags ?? []), o.removed ? 1 : null, o.consensus ?? null);
const player = (id: string) => f.db.exec(`insert into players (id, display_name, birth_year) values ('${id}', '${id}', 1990)`);
const send = (user: string, climb: string, over: { counts?: number; hold?: number | null; reason?: string } = {}, set = 'ls1', wall = 'w1') =>
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, hold_until, reason)
    values ('a${++seq}', 'ca${seq}', '${user}', '${climb}', '${set}', '${wall}', 'sst', 'vekt', 'CORE', 1, 1, 'verified', ${over.counts ?? 1}, ${over.hold ?? 'null'}, ${over.reason ? `'${over.reason}'` : 'null'})`);
const tries = (user: string, climb: string, day: string, n: number) =>
  f.db.exec(`insert into climb_tries (user_id, climb_id, gym_id, day, tries, updated_at) values ('${user}', '${climb}', 'sst', '${day}', ${n}, 1)`);
const runByVekt = () => f.db.exec("insert into setter_gyms (gym_id, run_by_vekt) values ('sst', 1)");

beforeEach(async () => {
  f = setterFixture();
  seq = 0;
  cookie = (await owner(f)).cookie;
});

describe('setters report', () => {
  it('counts a climb for each of its setters and once in the total, and names removed staff', async () => {
    staff('ana', 'Ana');
    staff('bo', 'Bo', true);
    const d = shift(today(), -3);
    setterSet('s1', d);
    setterSet('s2', d, 'w2');
    setterClimb({ set: 's1', setters: ['ana', 'bo'], grade: 4, tags: ['a', 'b'], gem: 1 });
    setterClimb({ set: 's1', setters: ['ana'], grade: null, tags: ['a'] });
    setterClimb({ set: 's2', setters: ['ana', 'ana'], grade: 4, wall: 'w2' });
    const r = await json('setters');
    expect(SetterReportSettersSchema.safeParse(r).success).toBe(true);
    expect(r.total).toBe(3);
    expect(r.setters).toEqual([
      { staffId: 'ana', name: 'Ana', climbs: 3, sets: 2, gems: 1, grades: { '4': 2, none: 1 }, styles: { a: 2, b: 1 }, walls: 2, perSet: 1.5, topColor: null },
      { staffId: 'bo', name: 'Bo', climbs: 1, sets: 1, gems: 1, grades: { '4': 1 }, styles: { a: 1, b: 1 }, walls: 1, perSet: 1, topColor: null },
    ]);
  });

  it('skips deleted climbs, counts stripped ones, and leaves out staff with no climbs', async () => {
    staff('ana', 'Ana');
    staff('idle', 'Idle');
    setterSet('s1', shift(today(), -1));
    setterClimb({ set: 's1', setters: ['ana'], deleted: true });
    setterClimb({ set: 's1', setters: ['ana'], stripped: true });
    const r = await json('setters');
    expect(r.total).toBe(1);
    expect(r.setters.map((s: { staffId: string }) => s.staffId)).toEqual(['ana']);
  });

  it('uses date_set before the set date, and includes both range edges but not the day after', async () => {
    staff('ana', 'Ana');
    const t = today();
    const from = shift(t, -10);
    const to = shift(t, -5);
    setterSet('s1', shift(t, -20));
    setterClimb({ set: 's1', setters: ['ana'], dateSet: noonOn(from, ZONE) }); // in: date_set on from
    setterClimb({ set: 's1', setters: ['ana'], dateSet: noonOn(to, ZONE) }); // in: on to
    setterClimb({ set: 's1', setters: ['ana'], dateSet: noonOn(shift(to, 1), ZONE) }); // out: day after
    setterClimb({ set: 's1', setters: ['ana'], dateSet: noonOn(shift(from, -1), ZONE) }); // out: day before
    setterClimb({ set: 's1', setters: ['ana'] }); // set date -20: out
    setterSet('s2', to, 'w2');
    setterClimb({ set: 's2', setters: ['ana'], wall: 'w2' }); // no date_set, set date on to: in
    const r = await json(`setters?from=${from}&to=${to}`);
    expect(r).toMatchObject({ from, to, total: 3 });
    expect(r.setters[0].sets).toBe(2);
  });

  it('reads the day in the gym zone: late evening Chicago is still that day', async () => {
    staff('ana', 'Ana');
    const d = shift(today(), -4);
    setterSet('s1', shift(today(), -30));
    // 23:30 Chicago on d is already the next day in UTC
    setterClimb({ set: 's1', setters: ['ana'], dateSet: noonOn(d, ZONE) + 11.5 * 3_600_000 });
    expect((await json(`setters?from=${d}&to=${d}`)).total).toBe(1);
    expect((await json(`setters?from=${shift(d, 1)}&to=${shift(d, 1)}`)).total).toBe(0);
  });

  it('defaults to the last 56 days ending today, orders by climbs, and returns an empty list for an empty range', async () => {
    staff('ana', 'Ana');
    staff('bo', 'Bo');
    const t = today();
    setterSet('s1', t);
    setterSet('s0', shift(t, -56), 'w2');
    setterClimb({ set: 's1', setters: ['bo'] });
    setterClimb({ set: 's1', setters: ['ana'] });
    setterClimb({ set: 's1', setters: ['ana'] });
    setterClimb({ set: 's0', setters: ['bo'], wall: 'w2' });
    const r = await json('setters');
    expect(r).toMatchObject({ from: shift(t, -55), to: t, total: 3 });
    expect(r.setters.map((s: { staffId: string }) => s.staffId)).toEqual(['ana', 'bo']);
    const empty = await json(`setters?from=${shift(t, -300)}&to=${shift(t, -290)}`);
    expect(empty).toEqual({ from: shift(t, -300), to: shift(t, -290), total: 0, setters: [], runByVekt: false });
  });

  it('refuses bad, reversed and over-long ranges', async () => {
    const t = today();
    for (const q of ['from=2026-13-45', 'to=nope', `from=${t}&to=${shift(t, -1)}`, `from=${shift(t, -366)}&to=${t}`]) {
      const res = await get(`setters?${q}`);
      expect(res.status, q).toBe(400);
      expect(await res.json()).toMatchObject({ error: 'invalid' });
    }
    expect((await get(`setters?from=${shift(t, -365)}&to=${t}`)).status).toBe(200);
  });

  it('counts climbs of current and past sets, not of a pending set', async () => {
    staff('ana', 'Ana');
    const d = today();
    setterSet('s1', d, 'w1', 'pending');
    setterSet('s2', d, 'w2', 'current');
    setterClimb({ set: 's1', setters: ['ana'] });
    setterClimb({ set: 's2', setters: ['ana'], wall: 'w2' });
    expect((await json('setters')).total).toBe(1);
  });

  it('works without setter data (a gym not run in VEKT)', async () => {
    expect(await json('setters')).toMatchObject({ total: 0, setters: [], runByVekt: false });
  });

  it('says whether the gym is run in VEKT', async () => {
    runByVekt();
    const r = await json('setters');
    expect(r.runByVekt).toBe(true);
    expect(SetterReportSettersSchema.safeParse(r).success).toBe(true);
  });
});

describe('spread report', () => {
  it('reads the live climbs of a gym not run in VEKT: grade, hex and styles, no names', async () => {
    liveSet('ls1');
    liveClimb('c1', { set: 'ls1', grade: 3, hex: '#FF0000', tags: ['x', 'y'] });
    liveClimb('c2', { set: 'ls1', grade: 3, hex: '#ff0000', tags: ['x'] });
    liveClimb('c3', { set: 'ls1', grade: null, hex: '#00ff00' });
    liveClimb('gone', { set: 'ls1', removed: true });
    liveSet('old', 'w2', { status: 'archived', ended: 5 });
    liveClimb('c4', { set: 'old', grade: 9 });
    liveSet('ended', 'w2', { ended: 5 });
    liveClimb('c5', { set: 'ended', grade: 9 });
    const r = await json('spread');
    expect(SetterReportSpreadSchema.safeParse(r).success).toBe(true);
    expect(r.total).toBe(3);
    expect(r.grades).toEqual({ '3': 2, none: 1 });
    expect(r.styles).toEqual({ x: 2, y: 1 });
    expect(r.colors).toEqual([
      { colorId: null, name: '#ff0000', hex: '#ff0000', count: 2 },
      { colorId: null, name: '#00ff00', hex: '#00ff00', count: 1 },
    ]);
    expect(r.targets).toBeNull();
    expect(r.walls).toEqual([{ id: 'w1', name: 'The Arch', total: 3, grades: { '3': 2, none: 1 } }]);
  });

  it('for a gym run in VEKT groups by the setter colour, drops stripped and deleted climbs, and returns the targets', async () => {
    runByVekt();
    f.db.exec(`update setter_gyms set grade_targets_json = '{"3":2,"4":1}' where gym_id = 'sst'`);
    color('red', 'Red', '#ff0000');
    liveSet('ls1');
    setterSet('s1', today(), 'w1', 'current');
    const pair = (id: string, o: SC & { g: number }) => {
      liveClimb(id, { set: 'ls1', grade: o.g, hex: '#ff0000', removed: o.stripped });
      setterClimb({ ...o, set: 's1', grade: o.g, live: id, color: 'red' });
    };
    pair('c1', { g: 3, set: 's1' });
    pair('c2', { g: 4, set: 's1' });
    pair('c3', { g: 4, set: 's1', stripped: true });
    const r = await json('spread');
    expect(r.total).toBe(2);
    expect(r.targets).toEqual({ '3': 2, '4': 1 });
    expect(r.colors).toEqual([{ colorId: 'red', name: 'Red', hex: '#ff0000', count: 2 }]);
  });

  it('is empty, not an error, when nothing is up', async () => {
    expect(await json('spread')).toEqual({ total: 0, grades: {}, colors: [], styles: {}, targets: null, walls: [] });
  });
});

describe('climbs report', () => {
  it('lists a climb nobody sent or tried with zeros, and counts distinct climbers and summed tries', async () => {
    liveSet('ls1');
    liveClimb('quiet', { set: 'ls1' });
    liveClimb('busy', { set: 'ls1' });
    ['p1', 'p2'].forEach(player);
    send('p1', 'busy');
    send('p1', 'busy');
    send('p2', 'busy');
    tries('p1', 'busy', '2026-12-01', 3);
    tries('p1', 'busy', '2026-12-02', 2);
    tries('p2', 'busy', '2026-12-02', 4);
    const r = await json('climbs');
    expect(SetterReportClimbsSchema.safeParse(r).success).toBe(true);
    const by = Object.fromEntries(r.climbs.map((c: { id: string }) => [c.id, c]));
    expect(by.quiet).toMatchObject({ sends: 0, tries: 0 });
    expect(by.busy).toMatchObject({ sends: 2, tries: 9 });
    expect(JSON.stringify(r)).not.toMatch(/p1|p2/);
  });

  it('gives stiffness +1, -1 and null from consensus against the set grade', async () => {
    liveSet('ls1');
    liveClimb('hard', { set: 'ls1', grade: 4, consensus: 5 });
    liveClimb('easy', { set: 'ls1', grade: 4, consensus: 3 });
    liveClimb('none', { set: 'ls1', grade: 4 });
    liveClimb('nograde', { set: 'ls1', grade: null, consensus: 3 });
    const by = Object.fromEntries((await json('climbs')).climbs.map((c: { id: string }) => [c.id, c]));
    expect(by.hard).toMatchObject({ grade: 4, consensus: 5, stiffness: 1 });
    expect(by.easy).toMatchObject({ consensus: 3, stiffness: -1 });
    expect(by.none).toMatchObject({ consensus: null, stiffness: null });
    expect(by.nograde).toMatchObject({ grade: null, consensus: 3, stiffness: null });
  });

  it('for a Plastic-run gym names no setters and uses the hex; for a VEKT-run gym uses the setter colour, names and age', async () => {
    liveSet('ls1');
    liveClimb('p', { set: 'ls1', hex: '#AA0000', setAt: Date.now() - 3 * DAY_MS });
    let c = (await json('climbs')).climbs[0];
    expect(c).toMatchObject({ id: 'p', wallName: 'The Arch', colorName: null, hex: '#aa0000', setters: [], ageDays: 3 });

    runByVekt();
    staff('ana', 'Ana');
    staff('bo', 'Bo', true);
    color('red', 'Red', '#ff0000');
    setterSet('s1', today(), 'w1', 'current');
    liveClimb('v', { set: 'ls1', grade: 6, hex: '#ff0000', setAt: Date.now() - 20 * DAY_MS });
    setterClimb({ set: 's1', grade: 7, color: 'red', live: 'v', setters: ['ana', 'bo'] });
    c = (await json('climbs')).climbs.find((x: { id: string }) => x.id === 'v');
    expect(c).toMatchObject({ colorName: 'Red', hex: '#ff0000', grade: 7, setters: ['Ana', 'Bo'], ageDays: 20 });
  });

  it('carries colorId and hex2: a setter colour\'s own, else the live climb\'s second hold colour when it differs', async () => {
    liveSet('ls1');
    liveClimb('plain', { set: 'ls1', hex: '#AA0000' });
    liveClimb('twin', { set: 'ls1', hex: '#AA0000' });
    liveClimb('same', { set: 'ls1', hex: '#AA0000' });
    f.db.exec(`update climbs set hold_color2 = '#0000FF' where id = 'twin'; update climbs set hold_color2 = '#AA0000' where id = 'same'`);
    let by = Object.fromEntries((await json('climbs')).climbs.map((c: { id: string }) => [c.id, c]));
    expect(by.plain).toMatchObject({ colorId: null, hex2: null });
    expect(by.twin).toMatchObject({ colorId: null, hex: '#aa0000', hex2: '#0000ff' });
    expect(by.same).toMatchObject({ colorId: null, hex2: null });

    runByVekt();
    color('red', 'Red', '#ff0000');
    color('duo', 'Duo', '#00ff00');
    f.db.exec(`update setter_colors set hex2 = '#FFFF00' where id = 'duo'`);
    setterSet('s1', today(), 'w1', 'current');
    liveClimb('r', { set: 'ls1', hex: '#ff0000' });
    liveClimb('d', { set: 'ls1', hex: '#00ff00' });
    setterClimb({ set: 's1', color: 'red', live: 'r' });
    setterClimb({ set: 's1', color: 'duo', live: 'd' });
    by = Object.fromEntries((await json('climbs')).climbs.map((c: { id: string }) => [c.id, c]));
    expect(by.r).toMatchObject({ colorId: 'red', hex2: null });
    expect(by.d).toMatchObject({ colorId: 'duo', hex: '#00ff00', hex2: '#ffff00' });
    expect(SetterReportClimbsSchema.safeParse({ climbs: Object.values(by) }).success).toBe(true);
  });

  it('counts only sends that count and are not held', async () => {
    liveSet('ls1');
    liveClimb('c', { set: 'ls1' });
    ['p1', 'p2', 'p3', 'p4'].forEach(player);
    send('p1', 'c');
    send('p2', 'c', { counts: 0 });
    send('p3', 'c', { hold: Date.now() + DAY_MS });
    send('p4', 'c', { hold: Date.now() - DAY_MS });
    expect((await json('climbs')).climbs[0].sends).toBe(2);
  });

  it('counts a send logged with the game off, but not one that missed for another reason', async () => {
    liveSet('ls1');
    liveClimb('c', { set: 'ls1' });
    ['p1', 'p2', 'p3'].forEach(player);
    send('p1', 'c', { counts: 0, reason: 'game_off' });
    send('p2', 'c', { counts: 0, reason: 'outside_hours' });
    send('p3', 'c', { counts: 0 });
    expect((await json('climbs')).climbs[0].sends).toBe(1);
  });

  it('measures stiffness from the live grade while showing the setter grade', async () => {
    runByVekt();
    liveSet('ls1');
    setterSet('s1', today(), 'w1', 'current');
    liveClimb('v', { set: 'ls1', grade: 4, consensus: 6 });
    setterClimb({ set: 's1', grade: 5, live: 'v' });
    expect((await json('climbs')).climbs[0]).toMatchObject({ grade: 5, consensus: 6, stiffness: 2 });
  });

  it('lists a climb once even when two setter rows point at it', async () => {
    runByVekt();
    staff('ana', 'Ana');
    staff('bo', 'Bo');
    liveSet('ls1');
    setterSet('s1', today(), 'w1', 'current');
    liveClimb('v', { set: 'ls1', grade: 4 });
    setterClimb({ set: 's1', grade: 4, live: 'v', setters: ['ana'] });
    f.db.exec("update setter_climbs set created_at = 1");
    setterClimb({ set: 's1', grade: 4, live: 'v', setters: ['bo'] });
    f.db.exec("update setter_climbs set created_at = 5 where setter_ids_json = '[\"bo\"]'");
    const r = await json('climbs');
    expect(r.climbs).toHaveLength(1);
    expect(r.climbs[0].setters).toEqual(['Bo']);
    expect((await json('spread')).total).toBe(1);
  });
});

describe('another gym', () => {
  it('never shows up in any report', async () => {
    f.db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values ('other', 'other', 'Other', 'America/Chicago', 0, 0, '{}', '{}')`);
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('ow', 'other', 'Far wall', '[]', '{}', 0)`);
    f.db.exec(`insert into setter_staff (id, gym_id, email, name, role, added_at) values ('stranger', 'other', 's@o.test', 'Stranger', 'setter', 0)`);
    f.db.prepare('insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values (?, ?, ?, ?, ?, ?, 0)').run('os', 'other', 'ow', 'os', Date.now(), 'current');
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('ols', 'ow', 'turf', ${Date.now()})`);
    liveClimb('oc', { set: 'ols' });
    f.db.prepare("insert into setter_climbs (id, set_id, wall_id, setter_ids_json, grade, live_climb_id, created_at, updated_at) values ('osc', 'os', 'ow', '[\"stranger\"]', 3, 'oc', 0, 0)").run();
    player('p1');
    send('p1', 'oc', {}, 'ols', 'ow');
    tries('p1', 'oc', today(), 5);
    expect(await json('setters')).toMatchObject({ total: 0, setters: [] });
    expect(await json('spread')).toMatchObject({ total: 0, walls: [] });
    expect((await json('climbs')).climbs).toEqual([]);
  });
});

describe('access', () => {
  it('turns non-staff away, lets any staff read, and never caches', async () => {
    const stranger = await f.signIn('stranger');
    for (const p of ['setters', 'spread', 'climbs']) expect((await get(p, stranger.cookie)).status, p).toBe(403);
    const s = await f.signIn('crew');
    f.addStaff(s.email, 'setter');
    for (const p of ['setters', 'spread', 'climbs']) {
      const res = await get(p, s.cookie);
      expect(res.status, p).toBe(200);
      expect(res.headers.get('cache-control')).toBe('private, no-store');
    }
    expect((await f.call('GET', `${API}/spread`)).status).toBe(401);
  });
});
