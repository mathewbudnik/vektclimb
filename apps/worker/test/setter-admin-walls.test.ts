// Gym admin, walls: names, order, retire and restore, delete, create from a tapped line; who may do each.
import { beforeEach, describe, expect, it } from 'vitest';
import { NOW, addMemorial } from './sets-fixture';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

let f: SetterFixture;
let cookie: string;

beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
  f.db.exec(`insert into regions (id, gym_id, name, wall_ids_json, override) values ('r1', 'sst', 'The Arch', '["w1"]', 0)`);
  f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]', region_id = 'r1' where id = 'w1'`);
  f.db.exec(`update walls set polyline_json = '[[500,400],[600,400]]' where id = 'w2'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature) values
    ('c1', 's1', 'p1', 0, 10, 0, 'V4', 4, '#7f0f7e', '#7f0f7e', '[]', 0),
    ('c2', 's1', 'p2', 1, 30, 0, 'V2', 2, '#389867', '#389867', '[]', 0)`);
  await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie);
});

const admin = async () => (await f.call('GET', '/api/setter/gyms/sst/admin/walls', undefined, cookie)).json();
const climbRows = () => (f.db.prepare('select count(*) as n from climbs').get() as { n: number }).n;
const mapWall = async (id: string) => {
  const g = await (await f.call('GET', '/api/gyms/sst')).json();
  return { wall: g.walls.find((w: { id: string }) => w.id === id), climbs: g.climbs.filter((c: { wallId: string }) => c.wallId === id) };
};

describe('walls list', () => {
  it('lists every wall with its facts', async () => {
    const a = await admin();
    expect(a.runByVekt).toBe(true);
    expect(a.walls).toEqual([
      expect.objectContaining({ id: 'w1', name: 'The Arch', label: null, shown: 'The Arch', order: 0, retiredAt: null, everSet: true, climbsUp: 2, pending: false }),
      expect.objectContaining({ id: 'w2', name: 'Cave', everSet: false, climbsUp: 0 }),
    ]);
  });
});

describe('rename', () => {
  it('stores a label, leaves walls.name alone, and every staff member can read it', async () => {
    const res = await f.call('PUT', '/api/setter/walls/w1/label', { label: 'Big Arch' }, cookie);
    expect(await res.json()).toEqual({ ok: true, label: 'Big Arch' });
    expect(f.db.prepare("select name from walls where id = 'w1'").get()).toEqual({ name: 'The Arch' });
    const s = await f.signIn('sam');
    f.addStaff(s.email, 'setter');
    expect(await (await f.call('GET', '/api/setter/gyms/sst/wall-labels', undefined, s.cookie)).json()).toEqual({ 'The Arch': 'Big Arch' });
    expect((await admin()).walls[0]).toMatchObject({ label: 'Big Arch', shown: 'Big Arch' });
  });

  it('clears a label, and a label equal to the usual name is none', async () => {
    await f.call('PUT', '/api/setter/walls/w1/label', { label: 'Big Arch' }, cookie);
    expect(await (await f.call('PUT', '/api/setter/walls/w1/label', { label: 'The Arch' }, cookie)).json()).toEqual({ ok: true, label: null });
    expect(await (await f.call('GET', '/api/setter/gyms/sst/wall-labels', undefined, cookie)).json()).toEqual({});
  });
});

describe('reorder', () => {
  it('writes display_order in the order given', async () => {
    expect((await f.call('PUT', '/api/setter/gyms/sst/admin/walls/order', { ids: ['w2', 'w1'] }, cookie)).status).toBe(200);
    expect((await admin()).walls.map((w: { id: string }) => w.id)).toEqual(['w2', 'w1']);
  });

  it('refuses a list that misses a wall or names another gym’s', async () => {
    expect((await f.call('PUT', '/api/setter/gyms/sst/admin/walls/order', { ids: ['w1'] }, cookie)).status).toBe(400);
    expect((await f.call('PUT', '/api/setter/gyms/sst/admin/walls/order', { ids: ['w1', 'nope'] }, cookie)).status).toBe(400);
  });
});

