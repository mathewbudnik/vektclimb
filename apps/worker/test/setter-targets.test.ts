// Grade spread targets: GET/PUT /gyms/:slug/targets, a wall's own override through its settings, and the day carrying both.
import { beforeEach, describe, expect, it } from 'vitest';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

let f: SetterFixture;
let cookie: string;

beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
});

const read = (c = cookie) => f.call('GET', '/api/setter/gyms/sst/targets', undefined, c);
const write = (targets: unknown, c = cookie) => f.call('PUT', '/api/setter/gyms/sst/targets', { targets }, c);
const day = async () => (await f.call('GET', '/api/setter/gyms/sst/day/2026-11-18', undefined, cookie)).json();
const settings = (wall: string, b: unknown, c = cookie) => f.call('PUT', `/api/setter/walls/${wall}/settings`, b, c);

describe('gym targets', () => {
  it('reads as null with the walls listed when none are set', async () => {
    const res = await read();
    expect(res.status).toBe(200);
    const b = await res.json();
    expect(b.gym).toBeNull();
    expect(b.walls.map((w: { id: string }) => w.id)).toEqual(['w1', 'w2']);
    expect(b.walls[0]).toMatchObject({ targets: null, rotationWeeks: null, stretchSize: 4 });
  });

  it('an admin writes them, replaces them and clears them', async () => {
    expect((await write({ '3': 2, '5': 1 })).status).toBe(200);
    expect((await (await read()).json()).gym).toEqual({ '3': 2, '5': 1 });
    await write({ '4': 7 });
    expect((await (await read()).json()).gym).toEqual({ '4': 7 });
    expect((await write(null)).status).toBe(200);
    expect((await (await read()).json()).gym).toBeNull();
  });

  it('a setter reads them but cannot write them', async () => {
    await write({ '3': 1 });
    const s = await f.signIn('Sam');
    f.addStaff(s.email, 'setter');
    expect((await read(s.cookie)).status).toBe(200);
    const res = await write({ '3': 9 }, s.cookie);
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe('admin_only');
    expect((await (await read()).json()).gym).toEqual({ '3': 1 });
  });

  it('someone who is not staff is refused', async () => {
    const x = await f.signIn('Nobody');
    expect((await read(x.cookie)).status).toBe(403);
  });

  it('refuses bad weights', async () => {
    expect((await write({ '18': 1 })).status).toBe(400);
    expect((await write({ '3': 100 })).status).toBe(400);
    expect((await write({ '3': 1.5 })).status).toBe(400);
  });

  it('a stored value that is not valid reads as none', async () => {
    f.db.exec(`insert into setter_gyms (gym_id, grade_targets_json) values ('sst', '{"99":"x"}')`);
    expect((await (await read()).json()).gym).toBeNull();
    f.db.exec(`update setter_gyms set grade_targets_json = 'not json'`);
    expect((await (await read()).json()).gym).toBeNull();
  });
});

describe('wall targets', () => {
  it('are set, kept, and cleared through the wall settings', async () => {
    expect((await settings('w1', { rotationWeeks: 6, stretchSize: 4, gradeTargets: { '2': 1, '6': 3 } })).status).toBe(200);
    let b = await (await read()).json();
    expect(b.walls[0]).toMatchObject({ targets: { '2': 1, '6': 3 }, rotationWeeks: 6, stretchSize: 4 });
    expect(b.walls[1].targets).toBeNull();
    // absent leaves them as they are
    await settings('w1', { rotationWeeks: null, stretchSize: 5 });
    b = await (await read()).json();
    expect(b.walls[0]).toMatchObject({ targets: { '2': 1, '6': 3 }, rotationWeeks: null, stretchSize: 5 });
    // null clears them
    await settings('w1', { rotationWeeks: null, stretchSize: 5, gradeTargets: null });
    expect((await (await read()).json()).walls[0].targets).toBeNull();
  });

  it('only an admin sets them', async () => {
    const s = await f.signIn('Sam');
    f.addStaff(s.email, 'setter');
    const res = await settings('w1', { rotationWeeks: null, stretchSize: 4, gradeTargets: { '2': 1 } }, s.cookie);
    expect(res.status).toBe(403);
  });
});

describe('the day', () => {
  it('carries the gym targets and each wall own targets', async () => {
    let d = await day();
    expect(d.targets).toBeNull();
    expect(d.walls.map((w: { targets: unknown }) => w.targets)).toEqual([null, null]);
    await write({ '3': 2 });
    await settings('w2', { rotationWeeks: null, stretchSize: 4, gradeTargets: { '7': 1 } });
    d = await day();
    expect(d.targets).toEqual({ '3': 2 });
    expect(d.walls.map((w: { targets: unknown }) => w.targets)).toEqual([null, { '7': 1 }]);
  });

  it('changes rev when targets change', async () => {
    const revs = [(await day()).rev];
    await write({ '3': 2 });
    revs.push((await day()).rev);
    await write({ '3': 3 });
    revs.push((await day()).rev);
    await settings('w1', { rotationWeeks: null, stretchSize: 4, gradeTargets: { '5': 1 } });
    revs.push((await day()).rev);
    await write(null);
    revs.push((await day()).rev);
    expect(new Set(revs).size).toBe(5);
  });
});
