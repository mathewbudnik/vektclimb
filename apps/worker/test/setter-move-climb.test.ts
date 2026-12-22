// Moving a climb to another wall (crew notes 2026-12-09, item 1): a climb put on the wrong wall moves to a wall set the
// same day, keeping everything but its spot, its place in a stretch, and its claim.
import { beforeEach, describe, expect, it } from 'vitest';
import type { ClimbEdit, SetterClimb } from '@vekt/shared';
import { NOW } from './sets-fixture';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

let f: SetterFixture;
let cookie: string;
const DAY = 86_400_000;

// Hummingbird 13 (w1) and 12 (w2) were both set today. Wall w3 was set last week; w4 is a rope wall set today.
beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
  f.db.exec("insert into setter_gyms (gym_id, run_by_vekt) values ('sst', 1)");
  f.db.exec(`update walls set name = 'Hummingbird 13', polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]' where id = 'w1'`);
  f.db.exec(`update walls set name = 'Hummingbird 12', polyline_json = '[[200,0],[300,0]]', label_at_json = '[250,5]' where id = 'w2'`);
  f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order, kind) values
    ('w3', 'sst', 'Hummingbird 11', '[]', '{}', 2, 'boulder'), ('w4', 'sst', 'Ropes 1', '[]', '{}', 3, 'rope')`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('L13', 'w1', 'turf', ${NOW}), ('L12', 'w2', 'turf', ${NOW})`);
  f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, live_set_id, created_at) values
    ('s13', 'sst', 'w1', 'Today', ${NOW}, 'current', 'L13', ${NOW}),
    ('s12', 'sst', 'w2', 'Today', ${NOW}, 'current', 'L12', ${NOW}),
    ('s11', 'sst', 'w3', 'Last week', ${NOW - 7 * DAY}, 'current', null, ${NOW}),
    ('sR', 'sst', 'w4', 'Today', ${NOW}, 'current', null, ${NOW})`);
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature)
    values ('live13', 'L13', 'c13', 0, 10, 0, 'V4', 4, '#888888', '#888888', '["holds-crimp"]', 0),
           ('live12', 'L12', 'x12', 0, 220, 0, 'V2', 2, '#888888', '#888888', '[]', 0)`);
  f.db.exec(`insert into setter_climbs (id, set_id, wall_id, grade, status, setter_ids_json, tags_json, notes, pin_x, pin_y, live_climb_id, version, created_at, updated_at)
    values ('c13', 's13', 'w1', 4, 5, '["jul","zm"]', '["holds-crimp"]', 'by the arete', 10, 0, 'live13', 3, ${NOW}, ${NOW})`);
});

const climb = async (id = 'c13'): Promise<SetterClimb> => (await f.call('GET', `/api/setter/climbs/${id}`, undefined, cookie)).json();
const edit = (c: SetterClimb, change: Partial<ClimbEdit>): ClimbEdit => ({
  version: c.version, colorId: c.colorId, grade: c.grade, status: c.status, setterIds: c.setterIds, tags: c.tags,
  risk: c.risk, intensity: c.intensity, complexity: c.complexity, notes: c.notes, name: c.name, gem: c.gem,
  benchmark: c.benchmark, points: c.points, pin: c.pin, dateSet: c.dateSet, ...change,
});
const save = async (id: string, e: ClimbEdit) => f.call('PUT', `/api/setter/climbs/${id}`, e, cookie);
const row = (id = 'c13') => f.db.prepare('select set_id, wall_id, pin_x, pin_y, stretch, pos, claimed_by, anchor, version from setter_climbs where id = ?').get(id);
const liveRow = (id = 'live13') => f.db.prepare('select set_id, pin_x, pin_y, spatial_index from climbs where id = ?').get(id);

