// Plan the day: read and save a whole setting day (several walls' planned climbs for one date).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NOW } from './sets-fixture';
import { dayRev, owner, setterFixture, type SetterFixture } from './setter-fixture';

let f: SetterFixture;
let cookie: string;
let orange: string;
let blue: string;

const DATE = '2026-11-18'; // NOW in Chicago

beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
  f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]' where id = 'w1'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature)
    values ('c1', 's1', 'p1', 0, 10, 20, 'V4', 4, '#7f0f7e', '#7f0f7e', '[]', 0)`);
  await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie);
  const add = async (name: string, hex: string) => {
    const list = await (await f.call('POST', '/api/setter/gyms/sst/colors', { name, hex }, cookie)).json();
    return list.find((c: { name: string }) => c.name === name).id as string;
  };
  f.db.exec(`update setter_sets set set_date = ${NOW - 30 * 86_400_000}`); // the adopted set went up a month ago
  orange = await add('Orange', '#fd8c25');
  blue = await add('Blue', '#376bfb');
});

const put = async (walls: { wallId: string; distribution: { colorId: string; counts: Record<string, number> }[] }[], date = DATE, ck = cookie) =>
  f.call('PUT', `/api/setter/gyms/sst/day/${date}`, { rev: await dayRev(f, 'sst', date, ck), walls }, ck);
const get = async (date = DATE) => (await f.call('GET', `/api/setter/gyms/sst/day/${date}`, undefined, cookie)).json();
const A = (counts: Record<string, number>, extra: Record<string, number> = {}) => ({ wallId: 'w1', distribution: [{ colorId: orange, counts }, ...(Object.keys(extra).length ? [{ colorId: blue, counts: extra }] : [])] });
const B = (counts: Record<string, number>) => ({ wallId: 'w2', distribution: [{ colorId: blue, counts }] });
const rowsOf = (wallId: string) =>
  f.db.prepare(`select c.id, c.color_id, c.grade from setter_climbs c join setter_sets s on s.id = c.set_id where s.wall_id = ? and s.status = 'pending' order by c.created_at, c.id`).all(wallId) as { id: string; color_id: string; grade: number }[];

describe('plans two walls', () => {
  it('makes a pending set per wall on the date and warns about the duplicate', async () => {
    const res = await put([A({ '5': 2 }), B({ '3': 1 })]);
    expect(res.status).toBe(200);
    const day = await res.json();
    expect(day.date).toBe(DATE);
    expect(day.walls.map((w: { id: string }) => w.id)).toEqual(['w1', 'w2']);
    expect(day.walls[0].set.status).toBe('pending');
    expect(day.walls[0].set.climbs).toHaveLength(2);
    expect(day.walls[1].set.climbs).toHaveLength(1);
    const dups = day.warnings.filter((w: { kind: string }) => w.kind === 'duplicate');
    expect(dups).toHaveLength(1);
    expect(dups[0].slotIds.sort()).toEqual(day.walls[0].set.climbs.map((c: { id: string }) => c.id).sort());
    expect(dups[0].text).toContain('orange V5');
    // the set is named and dated in the gym's zone: 12:00 Chicago on the day
    const s = f.db.prepare(`select name, set_date from setter_sets where wall_id = 'w1' and status = 'pending'`).get() as { name: string; set_date: number };
    expect(s.name).toBe(`The Arch ${DATE}`);
    expect(new Date(s.set_date).toISOString()).toBe('2026-11-18T18:00:00.000Z');
    expect(await get()).toEqual(day);
  });

  it('sets 12:00 local across daylight saving', async () => {
    const res = await put([A({ '5': 1 })], '2026-07-04');
    expect(res.status).toBe(200);
    const s = f.db.prepare(`select set_date from setter_sets where wall_id = 'w1' and status = 'pending'`).get() as { set_date: number };
    expect(new Date(s.set_date).toISOString()).toBe('2026-07-04T17:00:00.000Z');
  });
});

describe('saving twice', () => {
  it('changes nothing', async () => {
    await put([A({ '5': 2 }), B({ '3': 1 })]);
    const before = [...rowsOf('w1'), ...rowsOf('w2')];
    const day1 = await get();
    const res = await put([A({ '5': 2 }), B({ '3': 1 })]);
    expect(res.status).toBe(200);
    expect([...rowsOf('w1'), ...rowsOf('w2')]).toEqual(before);
    expect(await res.json()).toEqual(day1);
  });
});

describe('counts', () => {
  it('raising adds one, lowering removes the most recently created', async () => {
    await put([A({ '5': 2 })]);
    const [first, second] = rowsOf('w1');
    await put([A({ '5': 3 })]);
    expect(rowsOf('w1')).toHaveLength(3);
    expect(rowsOf('w1').slice(0, 2).map((r) => r.id)).toEqual([first!.id, second!.id]);
    await put([A({ '5': 1 })]);
    expect(rowsOf('w1').map((r) => r.id)).toEqual([first!.id]);
  });
});

describe('created_at ties', () => {
  it('a row added in the same millisecond as the set\'s newest is stamped after it, so lowering removes the added one', async () => {
    const t = vi.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 10, 18, 15));
    try {
      await put([A({ '5': 2 })]);
      await put([A({ '5': 3 })]);
      const stamps = (f.db.prepare(`select c.created_at from setter_climbs c join setter_sets s on s.id = c.set_id where s.wall_id = 'w1' and s.status = 'pending' order by c.created_at, c.id`).all() as { created_at: number }[]).map((r) => r.created_at);
      expect(new Set(stamps).size).toBe(3);
      const [first, second] = rowsOf('w1');
      await put([A({ '5': 2 })]);
      expect(rowsOf('w1').map((r) => r.id)).toEqual([first!.id, second!.id]);
      // filling a set from the wall screen is stamped the same way
      const setId = (f.db.prepare(`select id from setter_sets where wall_id = 'w1' and status = 'pending'`).get() as { id: string }).id;
      await f.call('POST', `/api/setter/sets/${setId}/fill`, { distribution: [{ colorId: orange, counts: { '5': 1 } }] }, cookie);
      const all = (f.db.prepare('select created_at from setter_climbs where set_id = ? order by created_at').all(setId) as { created_at: number }[]).map((r) => r.created_at);
      expect(new Set(all).size).toBe(3);
    } finally {
      t.mockRestore();
    }
  });
});

describe('a taken slot', () => {
  const take = (id: string, staffId: string) => f.db.exec(`update setter_climbs set claimed_by = '${staffId}', claimed_at = 1, setter_ids_json = '["${staffId}"]' where id = '${id}'`);
  let pat: string;
  beforeEach(() => {
    f.addStaff('pat@example.com', 'setter');
    pat = (f.db.prepare(`select id from setter_staff where email = 'pat@example.com'`).get() as { id: string }).id;
  });

  it('blocks the save and nothing is written', async () => {
    await put([A({ '5': 2 }), B({ '3': 1 })]);
    take(rowsOf('w1')[0]!.id, pat);
    const res = await put([A({ '5': 0 }), B({ '3': 2 })]);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'slot_taken', holders: ['pat'] });
    expect(rowsOf('w2')).toHaveLength(1);
    expect(rowsOf('w1')).toHaveLength(2);
  });

  it('lowering by one succeeds and keeps the taken one', async () => {
    await put([A({ '5': 2 })]);
    const [first, second] = rowsOf('w1');
    take(first!.id, pat);
    expect((await put([A({ '5': 1 })])).status).toBe(200);
    expect(rowsOf('w1').map((r) => r.id)).toEqual([first!.id]);
    // and when the taken one is the newest, the free one goes instead
    await put([A({ '5': 2 })]);
    const [, newest] = rowsOf('w1');
    take(newest!.id, pat);
    f.db.exec(`update setter_climbs set claimed_by = null, claimed_at = null, setter_ids_json = '[]' where id = '${first!.id}'`);
    expect((await put([A({ '5': 1 })])).status).toBe(200);
    expect(rowsOf('w1').map((r) => r.id)).toEqual([newest!.id]);
    expect(second!.id).not.toBe(newest!.id);
  });

  it('takes a slot as taken by its claim, not by how far its status got', async () => {
    await put([A({ '5': 1 })]);
    f.db.exec(`update setter_climbs set status = 5 where id = '${rowsOf('w1')[0]!.id}'`);
    expect((await put([A({ '5': 0 })])).status).toBe(200);
    await put([A({ '5': 1 })]);
    f.db.exec(`update setter_climbs set setter_ids_json = '["${pat}"]' where id = '${rowsOf('w1')[0]!.id}'`);
    expect((await put([A({ '5': 0 })])).status).toBe(200); // co-setters alone don't make a slot taken
  });

  it('dropping a wall deletes its set, unless a slot is taken', async () => {
    await put([A({ '5': 2 }), B({ '3': 1 })]);
    const res = await put([A({ '5': 2 })]);
    expect(res.status).toBe(200);
    expect(rowsOf('w2')).toHaveLength(0);
    expect(f.db.prepare(`select count(*) as n from setter_sets where wall_id = 'w2'`).get()).toEqual({ n: 0 });
    expect((await res.json()).walls[1].set).toBeNull();

    await put([A({ '5': 2 }), B({ '3': 1 })]);
    take(rowsOf('w2')[0]!.id, pat);
    const blocked = await put([A({ '5': 2 })]);
    expect(blocked.status).toBe(409);
    expect(await blocked.json()).toEqual({ error: 'slot_taken', holders: ['pat'] });
    expect(rowsOf('w2')).toHaveLength(1);
  });
});

describe('dropping a wall with leftovers', () => {
  it('removes soft-deleted climbs with the set, and stripped ones do not count', async () => {
    await put([A({ '5': 2 }), B({ '3': 1 })]);
    const [gone] = rowsOf('w2');
    f.db.exec(`update setter_climbs set deleted_at = 1 where id = '${gone!.id}'`);
    const [a1] = rowsOf('w1');
    f.db.exec(`update setter_climbs set stripped_at = 1 where id = '${a1!.id}'`);
    expect((await put([A({ '5': 1 })])).status).toBe(200); // the stripped one is not a slot, so the count is already met
    expect(f.db.prepare(`select count(*) as n from setter_climbs where set_id in (select id from setter_sets where wall_id = 'w1')`).get()).toEqual({ n: 3 });
    expect(f.db.prepare(`select count(*) as n from setter_sets where wall_id = 'w2'`).get()).toEqual({ n: 0 });
    expect(f.db.prepare(`select count(*) as n from setter_climbs where wall_id = 'w2'`).get()).toEqual({ n: 0 });
  });

  it('a wall whose only taken slot was stripped, and one whose taken slot was deleted, can be dropped', async () => {
    f.addStaff('pat@example.com', 'setter');
    const pat = (f.db.prepare(`select id from setter_staff where email = 'pat@example.com'`).get() as { id: string }).id;
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('z1', 'sst', 'Slab', '[]', '{}', 2)`);
    await put([A({ '5': 1 }), B({ '3': 2 }), { wallId: 'z1', distribution: [{ colorId: blue, counts: { '2': 1 } }] }]);
    const [stripped] = rowsOf('w2');
    f.db.exec(`update setter_climbs set claimed_by = '${pat}', claimed_at = 1, stripped_at = 1 where id = '${stripped!.id}'`);
    const [deleted] = rowsOf('z1');
    f.db.exec(`update setter_climbs set claimed_by = '${pat}', claimed_at = 1, deleted_at = 1 where id = '${deleted!.id}'`);
    const res = await put([A({ '5': 1 })]);
    expect(res.status).toBe(200);
    for (const wall of ['w2', 'z1']) {
      expect(f.db.prepare(`select count(*) as n from setter_sets where wall_id = ?`).get(wall)).toEqual({ n: 0 });
      expect(f.db.prepare(`select count(*) as n from setter_climbs where wall_id = ?`).get(wall)).toEqual({ n: 0 });
    }
  });
});