describe('retire', () => {
  it('needs the climb count the admin was shown', async () => {
    const res = await f.call('POST', '/api/setter/walls/w1/retire', { climbs: 5 }, cookie);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'count_changed', count: 2 });
  });

  it('strips and banks the wall, keeps every climbs row, and can be undone', async () => {
    const before = climbRows();
    const res = await f.call('POST', '/api/setter/walls/w1/retire', { climbs: 2 }, cookie);
    expect(await res.json()).toEqual({ ok: true, stripped: 2 });
    expect(climbRows()).toBe(before);
    expect((await mapWall('w1')).climbs).toEqual([]);
    expect(f.db.prepare("select status from sets where id = 's1'").get()).toEqual({ status: 'archived' });
    expect(f.db.prepare("select status from setter_sets where wall_id = 'w1'").all()).toEqual([{ status: 'past' }]);
    expect((await admin()).walls[0].retiredAt).toEqual(expect.any(Number));
    expect((await f.call('POST', '/api/setter/walls/w1/retire', { climbs: 0 }, cookie)).status).toBe(409);
    await f.call('POST', '/api/setter/walls/w1/restore', {}, cookie);
    expect((await admin()).walls[0].retiredAt).toBeNull();
  });

  it('refuses a wall with a plan on it', async () => {
    const color = (f.db.prepare('select id from setter_colors limit 1').get() as { id: string }).id;
    await f.call('POST', '/api/setter/walls/w2/sets', { name: 'Next', setDate: NOW, distribution: [{ colorId: color, counts: { '3': 1 } }], setNow: false }, cookie);
    const res = await f.call('POST', '/api/setter/walls/w2/retire', { climbs: 0 }, cookie);
    expect(await res.json()).toEqual({ error: 'pending_exists' });
  });
});

describe('delete', () => {
  it('refuses a wall that was ever set', async () => {
    expect((await f.call('DELETE', '/api/setter/walls/w1', undefined, cookie)).status).toBe(409);
    expect(f.db.prepare("select id from walls where id = 'w1'").get()).toBeTruthy();
  });

  it('deletes a wall with no sets and takes it out of its region', async () => {
    const made = await (await f.call('POST', '/api/setter/gyms/sst/admin/walls', { name: 'Slab', line: [[0, 10], [80, 10]] }, cookie)).json();
    expect(f.db.prepare("select wall_ids_json from regions where id = 'r1'").get()).toEqual({ wall_ids_json: JSON.stringify(['w1', made.id]) });
    expect((await f.call('DELETE', `/api/setter/walls/${made.id}`, undefined, cookie)).status).toBe(200);
    expect(f.db.prepare('select id from walls where id = ?').get(made.id)).toBeUndefined();
    expect(f.db.prepare("select wall_ids_json from regions where id = 'r1'").get()).toEqual({ wall_ids_json: '["w1"]' });
  });
});

