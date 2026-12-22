// GET /api/setter/gyms/:slug/floor: each wall's climbs carry what the map filter narrows by.
import { beforeEach, describe, expect, it } from 'vitest';
import { SetterFloorSchema, SetterWallSchema } from '@vekt/shared';
import { DAY, NOW } from './sets-fixture';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

let f: SetterFixture;
let cookie: string;

beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 70 * DAY})`);
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, set_at, style_tags_json, is_feature) values
    ('c1', 's1', 'p1', 0, 10, 20, 'V4', 4, '#7f0f7e', '#7f0f7e', ${NOW - 70 * DAY}, '["holds-crimp"]', 0),
    ('c2', 's1', 'p2', 1, 30, 40, 'V?', null, '#7f0f7e', '#7f0f7e', ${NOW - 70 * DAY}, '[]', 0)`);
  expect((await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie)).status).toBe(200);
});

describe('floor', () => {
  it("gives each climb its date set, setters, tags, gem and benchmark", async () => {
    f.db.exec(`update setter_climbs set gem = 1, setter_ids_json = '["st1"]' where live_climb_id = 'c1'`);
    f.db.exec(`update setter_climbs set benchmark = 1 where live_climb_id = 'c2'`);
    const floor = await (await f.call('GET', '/api/setter/gyms/sst/floor', undefined, cookie)).json();
    const arch = floor.walls.find((w: { id: string }) => w.id === 'w1');
    const byGrade = (g: number | null) => arch.climbs.find((c: { grade: number | null }) => c.grade === g);
    expect(byGrade(4)).toMatchObject({ dateSet: NOW - 70 * DAY, setterIds: ['st1'], tags: ['holds-crimp'], gem: true, benchmark: false });
    expect(byGrade(null)).toMatchObject({ setterIds: [], tags: [], gem: false, benchmark: true });
  });

  it('leaves stripped climbs off', async () => {
    f.db.exec(`update setter_climbs set stripped_at = ${NOW} where live_climb_id = 'c2'`);
    const floor = await (await f.call('GET', '/api/setter/gyms/sst/floor', undefined, cookie)).json();
    expect(floor.walls.find((w: { id: string }) => w.id === 'w1').climbs).toHaveLength(1);
  });

  it('answers 204 to the rev it last gave until something on the map changes', async () => {
    const { rev } = await (await f.call('GET', '/api/setter/gyms/sst/floor', undefined, cookie)).json();
    const again = () => f.call('GET', `/api/setter/gyms/sst/floor?rev=${encodeURIComponent(rev)}`, undefined, cookie);
    expect((await again()).status).toBe(204);
    f.db.exec(`update setter_climbs set grade = 6 where live_climb_id = 'c1'`);
    expect((await again()).status).toBe(200);
  });
});

// Plastic sends a bare number for some single-tag climbs, and five were stored that way.
describe('a tag stored as a bare number', () => {
  it('is adopted as a list, and the map and wall answers parse', async () => {
    f.db.exec(`update setter_gyms set run_by_vekt = 0; delete from setter_climbs; delete from setter_sets; update climbs set style_tags_json = '254' where id = 'c1'`);
    expect((await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie)).status).toBe(200);
    expect(f.db.prepare("select tags_json from setter_climbs where live_climb_id = 'c1'").get()).toEqual({ tags_json: '["254"]' });
  });

  it('already copied into a setter climb does not stop the map or the wall from loading', async () => {
    f.db.exec(`update setter_climbs set tags_json = '254' where live_climb_id = 'c1'`);
    const floor = SetterFloorSchema.parse(await (await f.call('GET', '/api/setter/gyms/sst/floor', undefined, cookie)).json());
    expect(floor.walls.find((w) => w.id === 'w1')!.climbs.map((c) => c.tags)).toEqual([['254'], []]);
    const wall = SetterWallSchema.parse(await (await f.call('GET', '/api/setter/walls/w1', undefined, cookie)).json());
    expect(wall.current!.climbs.map((c) => c.tags)).toEqual([['254'], []]);
  });
});