describe('a refused save', () => {
  it('leaves another wall on its old date', async () => {
    const next = Date.UTC(2026, 10, 25, 18);
    const made = await (await f.call('POST', '/api/setter/walls/w2/sets', { name: 'Later', setDate: next, distribution: [{ colorId: blue, counts: { '3': 1 } }], setNow: false }, cookie)).json();
    await put([A({ '5': 1 })]);
    f.addStaff('pat@example.com', 'setter');
    const pat = (f.db.prepare(`select id from setter_staff where email = 'pat@example.com'`).get() as { id: string }).id;
    f.db.exec(`update setter_climbs set claimed_by = '${pat}', claimed_at = 1, setter_ids_json = '["${pat}"]' where id = '${rowsOf('w1')[0]!.id}'`);
    expect((await put([A({ '5': 0 }), B({ '3': 1 })])).status).toBe(409);
    expect((f.db.prepare('select set_date from setter_sets where id = ?').get(made.id) as { set_date: number }).set_date).toBe(next);
  });
});

describe('a pending set on another date', () => {
  it('moves here', async () => {
    const next = Date.UTC(2026, 10, 25, 18);
    const made = await (await f.call('POST', '/api/setter/walls/w1/sets', { name: 'Next week', setDate: next, distribution: [{ colorId: orange, counts: { '5': 1 } }], setNow: false }, cookie)).json();
    const other = await get();
    expect(other.walls[0].set).toBeNull();
    expect(other.walls[0].otherPending.setDate).toBe(next);
    expect(other.walls[0].otherPending.climbs).toHaveLength(1);
    const day = await (await put([A({ '5': 2 })])).json();
    expect(day.walls[0].set.id).toBe(made.id);
    expect(day.walls[0].set.climbs).toHaveLength(2);
    expect(day.walls[0].otherPending).toBeNull();
    const s = f.db.prepare('select set_date from setter_sets where id = ?').get(made.id) as { set_date: number };
    expect(new Date(s.set_date).toISOString()).toBe('2026-11-18T18:00:00.000Z');
  });

  it('takes the new day into its name when the name is the one VEKT gave it, and keeps a name a setter typed', async () => {
    // Assignment, 2026-12-16: "Hummingbird 7 2026-12-15" showed under "Today · 16 Dec" after Start the day moved it.
    const next = Date.UTC(2026, 10, 25, 18);
    const auto = await (await f.call('POST', '/api/setter/walls/w1/sets', { name: 'The Arch 2026-11-25', setDate: next, distribution: [{ colorId: orange, counts: { '5': 1 } }], setNow: false }, cookie)).json();
    const typed = await (await f.call('POST', '/api/setter/walls/w2/sets', { name: 'Comp prep', setDate: next, distribution: [{ colorId: blue, counts: { '3': 1 } }], setNow: false }, cookie)).json();
    expect((await put([A({ '5': 1 }), B({ '3': 1 })])).status).toBe(200);
    const nameOf = (id: string) => (f.db.prepare('select name from setter_sets where id = ?').get(id) as { name: string }).name;
    expect(nameOf(auto.id)).toBe(`The Arch ${DATE}`);
    expect(nameOf(typed.id)).toBe('Comp prep');
  });

  it('with a boulder someone holds: a fresh spread that drops it is refused, the plan as it stands moves here and keeps it', async () => {
    // Start the day on staging, 2026-12-16: the picker re-spread a wall planned for another day and lost a held boulder.
    f.addStaff('pat@example.com', 'setter');
    const pat = (f.db.prepare(`select id from setter_staff where email = 'pat@example.com'`).get() as { id: string }).id;
    const next = Date.UTC(2026, 10, 25, 18);
    const made = await (await f.call('POST', '/api/setter/walls/w1/sets', { name: 'Next week', setDate: next, distribution: [{ colorId: orange, counts: { '5': 1 } }], setNow: false }, cookie)).json();
    const held = rowsOf('w1')[0]!.id;
    f.db.exec(`update setter_climbs set claimed_by = '${pat}', claimed_at = 1, setter_ids_json = '["${pat}"]' where id = '${held}'`);
    const respread = await put([{ wallId: 'w1', distribution: [{ colorId: blue, counts: { '3': 1 } }] }]);
    expect(respread.status).toBe(409);
    expect(await respread.json()).toEqual({ error: 'slot_taken', holders: ['pat'] });
    const moved = await put([A({ '5': 1 })]);
    expect(moved.status).toBe(200);
    const day = await moved.json();
    expect(day.walls[0].set.id).toBe(made.id);
    expect(day.walls[0].set.climbs.map((c: { id: string; claimedBy: string | null }) => [c.id, c.claimedBy])).toEqual([[held, pat]]);
  });
});