describe('create', () => {
  it('builds the outline, iso geometry, label point, order and a region of its own', async () => {
    const res = await f.call('POST', '/api/setter/gyms/sst/admin/walls', { name: 'New Slab', line: [[300, 300], [300, 300.2], [400, 300]] }, cookie);
    const { id } = await res.json();
    const row = f.db.prepare('select * from walls where id = ?').get(id) as Record<string, string | number | null>;
    expect(row).toMatchObject({ gym_id: 'sst', source_id: null, name: 'New Slab', kind: 'boulder', display_order: 2, label_at_json: '[350,300]' });
    const outline = JSON.parse(row.polyline_json as string) as [number, number][];
    expect(outline[0]).toEqual([300, 300]);
    expect(outline[outline.length - 1]).toEqual([300, 300]); // closed, so spread() uses the face only
    expect(outline).toHaveLength(5);
    expect(Object.keys(JSON.parse(row.iso_geometry_json as string))).toEqual(expect.arrayContaining(['footprint', 'face', 'cap', 'pins', 'labelAnchor', 'bbox']));
    expect(f.db.prepare('select name, wall_ids_json from regions where id = ?').get(row.region_id as string)).toEqual({ name: 'New Slab', wall_ids_json: JSON.stringify([id]) });
  });

  it('appears in the setter app at once, and its first published set reaches the climber map', async () => {
    const { id } = await (await f.call('POST', '/api/setter/gyms/sst/admin/walls', { name: 'New Slab', line: [[300, 300], [400, 300]] }, cookie)).json();
    expect((await (await f.call('GET', '/api/setter/gyms/sst', undefined, cookie)).json()).walls.map((w: { id: string }) => w.id)).toContain(id);
    const color = (f.db.prepare('select id from setter_colors limit 1').get() as { id: string }).id;
    await f.call('POST', `/api/setter/walls/${id}/sets`, { name: 'First', setDate: NOW, distribution: [{ colorId: color, counts: { '3': 2 } }], setNow: true }, cookie);
    const m = await mapWall(id);
    expect(m.wall.name).toBe('New Slab');
    expect(m.climbs).toHaveLength(2);
    // the climbs land on the face, not the back of the outline
    expect(f.db.prepare("select pin_y from climbs where set_id = (select id from sets where wall_id = ?)").all(id)).toEqual([{ pin_y: 300 }, { pin_y: 300 }]);
  });

  it('refuses a taken name, a line too short, and a gym still run by Plastic', async () => {
    expect((await f.call('POST', '/api/setter/gyms/sst/admin/walls', { name: 'cave', line: [[0, 0], [50, 0]] }, cookie)).status).toBe(409);
    expect((await f.call('POST', '/api/setter/gyms/sst/admin/walls', { name: 'Tiny', line: [[0, 0], [3, 0]] }, cookie)).status).toBe(400);
    f.db.exec('update setter_gyms set run_by_vekt = 0');
    expect((await f.call('POST', '/api/setter/gyms/sst/admin/walls', { name: 'Slab', line: [[0, 0], [50, 0]] }, cookie)).status).toBe(409);
  });
});

