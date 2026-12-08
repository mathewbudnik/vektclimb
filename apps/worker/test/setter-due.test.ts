// GET /api/setter/gyms/:slug/due and PUT /api/setter/walls/:id/settings.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DAY, HOUR, NOW } from './sets-fixture';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

let f: SetterFixture;
let cookie: string;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = setterFixture();
  cookie = (await owner(f)).cookie;
});
afterEach(() => vi.useRealTimers());

/** Wall A (w1) has a live set `ageA` ms old, wall B (w2) one `ageB` ms old; null leaves the wall with nothing up. */
const liveSets = (ageA: number | null, ageB: number | null) => {
  if (ageA != null) f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - ageA})`);
  if (ageB != null) f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s2', 'w2', 'turf', ${NOW - ageB})`);
};
const due = async (c = cookie) => (await f.call('GET', '/api/setter/gyms/sst/due', undefined, c)).json();
const settings = (wall: string, b: unknown, c = cookie) => f.call('PUT', `/api/setter/walls/${wall}/settings`, b, c);

describe('due', () => {
  it('lists walls most overdue first', async () => {
    liveSets(70 * DAY, 10 * DAY);
    const d = await due();
    expect(d.walls.map((w: { id: string }) => w.id)).toEqual(['w1', 'w2']);
    expect(d.walls[0]).toMatchObject({ daysLeft: -14, ageDays: 70, rotationWeeks: 8, ownRotation: null });
    expect(d.walls[1].daysLeft).toBe(46);
    expect(d.over).toBe(1);
  });

  it('puts the wall that is further gone first even when it is later in wall order', async () => {
    liveSets(10 * DAY, 70 * DAY);
    expect((await due()).walls.map((w: { id: string }) => w.id)).toEqual(['w2', 'w1']);
  });

  it("a wall's own rotation wins", async () => {
    liveSets(70 * DAY, 10 * DAY);
    const res = await settings('w1', { rotationWeeks: 12, stretchSize: 4 });
    expect(res.status).toBe(200);
    const a = (await due()).walls.find((w: { id: string }) => w.id === 'w1');
    expect(a).toMatchObject({ rotationWeeks: 12, ownRotation: 12, daysLeft: 14, stretchSize: 4 });
    expect((await due()).over).toBe(0);
    // A second write replaces the row.
    await settings('w1', { rotationWeeks: null, stretchSize: 6 });
    expect((await due()).walls.find((w: { id: string }) => w.id === 'w1')).toMatchObject({ rotationWeeks: 8, ownRotation: null, stretchSize: 6 });
  });

  it('no rotation is never over and sorts last', async () => {
    liveSets(70 * DAY, 10 * DAY);
    await settings('w1', { rotationWeeks: 0, stretchSize: 4 });
    const d = await due();
    expect(d.walls.map((w: { id: string }) => w.id)).toEqual(['w2', 'w1']);
    expect(d.walls[1]).toMatchObject({ daysLeft: null, rotationWeeks: 0, ageDays: 70 });
    expect(d.over).toBe(0);
  });

  it('nothing up comes first', async () => {
    liveSets(null, 10 * DAY);
    const d = await due();
    expect(d.walls[0]).toMatchObject({ id: 'w1', setDate: null, ageDays: null, daysLeft: null, climbs: 0 });
    expect(d.walls[1].id).toBe('w2');
    expect(d.over).toBe(0);
  });

  it('works before the gym is adopted, and after', async () => {
    liveSets(70 * DAY, null);
    expect((await f.call('GET', '/api/setter/gyms/sst', undefined, cookie).then((r) => r.json())).runByVekt).toBe(false);
    expect((await due()).walls.find((w: { id: string }) => w.id === 'w1')).toMatchObject({ daysLeft: -14 });
    expect((await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie)).status).toBe(200);
    f.db.exec(`update setter_sets set set_date = ${NOW - 30 * DAY} where wall_id = 'w1'`);
    const d = await due();
    expect(d.walls.find((w: { id: string }) => w.id === 'w1')).toMatchObject({ ageDays: 30, daysLeft: 26 });
  });

  it("counts days in the gym's zone: put up 23:30 local yesterday is 1 day old", async () => {
    // NOW is noon in Chicago; 12.5 hours earlier is 23:30 the day before.
    liveSets(12.5 * HOUR, 37.5 * HOUR);
    const d = await due();
    const byId = Object.fromEntries(d.walls.map((w: { id: string }) => [w.id, w]));
    expect(byId.w1.ageDays).toBe(1);
    expect(byId.w2.ageDays).toBe(2);
  });

  it("today's day lists slots, done and setters; null when no set is today", async () => {
    await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie);
    expect((await due()).day).toBeNull();
    const staffId = 'st1';
    f.db.exec(`insert into setter_staff (id, gym_id, email, name, role, added_at) values ('${staffId}', 'sst', 'sam@x.test', 'Sam', 'setter', 0)`);
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values
      ('p1', 'sst', 'w1', 'Reset', ${NOW}, 'pending', 0), ('p2', 'sst', 'w2', 'Later', ${NOW + 3 * DAY}, 'pending', 0)`);
    const climb = (id: string, status: number, setters: string[], extra = '') =>
      f.db.exec(`insert into setter_climbs (id, set_id, wall_id, status, setter_ids_json, created_at, updated_at${extra ? ', stripped_at' : ''})
        values ('${id}', 'p1', 'w1', ${status}, '${JSON.stringify(setters)}', 0, 0${extra ? `, ${extra}` : ''})`);
    climb('k1', 5, [staffId]);
    climb('k2', 2, [staffId]);
    climb('k3', 1, []);
    climb('k4', 6, [staffId], '1'); // stripped: not a slot
    const d = await due();
    expect(d.day).toEqual({ date: '2026-11-18', walls: [{ id: 'w1', name: 'The Arch', slots: 3, done: 1, setters: ['Sam'] }] });
    expect(d.walls.find((w: { id: string }) => w.id === 'w2').pendingDate).toBe(NOW + 3 * DAY);
  });

  it("reads today's slots in one query however many walls are set today", async () => {
    await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie);
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('w3', 'sst', 'Slab', '[]', '{}', 2)`);
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values
      ('p1', 'sst', 'w1', 'A', ${NOW}, 'pending', 0), ('p2', 'sst', 'w2', 'B', ${NOW}, 'pending', 0), ('p3', 'sst', 'w3', 'C', ${NOW}, 'pending', 0)`);
    f.db.exec(`insert into setter_climbs (id, set_id, wall_id, status, created_at, updated_at) values ('k1', 'p1', 'w1', 5, 0, 0), ('k2', 'p2', 'w2', 1, 0, 0), ('k3', 'p3', 'w3', 1, 0, 0)`);
    const prepare = f.env.DB.prepare.bind(f.env.DB);
    const seen: string[] = [];
    f.env.DB.prepare = ((sql: string) => (seen.push(sql), prepare(sql))) as typeof f.env.DB.prepare;
    const d = await due();
    expect(d.day.walls.map((w: { id: string; slots: number; done: number }) => [w.id, w.slots, w.done])).toEqual([['w1', 1, 1], ['w2', 1, 0], ['w3', 1, 0]]);
    expect(seen.filter((s) => /FROM setter_climbs WHERE/.test(s) && /status, setter_ids_json/.test(s))).toHaveLength(1);
  });
});

describe('settings access', () => {
  it('are admin only', async () => {
    const s = await f.signIn('sam');
    f.addStaff(s.email, 'setter');
    const res = await settings('w1', { rotationWeeks: 6, stretchSize: 4 }, s.cookie);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'admin_only' });
    expect((await due(s.cookie)).walls).toHaveLength(2);
  });

  it('are closed to accounts that are not staff', async () => {
    const s = await f.signIn('nobody');
    const read = await f.call('GET', '/api/setter/gyms/sst/due', undefined, s.cookie);
    expect(read.status).toBe(403);
    expect(await read.json()).toEqual({ error: 'not_staff' });
    const write = await settings('w1', { rotationWeeks: 6, stretchSize: 4 }, s.cookie);
    expect(write.status).toBe(403);
    expect(await write.json()).toEqual({ error: 'not_staff' });
  });

  it('reject values out of range', async () => {
    expect((await settings('w1', { rotationWeeks: -1, stretchSize: 4 })).status).toBe(400);
    expect((await settings('w1', { rotationWeeks: 8, stretchSize: 0 })).status).toBe(400);
    expect((await settings('nope', { rotationWeeks: 8, stretchSize: 4 })).status).toBe(404);
  });
});
