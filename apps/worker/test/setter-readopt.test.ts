// Taking a gym over from Plastic a second time: it was run in VEKT, followed Plastic for a while, and is switched back.
import { beforeEach, describe, expect, it } from 'vitest';
import { DAY, NOW } from './sets-fixture';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';
import { adoptGym } from '../src/setter/adopt';

let f: SetterFixture;
let cookie: string;

const adopt = async () => expect((await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie)).status).toBe(200);
const followPlastic = () => f.db.exec('update setter_gyms set run_by_vekt = 0');
const climb = (id: string, set: string, i: number, grade: number, hex: string) =>
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, set_at, style_tags_json, is_feature)
    values ('${id}', '${set}', 'p${id}', ${i}, ${i * 10}, 0, 'V${grade}', ${grade}, '${hex}', '${hex}', ${NOW}, '[]', 0)`);
const rows = (sql: string) => f.db.prepare(sql).all() as Record<string, unknown>[];
const standing = (live: string) => rows(`select * from setter_climbs where live_climb_id = '${live}' and deleted_at is null and stripped_at is null`);
const current = () => rows("select wall_id, live_set_id from setter_sets where status = 'current' order by wall_id");

beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 30 * DAY}), ('s2', 'w2', 'turf', ${NOW - 30 * DAY})`);
  climb('a', 's1', 0, 4, '#7f0f7e');
  climb('b', 's1', 1, 2, '#389867');
  climb('c', 's1', 2, 6, '#7f0f7e');
  climb('d', 's2', 0, 1, '#7f0f7e');
  await adopt();
});

describe('adopting a second time', () => {
  it('with nothing changed, adds nothing', async () => {
    const before = [rows('select id, live_set_id, status from setter_sets order by id'), rows('select id, live_climb_id, color_id, grade, version from setter_climbs order by id'), rows('select id from setter_colors')];
    followPlastic();
    await adopt();
    expect([rows('select id, live_set_id, status from setter_sets order by id'), rows('select id, live_climb_id, color_id, grade, version from setter_climbs order by id'), rows('select id from setter_colors')]).toEqual(before);
  });

  it('catches the setter side up with what Plastic changed, and keeps what setters wrote', async () => {
    f.db.exec(`update setter_climbs set notes = 'Heel on the arete', setter_ids_json = '["jul"]', tags_json = '["holds-crimp"]' where live_climb_id = 'a'`);
    followPlastic();
    // the sync: a is regraded, recoloured and moved, b comes down, e goes up, c stays; wall 2 is reset
    f.db.exec(`update climbs set grade_label = 'V5', grade_numeric = 5, hold_color = '#389867', hold_color2 = '#389867', pin_x = 77 where id = 'a'`);
    f.db.exec(`update climbs set removed_at = ${NOW + 5} where id = 'b'`);
    climb('e', 's1', 3, 8, '#fd9827');
    f.db.exec(`update sets set status = 'archived', ended_at = ${NOW + 7} where id = 's2'`);
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s3', 'w2', 'fresh', ${NOW + 7})`);
    climb('g', 's3', 0, 3, '#7f0f7e');
    await adopt();

    expect(current()).toEqual([{ wall_id: 'w1', live_set_id: 's1' }, { wall_id: 'w2', live_set_id: 's3' }]);
    expect(rows("select ended_at from setter_sets where live_set_id = 's2'")).toEqual([{ ended_at: NOW + 7 }]);
    for (const id of ['a', 'c', 'e', 'g']) expect(standing(id)).toHaveLength(1);
    const green = (f.db.prepare("select id from setter_colors where hex = '#389867'").get() as { id: string }).id;
    expect(standing('a')[0]).toMatchObject({ grade: 5, color_id: green, pin_x: 77, notes: 'Heel on the arete', setter_ids_json: '["jul"]', tags_json: '["holds-crimp"]', version: 2 });
    expect(rows("select stripped_at from setter_climbs where live_climb_id = 'b'")).toEqual([{ stripped_at: NOW + 5 }]);
    const wall = await (await f.call('GET', '/api/setter/walls/w1', undefined, cookie)).json();
    expect(wall.current.climbs.filter((c: { stripped: boolean }) => !c.stripped)).toHaveLength(3);
  });

  it('two adopts at once make one copy of each set and climb, and the second one says so', async () => {
    followPlastic();
    f.db.exec(`update sets set status = 'archived', ended_at = ${NOW + 7} where id = 's2'`);
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s3', 'w2', 'fresh', ${NOW + 7})`);
    climb('g', 's3', 0, 3, '#7f0f7e');
    // Both requests finish their reads before either writes: each batch waits until the other has reached it.
    const db = f.env.DB;
    let reached = 0;
    let go!: () => void;
    const both = new Promise<void>((resolve) => (go = resolve));
    const racing = Object.assign({}, db, {
      batch: async (s: D1PreparedStatement[]) => {
        if (++reached === 2) go();
        await both;
        return db.batch(s);
      },
    }) as D1Database;
    const done = await Promise.all([adoptGym(racing, 'sst', 'u', NOW + 8), adoptGym(racing, 'sst', 'u', NOW + 8)]);
    expect(done.sort()).toEqual([false, true]);
    expect(rows("select id from setter_sets where live_set_id = 's3'")).toHaveLength(1);
    expect(standing('g')).toHaveLength(1);
  });

  it('a wall Plastic stripped bare has no current set', async () => {
    followPlastic();
    f.db.exec(`update sets set status = 'archived', ended_at = ${NOW + 7} where id = 's2'`);
    await adopt();
    expect(current()).toEqual([{ wall_id: 'w1', live_set_id: 's1' }]);
  });

  it('a climb stripped in VEKT and put back while on Plastic stands again', async () => {
    f.db.exec(`update setter_climbs set stripped_at = 5 where live_climb_id = 'b'`);
    f.db.exec(`update setter_sets set status = 'past', ended_at = 5 where live_set_id = 's1'`);
    followPlastic();
    await adopt();
    expect(current()).toHaveLength(2);
    expect(standing('b')).toHaveLength(1);
    expect(rows('select id from setter_climbs')).toHaveLength(4);
  });

  it('keeps a grade and a colour the climber map cannot hold, and leaves a planned set planned', async () => {
    f.db.exec(`update climbs set grade_label = '5.10a', grade_numeric = null, hold_color = '#888888', hold_color2 = '#888888' where id = 'c'`);
    f.db.exec(`update setter_climbs set grade = 9, color_id = null where live_climb_id = 'c'`);
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('plan', 'sst', 'w1', 'Next', ${NOW}, 'pending', 0)`);
    followPlastic();
    await adopt();
    expect(standing('c')[0]).toMatchObject({ grade: 9, color_id: null, version: 1 });
    expect(rows("select hex from setter_colors where hex = '#888888'")).toEqual([]);
    expect(rows("select status from setter_sets where id = 'plan'")).toEqual([{ status: 'pending' }]);
  });
});