describe('who may', () => {
  it('a setter gets 403 on every admin route and sees nothing', async () => {
    const s = await f.signIn('sam');
    f.addStaff(s.email, 'setter');
    const calls: [string, string, unknown?][] = [
      ['GET', '/api/setter/gyms/sst/admin/walls'],
      ['GET', '/api/setter/gyms/sst/admin/drawing'],
      ['PUT', '/api/setter/walls/w1/label', { label: 'X' }],
      ['PUT', '/api/setter/gyms/sst/admin/walls/order', { ids: ['w2', 'w1'] }],
      ['POST', '/api/setter/walls/w1/retire', { climbs: 2 }],
      ['POST', '/api/setter/walls/w1/restore', {}],
      ['DELETE', '/api/setter/walls/w2'],
      ['POST', '/api/setter/gyms/sst/admin/walls', { name: 'Slab', line: [[0, 0], [50, 0]] }],
      ['GET', '/api/setter/gyms/sst/admin/settings'],
      ['PUT', '/api/setter/gyms/sst/admin/settings', { name: 'X', timezone: 'America/Chicago', address: null, staleWeeks: 8 }],
      ['POST', '/api/setter/sets/x/delete', { confirm: 'delete' }],
      ['PUT', '/api/setter/gyms/sst/staff/x/role', { role: 'admin' }],
    ];
    const set = (f.db.prepare("select id from setter_sets where wall_id = 'w1'").get() as { id: string }).id;
    calls[10]![1] = `/api/setter/sets/${set}/delete`;
    for (const [m, p, b] of calls) expect([m, p, (await f.call(m, p, b, s.cookie)).status]).toEqual([m, p, 403]);
    expect(climbRows()).toBe(2);
  });

  it('an admin of another gym gets 403 on this gym’s walls', async () => {
    f.db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values ('m', 'memorial', 'Memorial', 'America/Chicago', 0, 0, '{}', '{}')`);
    const s = await f.signIn('other');
    f.addStaff(s.email, 'admin', 'm');
    expect((await f.call('PUT', '/api/setter/walls/w1/label', { label: 'X' }, s.cookie)).status).toBe(403);
    expect((await f.call('POST', '/api/setter/walls/w1/retire', { climbs: 2 }, s.cookie)).status).toBe(403);
    expect((await f.call('DELETE', '/api/setter/walls/w2', undefined, s.cookie)).status).toBe(403);
    expect((await f.call('PUT', '/api/setter/gyms/memorial/admin/walls/order', { ids: ['w1', 'w2'] }, s.cookie)).status).toBe(400);
  });

  it('signed out is 401', async () => {
    expect((await f.call('GET', '/api/setter/gyms/sst/admin/walls')).status).toBe(401);
  });
});

describe('wall line', () => {
  const putLine = (id: string, line: unknown, ck = cookie) => f.call('PUT', `/api/setter/walls/${id}/line`, { line }, ck);
  const made = async () =>
    (await (await f.call('POST', '/api/setter/gyms/sst/admin/walls', { name: 'Slab', line: [[300, 300], [400, 300]] }, cookie)).json()).id as string;
  const setUp = async (id: string) => {
    const color = (f.db.prepare('select id from setter_colors limit 1').get() as { id: string }).id;
    await f.call('POST', `/api/setter/walls/${id}/sets`, { name: 'First', setDate: NOW, distribution: [{ colorId: color, counts: { '3': 2 } }], setNow: true }, cookie);
    f.db.exec(`update setter_climbs set pin_x = 350, pin_y = 305 where id = (select id from setter_climbs where wall_id = '${id}' order by id limit 1)`);
  };

  it('refuses a seeded wall with 409 and changes nothing', async () => {
    f.db.exec("update walls set source_id = 'plastic-1' where id = 'w1'");
    const before = f.db.prepare("select polyline_json, label_at_json from walls where id = 'w1'").get();
    const res = await putLine('w1', [[0, 0], [100, 50]]);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'seeded_wall' });
    expect(f.db.prepare("select polyline_json, label_at_json from walls where id = 'w1'").get()).toEqual(before);
    expect((await admin()).walls.find((w: { id: string }) => w.id === 'w1').editable).toBe(false);
  });

  it('saves the new line, rebuilds the outline and iso geometry, and recomputes the label point', async () => {
    const id = await made();
    expect((await admin()).walls.find((w: { id: string }) => w.id === id).editable).toBe(true);
    const res = await putLine(id, [[100, 100], [100, 200]]);
    expect(res.status).toBe(200);
    const row = f.db.prepare('select polyline_json, iso_geometry_json, label_at_json from walls where id = ?').get(id) as { polyline_json: string; iso_geometry_json: string; label_at_json: string };
    expect(row.label_at_json).toBe('[100,150]');
    const outline = JSON.parse(row.polyline_json) as [number, number][];
    expect(outline[0]).toEqual([100, 100]);
    expect(outline[outline.length - 1]).toEqual([100, 100]);
    expect(Object.keys(JSON.parse(row.iso_geometry_json))).toEqual(expect.arrayContaining(['footprint', 'face', 'cap']));
  });

  it('moves the placed climbs of the current set with the line, keeping share and distance off it', async () => {
    const id = await made();
    await setUp(id);
    const live = f.db.prepare("select live_climb_id as l from setter_climbs where pin_x = 350 and wall_id = ?").get(id) as { l: string | null };
    // the line moves 100 right and 50 down: the pin at 350,305 (halfway, 5 off the line) goes to 450,355
    expect((await putLine(id, [[400, 350], [500, 350]])).status).toBe(200);
    expect(f.db.prepare('select pin_x, pin_y from setter_climbs where wall_id = ? and pin_y = 355').all(id)).toEqual([{ pin_x: 450, pin_y: 355 }]);
    if (live.l) expect(f.db.prepare('select pin_x, pin_y from climbs where id = ?').get(live.l)).toEqual({ pin_x: 450, pin_y: 355 });
    // a 90 degree turn takes the same pin to the matching spot beside the turned line
    expect((await putLine(id, [[450, 300], [450, 400]])).status).toBe(200);
    expect(f.db.prepare('select pin_x, pin_y from setter_climbs where wall_id = ? and pin_x = 445', ).all(id)).toEqual([{ pin_x: 445, pin_y: 350 }]);
  });

  it('moves the live climb with its setter climb, and leaves it when the setter climb was skipped', async () => {
    const id = await made();
    await setUp(id);
    const row = f.db.prepare('select id, live_climb_id as l from setter_climbs where pin_x = 350 and wall_id = ?').get(id) as { id: string; l: string };
    expect(row.l).toBeTruthy();
    const liveBefore = f.db.prepare('select pin_x, pin_y from climbs where id = ?').get(row.l);
    // a save that slips in between makes the setter update do nothing; the map's dot must then stay too
    f.db.exec(`create trigger skip_it before update on setter_climbs when new.id = '${row.id}' begin select raise(ignore); end`);
    expect((await putLine(id, [[400, 350], [500, 350]])).status).toBe(200);
    expect(f.db.prepare('select pin_x, pin_y from climbs where id = ?').get(row.l)).toEqual(liveBefore);
    f.db.exec('drop trigger skip_it');
    // the next save moves both together
    expect((await putLine(id, [[400, 400], [500, 400]])).status).toBe(200);
    const setterPin = f.db.prepare('select pin_x, pin_y from setter_climbs where id = ?').get(row.id);
    expect(setterPin).not.toEqual({ pin_x: 350, pin_y: 305 });
    expect(f.db.prepare('select pin_x, pin_y from climbs where id = ?').get(row.l)).toEqual(setterPin);
  });

  it('carries the pins of a planned set too', async () => {
    const id = await made();
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('ps', 'sst', '${id}', 'Plan', 1, 'pending', 0)`);
    f.db.exec(`insert into setter_climbs (id, set_id, wall_id, status, pin_x, pin_y, created_at, updated_at) values ('pc', 'ps', '${id}', 1, 350, 305, 0, 0)`);
    expect((await putLine(id, [[400, 350], [500, 350]])).status).toBe(200);
    expect(f.db.prepare("select pin_x, pin_y from setter_climbs where id = 'pc'").get()).toEqual({ pin_x: 450, pin_y: 355 });
  });

  it('carries the pins of a past set too, so putting it back up lands on the moved wall', async () => {
    const id = await made();
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('old', 'sst', '${id}', 'Old', 1, 'past', 0)`);
    f.db.exec(`insert into setter_climbs (id, set_id, wall_id, status, pin_x, pin_y, created_at, updated_at) values ('oc', 'old', '${id}', 1, 350, 305, 0, 0)`);
    f.db.exec(`insert into setter_climbs (id, set_id, wall_id, status, pin_x, pin_y, deleted_at, created_at, updated_at) values ('dc', 'old', '${id}', 1, 350, 305, 5, 0, 0)`);
    expect((await putLine(id, [[400, 350], [500, 350]])).status).toBe(200);
    expect(f.db.prepare("select pin_x, pin_y from setter_climbs where id = 'oc'").get()).toEqual({ pin_x: 450, pin_y: 355 });
    expect(f.db.prepare("select pin_x, pin_y from setter_climbs where id = 'dc'").get()).toEqual({ pin_x: 350, pin_y: 305 });
  });

  it('refuses another gym’s wall', async () => {
    addMemorial(f.db);
    const s = await f.signIn('sam');
    f.addStaff(s.email, 'admin');
    const res = await putLine('memorial-w1', [[0, 0], [90, 0]], s.cookie);
    expect([403, 404]).toContain(res.status);
  });

  it('refuses a line too short to be a wall, and a setter, and a Plastic-run gym', async () => {
    const id = await made();
    const short = await putLine(id, [[10, 10], [10.2, 10]]);
    expect(short.status).toBe(400);
    expect(await short.json()).toEqual({ error: 'line_too_short' });
    const s = await f.signIn('sam');
    f.addStaff(s.email, 'setter');
    expect((await putLine(id, [[0, 0], [90, 0]], s.cookie)).status).toBe(403);
    f.db.exec("update setter_gyms set run_by_vekt = 0 where gym_id = 'sst'");
    expect((await putLine(id, [[0, 0], [90, 0]])).status).toBe(409);
  });
});
