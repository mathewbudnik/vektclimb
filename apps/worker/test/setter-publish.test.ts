// Reset, fill-in and publish: setter sets reach the climber map through the set lifecycle.
import { beforeEach, describe, expect, it } from 'vitest';
import { NOW } from './sets-fixture';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';
import { climbsOf } from '../src/setter/sets';
import { spread } from '../src/setter/publish';

let f: SetterFixture;
let cookie: string;
let purple: string;

beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
  f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]' where id = 'w1'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature)
    values ('c1', 's1', 'p1', 0, 10, 20, 'V4', 4, '#7f0f7e', '#7f0f7e', '[]', 0)`);
  await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie);
  purple = (f.db.prepare('select id from setter_colors').get() as { id: string }).id;
});

const reset = (setNow: boolean, counts: Record<string, number> = { '3': 2, none: 1 }) =>
  f.call('POST', '/api/setter/walls/w1/sets', { name: 'Zone reset', setDate: NOW, distribution: [{ colorId: purple, counts }], setNow }, cookie);
const mapClimbs = async () => {
  const g = await (await f.call('GET', '/api/gyms/sst')).json();
  return (g.climbs as { wallId: string; grade: string }[]).filter((c) => c.wallId === 'w1');
};

describe('climbsOf', () => {
  it('lists the grid easiest first with no-grade last', () => {
    expect(climbsOf([{ colorId: 'p', counts: { none: 1, '3': 2, '1': 1 } }])).toEqual([
      { colorId: 'p', grade: 1 }, { colorId: 'p', grade: 3 }, { colorId: 'p', grade: 3 }, { colorId: 'p', grade: null },
    ]);
  });
  it('spreads spots evenly along the wall', () => {
    expect(spread([[0, 0], [100, 0]], 2)).toEqual([[25, 0], [75, 0]]);
  });
  it('spreads along one face of a wall drawn as a closed outline', () => {
    expect(spread([[0, 0], [100, 0], [100, 2], [0, 2], [0, 0]], 2)).toEqual([[25.5, 0], [76.5, 0]]);
  });
});

describe('reset', () => {
  it('plans a pending set from the count grid', async () => {
    const res = await reset(false);
    expect(res.status).toBe(200);
    const s = await res.json();
    expect(s.status).toBe('pending');
    expect(s.climbs.map((c: { grade: number | null }) => c.grade)).toEqual([3, 3, null]);
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V4']);
    // Looking at the pending set still sends the set that's up now (Publish warns what comes off the map).
    const w = await (await f.call('GET', `/api/setter/walls/w1?set=${s.id}`, undefined, cookie)).json();
    expect(w.pending.id).toBe(s.id);
    expect(w.current.climbs).toHaveLength(1);
  });

  it('allows one pending set per wall', async () => {
    await reset(false);
    const again = await reset(false);
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ error: 'pending_exists' });
  });

  it('the database holds one pending set per wall', () => {
    const add = (id: string) => f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('${id}', 'sst', 'w1', 'x', 1, 'pending', 0)`);
    add('p1');
    expect(() => add('p2')).toThrow(/UNIQUE/);
  });

  it('a pending set made between the check and the insert answers pending_exists, and nothing is half made', async () => {
    const prepare = f.env.DB.prepare.bind(f.env.DB);
    f.env.DB.prepare = ((sql: string) => {
      if (/^\s*INSERT INTO setter_sets/.test(sql))
        f.db.exec(`insert or ignore into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('other', 'sst', 'w1', 'Other', 1, 'pending', 0)`);
      return prepare(sql);
    }) as typeof f.env.DB.prepare;
    const res = await reset(false);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'pending_exists' });
    expect(f.db.prepare(`select id from setter_sets where wall_id = 'w1' and status = 'pending'`).all()).toEqual([{ id: 'other' }]);
    expect(f.db.prepare(`select count(*) as n from setter_climbs where set_id not in (select id from setter_sets)`).get()).toEqual({ n: 0 });
  });

  it('publishes: the old set is banked, the map shows the new climbs with spots', async () => {
    const pending = await (await reset(false)).json();
    const res = await f.call('POST', `/api/setter/sets/${pending.id}/publish`, {}, cookie);
    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe('current');
    expect(f.db.prepare("select status from sets where id = 's1'").get()).toEqual({ status: 'archived' });
    const map = await mapClimbs();
    expect(map.map((c) => c.grade)).toEqual(['V3', 'V3', 'V?']);
    const pins = f.db.prepare("select pin_x, pin_y from climbs c join sets s on s.id = c.set_id where s.wall_id = 'w1' and s.status != 'archived'").all();
    expect(pins).toEqual([{ pin_x: 100 / 6, pin_y: 0 }, { pin_x: 50, pin_y: 0 }, { pin_x: 250 / 3, pin_y: 0 }].map((p) => ({ pin_x: Math.round(p.pin_x * 10) / 10, pin_y: 0 })));
    const w = await (await f.call('GET', '/api/setter/walls/w1', undefined, cookie)).json();
    expect(w.current.id).toBe(pending.id);
    expect(w.current.climbs.every((c: { live: boolean; pin: unknown }) => c.live && c.pin)).toBe(true);
    expect(w.past).toHaveLength(1);
  });

  it('sets the wall straight away with setNow', async () => {
    const s = await (await reset(true, { '5': 1 })).json();
    expect(s.status).toBe('current');
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V5']);
    // Climbs carry the set's date, not the moment someone pressed the button.
    expect(f.db.prepare("select set_at from climbs where source_id != 'p1'").all()).toEqual([{ set_at: NOW }]);
    expect(f.db.prepare('select date_set from setter_climbs where set_id = ?').all(s.id)).toEqual([{ date_set: NOW }]);
  });

  it('refuses a gym still run by Plastic', async () => {
    f.db.exec('update setter_gyms set run_by_vekt = 0');
    expect((await reset(false)).status).toBe(409);
  });
});

describe('fill-in and one more climb', () => {
  it('adds live climbs to the current set', async () => {
    const w = await (await f.call('GET', '/api/setter/walls/w1', undefined, cookie)).json();
    const res = await f.call('POST', `/api/setter/sets/${w.current.id}/fill`, { distribution: [{ colorId: purple, counts: { '2': 1 } }] }, cookie);
    expect(res.status).toBe(200);
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V4', 'V2']);
    const one = await f.call('POST', '/api/setter/climbs', { setId: w.current.id, colorId: purple, grade: 7 }, cookie);
    expect((await one.json()).live).toBe(true);
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V4', 'V2', 'V7']);
  });

  it('adds to a pending set without touching the map', async () => {
    const p = await (await reset(false)).json();
    await f.call('POST', `/api/setter/sets/${p.id}/fill`, { distribution: [{ colorId: purple, counts: { '2': 1 } }] }, cookie);
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V4']);
  });
});