describe('walls a climb can move to', () => {
  it('lists the other walls set the same day, of the same kind', async () => {
    const res = await f.call('GET', '/api/setter/climbs/c13/walls', undefined, cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ walls: [{ id: 'w2', name: 'Hummingbird 12' }], logged: false });
  });

  it('lists planned walls for a climb in a planned set, and current ones for a current set', async () => {
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values
      ('p13', 'sst', 'w1', 'Plan', ${NOW + DAY}, 'pending', ${NOW}), ('p11', 'sst', 'w3', 'Plan', ${NOW + DAY}, 'pending', ${NOW})`);
    f.db.exec(`insert into setter_climbs (id, set_id, wall_id, grade, status, created_at, updated_at) values ('pc', 'p13', 'w1', 3, 1, ${NOW}, ${NOW})`);
    expect((await (await f.call('GET', '/api/setter/climbs/pc/walls', undefined, cookie)).json()).walls).toEqual([{ id: 'w3', name: 'Hummingbird 11' }]);
    expect((await (await f.call('GET', '/api/setter/climbs/c13/walls', undefined, cookie)).json()).walls).toEqual([{ id: 'w2', name: 'Hummingbird 12' }]);
  });

  it('is for staff only', async () => {
    const s = await f.signIn('stranger');
    expect((await f.call('GET', '/api/setter/climbs/c13/walls', undefined, s.cookie)).status).toBe(403);
  });
});

describe('moving a climb', () => {
  it('moves from Hummingbird 13 to 12, keeping setters, status and tags, and clears its spot', async () => {
    const c = await climb();
    const res = await save('c13', edit(c, { wallId: 'w2' }));
    expect(res.status).toBe(200);
    const moved = (await res.json()) as SetterClimb;
    expect(moved).toMatchObject({ wallId: 'w2', setId: 's12', pin: null, setterIds: ['jul', 'zm'], status: 5, tags: ['holds-crimp'], notes: 'by the arete', grade: 4, version: 4 });
    expect(row()).toMatchObject({ set_id: 's12', wall_id: 'w2', pin_x: null, pin_y: null, stretch: null, pos: null, claimed_by: null });
  });

  it('takes its live climb to the new wall’s live set, at the wall’s label until it is placed again', async () => {
    const c = await climb();
    await save('c13', edit(c, { wallId: 'w2' }));
    expect(liveRow()).toEqual({ set_id: 'L12', pin_x: 250, pin_y: 5, spatial_index: 1 });
    // The wall read of 12 shows it; 13's no longer does.
    const w12 = await (await f.call('GET', '/api/setter/walls/w2', undefined, cookie)).json();
    expect(w12.current.climbs.map((x: SetterClimb) => x.id)).toContain('c13');
    const w13 = await (await f.call('GET', '/api/setter/walls/w1', undefined, cookie)).json();
    expect(w13.current.climbs.map((x: SetterClimb) => x.id)).not.toContain('c13');
  });

  it('a pin sent with the move is dropped: the spot was on the old wall', async () => {
    const c = await climb();
    const moved = await (await save('c13', edit(c, { wallId: 'w2', pin: [12, 3] }))).json();
    expect(moved.pin).toBeNull();
  });

  it('refuses a stale move and moves nothing', async () => {
    const c = await climb();
    expect((await save('c13', edit(c, { notes: 'someone else' }))).status).toBe(200);
    const stale = await save('c13', edit(c, { wallId: 'w2' }));
    expect(stale.status).toBe(409);
    expect(await stale.json()).toEqual({ error: 'stale' });
    expect(row()).toMatchObject({ set_id: 's13', wall_id: 'w1', pin_x: 10 });
    expect(liveRow()).toMatchObject({ set_id: 'L13', pin_x: 10 });
  });

  it('refuses a wall not set that day, a rope wall, and a wall of another gym', async () => {
    f.db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values ('m', 'memorial', 'Memorial', 'America/Chicago', 0, 0, '{}', '{}')`);
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('mw', 'm', 'Elsewhere', '[]', '{}', 0)`);
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('ms', 'm', 'mw', 'Today', ${NOW}, 'current', ${NOW})`);
    const c = await climb();
    for (const wallId of ['w3', 'w4', 'mw', 'nope']) {
      const res = await save('c13', edit(c, { wallId }));
      expect(res.status, wallId).toBe(409);
      expect(await res.json()).toEqual({ error: 'wall_not_in_day' });
    }
    expect(row()).toMatchObject({ set_id: 's13', version: 3 });
  });

  it('the same wall, or no wall, is an ordinary edit', async () => {
    const c = await climb();
    expect(await (await save('c13', edit(c, { wallId: 'w1', notes: 'x' }))).json()).toMatchObject({ wallId: 'w1', pin: [10, 0], notes: 'x' });
  });

  it('a planned climb leaves its stretch and claim behind, keeping its setters and tags', async () => {
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values
      ('p13', 'sst', 'w1', 'Plan', ${NOW}, 'pending', ${NOW}), ('p12', 'sst', 'w2', 'Plan', ${NOW}, 'pending', ${NOW})`);
    f.db.exec(`insert into setter_stretches (set_id, n, staff_id, claimed_at) values ('p13', 0, 'jul', ${NOW})`);
    f.db.exec(`insert into setter_climbs (id, set_id, wall_id, grade, status, setter_ids_json, tags_json, claimed_by, claimed_at, stretch, pos, created_at, updated_at)
      values ('pc', 'p13', 'w1', 3, 1, '["jul"]', '["holds-sloper"]', 'jul', ${NOW}, 0, 0, ${NOW}, ${NOW})`);
    const c = await climb('pc');
    const res = await save('pc', edit(c, { wallId: 'w2' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ wallId: 'w2', setId: 'p12', setterIds: ['jul'], tags: ['holds-sloper'], claimedBy: null, stretch: null, pos: null });
  });

  it('a climb climbers have logged stays put: their sends are on its wall', async () => {
    const u = await f.signIn('climber');
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
      values ('a1', 'cl1', '${u.id}', 'live13', 'L13', 'w1', 'sst', 'vekt', 'CORE', ${NOW}, ${NOW}, 'verified', 1)`);
    expect(await (await f.call('GET', '/api/setter/climbs/c13/walls', undefined, cookie)).json()).toEqual({ walls: [{ id: 'w2', name: 'Hummingbird 12' }], logged: true });
    const c = await climb();
    const res = await save('c13', edit(c, { wallId: 'w2' }));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'logged' });
    expect(row()).toMatchObject({ set_id: 's13', version: 3 });
    expect(liveRow()).toMatchObject({ set_id: 'L13' });
    // Other edits still go through.
    expect((await save('c13', edit(c, { notes: 'x' }))).status).toBe(200);
  });

  it('a stripped climb can’t be moved', async () => {
    f.db.exec(`update setter_climbs set stripped_at = ${NOW} where id = 'c13'`);
    const c = await climb();
    const res = await save('c13', edit(c, { wallId: 'w2' }));
    expect(res.status).toBe(409);
    expect(row()).toMatchObject({ set_id: 's13' });
  });
});