describe('rev and a wall\'s pending set on another date', () => {
  it('changes when that set is reshaped, so a save from the old rev is stale', async () => {
    const next = Date.UTC(2026, 10, 25, 18);
    const made = await (await f.call('POST', '/api/setter/walls/w1/sets', { name: 'Next week', setDate: next, distribution: [{ colorId: orange, counts: { '5': 1 } }], setNow: false }, cookie)).json();
    const { rev } = await get();
    await f.call('POST', '/api/setter/climbs', { setId: made.id, colorId: blue, grade: 3 }, cookie); // reshaped: one more climb
    expect((await get()).rev).not.toBe(rev);
    const res = await f.call('PUT', `/api/setter/gyms/sst/day/${DATE}`, { rev, walls: [A({ '5': 1 })] }, cookie);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'stale' });
    const again = (await get()).rev;
    f.db.exec(`update setter_climbs set version = version + 1, updated_at = updated_at + 5 where set_id = '${made.id}'`);
    expect((await get()).rev).not.toBe(again);
  });
});

describe('live climbs', () => {
  it('raise no warnings when nothing is planned', async () => {
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('c15', 'sst', 'z15', 'Old', ${NOW - 86_400_000 * 30}, 'current', 0)`);
    f.db.exec(`insert into setter_climbs (id, set_id, wall_id, color_id, grade, status, created_at, updated_at) values ('d2', 'c15', 'z15', '${orange}', 5, 5, 1, 1)`);
    expect((await get()).warnings).toEqual([]);
  });

  beforeEach(() => {
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values
      ('z13', 'sst', 'Zone 13', '[]', '{}', 2), ('z15', 'sst', 'Zone 15', '[]', '{}', 3)`);
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('cur13', 'sst', 'z13', 'Old', ${NOW - 86_400_000 * 30}, 'current', 0)`);
    f.db.exec(`insert into setter_climbs (id, set_id, wall_id, color_id, grade, status, created_at, updated_at) values ('l1', 'cur13', 'z13', '${orange}', 5, 5, 1, 1)`);
  });

  it('count as duplicates on walls not in the day', async () => {
    const day = await (await put([{ wallId: 'z15', distribution: [{ colorId: orange, counts: { '5': 1 } }] }])).json();
    expect(day.walls.find((w: { id: string }) => w.id === 'z13').live).toEqual([{ id: 'l1', colorId: orange, grade: 5 }]);
    const dups = day.warnings.filter((w: { kind: string }) => w.kind === 'duplicate');
    expect(dups).toHaveLength(1);
    expect(dups[0].slotIds).toContain('l1');
    expect(dups[0].text).toContain('Comp Wall 13');
    expect(dups[0].text).toContain('Comp Wall 15');
  });

  it('are ignored on a wall that is being reset', async () => {
    const day = await (
      await put([{ wallId: 'z15', distribution: [{ colorId: orange, counts: { '5': 1 } }] }, { wallId: 'z13', distribution: [{ colorId: blue, counts: { '2': 1 } }] }])
    ).json();
    expect(day.warnings.filter((w: { kind: string }) => w.kind === 'duplicate')).toEqual([]);
  });
});

describe('rev', () => {
  it('changes when a colour, a clash pair, a wall\'s stretch size or a staff name changes', async () => {
    await put([A({ '5': 1 }), B({ '3': 1 })]);
    const revs = [(await get()).rev];
    const step = async () => revs.push((await get()).rev);
    await f.call('PUT', `/api/setter/gyms/sst/colors/${orange}`, { name: 'Tangerine', hex: '#fd8c25' }, cookie);
    await step();
    await f.call('PUT', `/api/setter/gyms/sst/colors/${orange}`, { name: 'Tangerine', hex: '#fd8c25', family: 'cool' }, cookie);
    await step();
    await f.call('POST', '/api/setter/gyms/sst/clashes', { a: orange, b: blue }, cookie);
    await step();
    await f.call('PUT', '/api/setter/walls/w2/settings', { rotationWeeks: null, stretchSize: 5 }, cookie);
    await step();
    f.db.exec(`update setter_staff set name = 'Boss' where email = (select email from user where name = 'owner')`);
    await step();
    for (let i = 1; i < revs.length; i++) expect(revs[i], `step ${i}`).not.toBe(revs[i - 1]);
  });
});

describe('rev stability', () => {
  it('lists staff and colours with the same name in id order, whatever order they were added in', async () => {
    f.db.exec(`insert into setter_staff (id, gym_id, email, name, role, added_at) values ('zz', 'sst', 'z@x.com', 'Twin', 'setter', 0), ('aa', 'sst', 'a@x.com', 'Twin', 'setter', 0)`);
    f.db.exec(`insert into setter_colors (id, gym_id, name, hex, sort, family) values ('zc', 'sst', 'Twin', '#111111', 9, 'neutral'), ('ac', 'sst', 'Twin', '#222222', 9, 'neutral')`);
    const day = await get();
    expect(day.staff.filter((p: { name: string }) => p.name === 'Twin').map((p: { id: string }) => p.id)).toEqual(['aa', 'zz']);
    expect(day.colors.filter((c: { name: string }) => c.name === 'Twin').map((c: { id: string }) => c.id)).toEqual(['ac', 'zc']);
  });

  it('changes when a live climb on a wall with nothing on the date changes colour or grade (the duplicate check reads them)', async () => {
    f.db.exec(`update setter_sets set set_date = ${NOW - 30 * 86_400_000}`);
    const before = (await get()).rev;
    f.db.exec(`update setter_climbs set grade = 7 where set_id in (select id from setter_sets where status = 'current')`); // no version bump
    const graded = (await get()).rev;
    expect(graded).not.toBe(before);
    f.db.exec(`update setter_climbs set color_id = '${blue}' where set_id in (select id from setter_sets where status = 'current')`);
    expect((await get()).rev).not.toBe(graded);
  });
});

describe('maxGrade', () => {
  it('is 10, or the highest active colour end, planned or live grade in the gym, capped at 17', async () => {
    expect((await get()).maxGrade).toBe(10);
    await f.call('PUT', `/api/setter/gyms/sst/colors/${blue}`, { name: 'Blue', hex: '#376bfb', gradeEnd: 12 }, cookie);
    expect((await get()).maxGrade).toBe(12);
    f.db.exec(`insert into setter_colors (id, gym_id, name, hex, sort, grade_end, retired_at) values ('old', 'sst', 'Old', '#000001', 9, 16, 1)`);
    expect((await get()).maxGrade).toBe(12); // a retired colour doesn't count
    await put([A({ '13': 1 })], '2026-12-01'); // planned on another day still counts
    expect((await get()).maxGrade).toBe(13);
    f.db.exec(`update climbs set grade_numeric = 15 where id = 'c1'`); // the live climb on the map
    expect((await get()).maxGrade).toBe(15);
    f.db.exec(`update climbs set grade_numeric = 22 where id = 'c1'`);
    expect((await get()).maxGrade).toBe(17);
  });
});

describe('reading the day', () => {
  it('reads every wall\'s settings in one query', async () => {
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('z1', 'sst', 'Slab', '[]', '{}', 2), ('z2', 'sst', 'Roof', '[]', '{}', 3)`);
    await f.call('PUT', '/api/setter/walls/z1/settings', { rotationWeeks: null, stretchSize: 6 }, cookie);
    const prepare = f.env.DB.prepare.bind(f.env.DB);
    const seen: string[] = [];
    f.env.DB.prepare = ((sql: string) => (seen.push(sql), prepare(sql))) as typeof f.env.DB.prepare;
    const day = await get();
    expect(day.walls.map((w: { id: string; stretchSize: number }) => [w.id, w.stretchSize])).toEqual([['w1', 4], ['w2', 4], ['z1', 6], ['z2', 4]]);
    // two reads for four walls, never one per wall: the wall list (label, retired) and the settings
    expect(seen.filter((s) => /\bsetter_walls\b/.test(s))).toHaveLength(2);
  });
});

