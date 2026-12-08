// Gym admin in the other setter reads: a wall's label shows where its name does, a retired wall leaves the gym screen,
// Targets and the calendar's due walls, and a deleted set leaves the wall's sets and the assignment day.
import { beforeEach, describe, expect, it } from 'vitest';
import { NOW } from './sets-fixture';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

const API = '/api/setter';
let f: SetterFixture;
let cookie: string;

beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
  f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]' where id = 'w1'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature) values
    ('c1', 's1', 'p1', 0, 10, 0, 'V4', 4, '#7f0f7e', '#7f0f7e', '[]', 0)`);
  await f.call('POST', `${API}/gyms/sst/adopt`, {}, cookie);
});

const get = async (path: string) => (await f.call('GET', `${API}${path}`, undefined, cookie)).json();
const day = new Date(NOW).toISOString().slice(0, 10);
const currentSet = () => (f.db.prepare("select id from setter_sets where wall_id = 'w1' and status = 'current'").get() as { id: string }).id;

describe('a label shows where the wall’s name does', () => {
  beforeEach(async () => {
    await f.call('PUT', `${API}/walls/w1/label`, { label: 'Big Arch' }, cookie);
  });

  it('on the gym screen, Targets, the assignment day and the calendar', async () => {
    expect((await get('/gyms/sst')).walls.find((w: { id: string }) => w.id === 'w1').name).toBe('Big Arch');
    expect((await get('/gyms/sst/targets')).walls.find((w: { id: string }) => w.id === 'w1').name).toBe('Big Arch');
    expect((await get('/walls/w1')).name).toBe('Big Arch');
    expect((await get(`/gyms/sst/assignment?date=${day}`)).sets[0].wall.name).toBe('Big Arch');
    const cal = await get('/gyms/sst/calendar?from=2027-01-01&to=2027-01-31');
    expect(cal.days.flatMap((d: { dueWalls: { id: string; name: string }[] }) => d.dueWalls).find((w: { id: string }) => w.id === 'w1').name).toBe('Big Arch');
  });

  it('on a task line', async () => {
    await f.call('POST', `${API}/gyms/sst/tasks`, { kind: 'other', title: 'Brush holds', wallId: 'w1' }, cookie);
    expect((await get('/gyms/sst/tasks')).tasks[0].wallName).toBe('Big Arch');
  });

  it('a Plastic zone name can’t be a label', async () => {
    const res = await f.call('PUT', `${API}/walls/w2/label`, { label: 'Zone 15' }, cookie);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'zone_name' });
  });
});

describe('a retired wall', () => {
  beforeEach(async () => {
    await f.call('POST', `${API}/walls/w1/retire`, { climbs: 1 }, cookie);
  });

  it('leaves the gym screen, Targets and the calendar’s due walls', async () => {
    expect((await get('/gyms/sst')).walls.map((w: { id: string }) => w.id)).toEqual(['w2']);
    expect((await get('/gyms/sst/targets')).walls.map((w: { id: string }) => w.id)).toEqual(['w2']);
    const cal = await get('/gyms/sst/calendar?from=2026-12-01&to=2027-01-31');
    expect(cal.days.flatMap((d: { dueWalls: { id: string }[] }) => d.dueWalls.map((w) => w.id))).not.toContain('w1');
  });

  it('keeps its past sets on its own screen', async () => {
    expect((await get('/walls/w1')).past).toHaveLength(1);
  });
});

describe('a deleted set', () => {
  it('leaves the wall’s past sets and the assignment day', async () => {
    const id = currentSet();
    expect((await get(`/gyms/sst/assignment?date=${day}`)).sets).toHaveLength(1);
    await f.call('POST', `${API}/sets/${id}/delete`, { confirm: 'delete' }, cookie);
    const wall = await get('/walls/w1');
    expect(wall.past).toEqual([]);
    expect(wall.current).toBeNull();
    expect((await get(`/walls/w1?set=${id}`)).current).toBeNull();
    expect((await get(`/gyms/sst/assignment?date=${day}`)).sets).toEqual([]);
    expect(await get('/gyms/sst/set-dates')).not.toContain(day);
  });
});

describe('a slow wall', () => {
  it('shows on the walls list as rotation 0 and leaves the calendar’s due walls', async () => {
    const admin = async () => (await get('/gyms/sst/admin/walls')).walls.find((w: { id: string }) => w.id === 'w1');
    expect(await admin()).toMatchObject({ rotationWeeks: null, stretchSize: 4 });
    expect((await f.call('PUT', `${API}/walls/w1/settings`, { rotationWeeks: 0, stretchSize: 4 }, cookie)).status).toBe(200);
    expect(await admin()).toMatchObject({ rotationWeeks: 0 });
    const cal = await get('/gyms/sst/calendar?from=2026-12-01&to=2027-01-31');
    expect(cal.days.flatMap((d: { dueWalls: { id: string }[] }) => d.dueWalls.map((w) => w.id))).not.toContain('w1');
  });
});