describe('wall labels and retired walls (track A)', () => {
  it('the day and What\u2019s due show a wall\u2019s label and leave out a retired wall', async () => {
    f.db.exec(`insert into setter_walls (wall_id, label) values ('w1', 'The Cave') on conflict(wall_id) do update set label = excluded.label`);
    f.db.exec(`insert into setter_walls (wall_id, retired_at) values ('w2', 1) on conflict(wall_id) do update set retired_at = excluded.retired_at`);
    const day = await get();
    expect(day.walls.map((w: { id: string; name: string }) => [w.id, w.name])).toEqual([['w1', 'The Cave']]);
    const due = await (await f.call('GET', '/api/setter/gyms/sst/due', undefined, cookie)).json();
    const walls = JSON.stringify(due);
    expect(walls).toContain('The Cave');
    expect(walls).not.toContain('"w2"');
  });
});

describe('who may save', () => {
  it('needs a gym run by VEKT', async () => {
    f.db.exec('update setter_gyms set run_by_vekt = 0');
    const res = await put([A({ '5': 1 })]);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'not_run_by_vekt' });
  });

  it('refuses someone who is not staff, for read and save', async () => {
    const s = await f.signIn('nobody');
    expect((await put([A({ '5': 1 })], DATE, s.cookie)).status).toBe(403);
    expect((await f.call('GET', `/api/setter/gyms/sst/day/${DATE}`, undefined, s.cookie)).status).toBe(403);
  });

  it('refuses a colour from another gym and a bad date', async () => {
    const res = await put([{ wallId: 'w1', distribution: [{ colorId: 'nope', counts: { '5': 1 } }] }]);
    expect(res.status).toBe(400);
    expect((await put([A({ '5': 1 })], 'tomorrow')).status).toBe(400);
    expect((await put([A({ '5': 1 })], '2026-13-45')).status).toBe(400);
    expect((await f.call('GET', '/api/setter/gyms/sst/day/2026-13-45', undefined, cookie)).status).toBe(400);
  });
});

describe('slots without a colour', () => {
  it('a count change never removes them', async () => {
    await put([A({ '5': 2 })]);
    const setId = (f.db.prepare(`select id from setter_sets where wall_id = 'w1' and status = 'pending'`).get() as { id: string }).id;
    f.db.prepare(`insert into setter_climbs (id, set_id, wall_id, color_id, grade, status, created_at, updated_at) values ('blank', ?, 'w1', null, null, 1, 1, 1)`).run(setId);
    expect((await put([A({ '5': 1 })])).status).toBe(200);
    expect(rowsOf('w1').map((r) => r.id)).toContain('blank');
    expect(rowsOf('w1')).toHaveLength(2);
    expect((await put([A({ '5': 0 })])).status).toBe(200); // lowering to zero keeps the pending set and its blank slot
    expect(rowsOf('w1').map((r) => r.id)).toEqual(['blank']);
  });
});

describe('a slot taken between the read and the write', () => {
  it('survives the delete, and the answer shows it', async () => {
    await put([A({ '5': 3 })]);
    const [a, b, c3] = rowsOf('w1');
    f.addStaff('pat@example.com', 'setter');
    const pat = (f.db.prepare(`select id from setter_staff where email = 'pat@example.com'`).get() as { id: string }).id;
    // The two newest slots are the ones the plan removes; pat takes the newest after the plan was read and before the batch runs.
    const batch = f.env.DB.batch.bind(f.env.DB);
    f.env.DB.batch = (async (statements: D1PreparedStatement[]) => {
      f.db.exec(`update setter_climbs set claimed_by = '${pat}', claimed_at = 1 where id = '${c3!.id}'`);
      return batch(statements);
    }) as typeof f.env.DB.batch;
    const res = await put([A({ '5': 1 })]);
    expect(res.status).toBe(200);
    expect(rowsOf('w1').map((r) => r.id)).toEqual([a!.id, c3!.id]);
    expect(b!.id).not.toBe(c3!.id);
    const d = await res.json();
    expect(d.walls[0].set.climbs.map((x: { id: string }) => x.id)).toEqual([a!.id, c3!.id]);
    expect(d.walls[0].set.climbs[1].claimedBy).toBe(pat);
  });

  it('a set published in between is never edited, moved or deleted by the save', async () => {
    await put([A({ '5': 2 }), B({ '3': 1 })]);
    const later = Date.UTC(2026, 10, 25, 18);
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('z1', 'sst', 'Slab', '[]', '{}', 2)`);
    const moved = await (await f.call('POST', '/api/setter/walls/z1/sets', { name: 'Later', setDate: later, distribution: [{ colorId: blue, counts: { '2': 1 } }], setNow: false }, cookie)).json();
    const setOf = (wall: string) => (f.db.prepare(`select id from setter_sets where wall_id = ? and status = 'pending'`).get(wall) as { id: string }).id;
    const [s1, s2] = [setOf('w1'), setOf('w2')];
    const count = (setId: string) => (f.db.prepare('select count(*) as n from setter_climbs where set_id = ?').get(setId) as { n: number }).n;
    const batch = f.env.DB.batch.bind(f.env.DB);
    f.env.DB.batch = (async (statements: D1PreparedStatement[]) => {
      f.db.exec(`update setter_sets set status = 'current' where id in ('${s1}', '${s2}', '${moved.id}')`);
      return batch(statements);
    }) as typeof f.env.DB.batch;
    // w1 lowers (a delete), z1 moves here and raises (a move and an insert), w2 is dropped (the set's deletes)
    expect((await put([A({ '5': 1 }), { wallId: 'z1', distribution: [{ colorId: blue, counts: { '2': 3 } }] }])).status).toBe(200);
    expect([count(s1), count(s2), count(moved.id)]).toEqual([2, 1, 1]);
    expect((f.db.prepare('select set_date from setter_sets where id = ?').get(moved.id) as { set_date: number }).set_date).toBe(later);
    expect(f.db.prepare('select count(*) as n from setter_sets where id = ?').get(s2)).toEqual({ n: 1 });
  });

  it('a save made from an old rev is refused and writes nothing; the current rev saves', async () => {
    await put([A({ '5': 1 })]);
    const { rev } = await get();
    await put([A({ '5': 2 })]); // someone else's save
    const before = rowsOf('w1');
    const res = await f.call('PUT', `/api/setter/gyms/sst/day/${DATE}`, { rev, walls: [A({ '5': 3 })] }, cookie);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'stale' });
    expect(rowsOf('w1')).toEqual(before);
    const now = (await get()).rev;
    expect((await f.call('PUT', `/api/setter/gyms/sst/day/${DATE}`, { rev: now, walls: [A({ '5': 3 })] }, cookie)).status).toBe(200);
    expect(rowsOf('w1')).toHaveLength(3);
  });

  it('a save with no rev is refused and writes nothing', async () => {
    await put([A({ '5': 1 })]);
    const before = rowsOf('w1');
    const res = await f.call('PUT', `/api/setter/gyms/sst/day/${DATE}`, { walls: [A({ '5': 3 })] }, cookie);
    expect(res.status).toBe(400);
    expect(rowsOf('w1')).toEqual(before);
  });

  it('a pending set made for a wall meanwhile answers pending_exists and nothing is written', async () => {
    await put([A({ '5': 1 })]);
    const before = rowsOf('w1');
    const batch = f.env.DB.batch.bind(f.env.DB);
    f.env.DB.batch = (async (statements: D1PreparedStatement[]) => {
      f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('race', 'sst', 'w2', 'Race', ${NOW}, 'pending', 0)`);
      return batch(statements);
    }) as typeof f.env.DB.batch;
    const res = await put([A({ '5': 2 }), B({ '3': 1 })]);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'pending_exists', wall: (await get()).walls[1].name });
    expect(rowsOf('w1')).toEqual(before);
    expect(f.db.prepare(`select id from setter_sets where wall_id = 'w2'`).all()).toEqual([{ id: 'race' }]);
  });

  it('a wall dropped from the plan keeps its set when a slot was taken meanwhile', async () => {
    await put([A({ '5': 1 }), B({ '3': 2 })]);
    f.addStaff('pat@example.com', 'setter');
    const pat = (f.db.prepare(`select id from setter_staff where email = 'pat@example.com'`).get() as { id: string }).id;
    const [taken] = rowsOf('w2');
    const batch = f.env.DB.batch.bind(f.env.DB);
    f.env.DB.batch = (async (statements: D1PreparedStatement[]) => {
      f.db.exec(`update setter_climbs set claimed_by = '${pat}', claimed_at = 1 where id = '${taken!.id}'`);
      return batch(statements);
    }) as typeof f.env.DB.batch;
    const res = await put([A({ '5': 1 })]);
    expect(res.status).toBe(200);
    expect(rowsOf('w2').map((r) => r.id)).toContain(taken!.id);
    expect((await res.json()).walls[1].set).not.toBeNull();
  });

  it('keeps the stripped and deleted rows of a set that survives', async () => {
    await put([A({ '5': 1 }), B({ '3': 3 })]);
    f.addStaff('pat@example.com', 'setter');
    const pat = (f.db.prepare(`select id from setter_staff where email = 'pat@example.com'`).get() as { id: string }).id;
    const [taken, stripped, deleted] = rowsOf('w2');
    f.db.exec(`update setter_climbs set stripped_at = 5 where id = '${stripped!.id}'`);
    f.db.exec(`update setter_climbs set deleted_at = 5 where id = '${deleted!.id}'`);
    const batch = f.env.DB.batch.bind(f.env.DB);
    f.env.DB.batch = (async (statements: D1PreparedStatement[]) => {
      f.db.exec(`update setter_climbs set claimed_by = '${pat}', claimed_at = 1 where id = '${taken!.id}'`);
      return batch(statements);
    }) as typeof f.env.DB.batch;
    expect((await put([A({ '5': 1 })])).status).toBe(200);
    const left = (f.db.prepare(`select c.id from setter_climbs c join setter_sets s on s.id = c.set_id where s.wall_id = 'w2'`).all() as { id: string }[]).map((r) => r.id).sort();
    expect(left).toEqual([taken!.id, stripped!.id, deleted!.id].sort());
  });
});

describe('rev and a set moved or renamed', () => {
  it('moving a pending set to another date changes the day rev for both dates; a rename changes it too', async () => {
    const next = '2026-11-25';
    const made = await (await f.call('POST', '/api/setter/walls/w1/sets', { name: 'Move me', setDate: Date.UTC(2026, 10, 25, 18), distribution: [{ colorId: orange, counts: { '5': 1 } }], setNow: false }, cookie)).json();
    const [a, b] = [(await get(DATE)).rev, (await get(next)).rev];
    expect((await f.call('PUT', `/api/setter/sets/${made.id}`, { name: 'Move me', notes: null, setDate: DATE }, cookie)).status).toBe(200);
    const [a2, b2] = [(await get(DATE)).rev, (await get(next)).rev];
    expect(a2).not.toBe(a);
    expect(b2).not.toBe(b);
    await f.call('PUT', `/api/setter/sets/${made.id}`, { name: 'Renamed', notes: null }, cookie);
    expect((await get(DATE)).rev).not.toBe(a2);
  });
});
