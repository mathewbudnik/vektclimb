// Gym admin: deleting a set, gym settings, roles, and bulk edit of climbs.
import { beforeEach, describe, expect, it } from 'vitest';
import { NOW } from './sets-fixture';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

let f: SetterFixture;
let cookie: string;

beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
  f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]' where id = 'w1'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature) values
    ('c1', 's1', 'p1', 0, 10, 0, 'V4', 4, '#7f0f7e', '#7f0f7e', '[]', 0),
    ('c2', 's1', 'p2', 1, 30, 0, 'V2', 2, '#389867', '#389867', '[]', 0)`);
  await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie);
});

const currentSet = () => (f.db.prepare("select id from setter_sets where wall_id = 'w1' and status = 'current'").get() as { id: string }).id;
const climbRows = () => (f.db.prepare('select count(*) as n from climbs').get() as { n: number }).n;
const colorId = (hex: string) => (f.db.prepare('select id from setter_colors where hex = ?').get(hex) as { id: string }).id;
const setterClimbs = (setId: string) =>
  f.db.prepare('select id, version, status, color_id, grade, setter_ids_json, date_set, live_climb_id from setter_climbs where set_id = ? order by created_at').all(setId) as {
    id: string; version: number; status: number; color_id: string; grade: number; setter_ids_json: string; date_set: number | null; live_climb_id: string | null;
  }[];
const plan = async (wall = 'w2', counts: Record<string, number> = { '3': 2 }) =>
  (await (await f.call('POST', `/api/setter/walls/${wall}/sets`, { name: 'Next', setDate: NOW, distribution: [{ colorId: colorId('#389867'), counts }], setNow: false }, cookie)).json()).id as string;

describe('delete a set', () => {
  it('needs the word typed', async () => {
    expect((await f.call('POST', `/api/setter/sets/${currentSet()}/delete`, { confirm: 'yes' }, cookie)).status).toBe(400);
  });

  it('a set that is up: off the map, banked, past and deleted, every climbs row kept', async () => {
    const id = currentSet();
    const before = climbRows();
    expect((await f.call('POST', `/api/setter/sets/${id}/delete`, { confirm: 'Delete' }, cookie)).status).toBe(200);
    expect(climbRows()).toBe(before);
    expect(f.db.prepare("select count(*) as n from climbs where set_id = 's1' and removed_at is null").get()).toEqual({ n: 0 });
    expect(f.db.prepare("select status from sets where id = 's1'").get()).toEqual({ status: 'archived' });
    expect(f.db.prepare('select status, deleted_at is not null as gone from setter_sets where id = ?').get(id)).toEqual({ status: 'past', gone: 1 });
    const map = await (await f.call('GET', '/api/gyms/sst')).json();
    expect(map.climbs.filter((c: { wallId: string }) => c.wallId === 'w1')).toEqual([]);
    expect((await f.call('POST', `/api/setter/sets/${id}/delete`, { confirm: 'delete' }, cookie)).status).toBe(404);
  });

  it('a past set is only marked', async () => {
    const id = currentSet();
    f.db.exec(`update setter_sets set status = 'past' where id = '${id}'`);
    expect((await f.call('POST', `/api/setter/sets/${id}/delete`, { confirm: 'delete' }, cookie)).status).toBe(200);
    expect(f.db.prepare("select count(*) as n from climbs where set_id = 's1' and removed_at is null").get()).toEqual({ n: 2 });
  });

  it('a plan is removed, unless someone holds a slot', async () => {
    const id = await plan();
    const sam = await f.signIn('sam');
    f.addStaff(sam.email, 'setter');
    const samId = (f.db.prepare('select id from setter_staff where email = ?').get(sam.email) as { id: string }).id;
    f.db.prepare('update setter_climbs set claimed_by = ? where id = ?').run(samId, setterClimbs(id)[0]!.id);
    const res = await f.call('POST', `/api/setter/sets/${id}/delete`, { confirm: 'delete' }, cookie);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'slot_taken', holders: [sam.email.split('@')[0]] });
    f.db.exec('update setter_climbs set claimed_by = null');
    expect((await f.call('POST', `/api/setter/sets/${id}/delete`, { confirm: 'delete' }, cookie)).status).toBe(200);
    expect(f.db.prepare('select id from setter_sets where id = ?').get(id)).toBeUndefined();
    expect(setterClimbs(id)).toEqual([]);
  });
});

describe('gym settings', () => {
  it('reads and saves name, timezone, address and rotation', async () => {
    expect(await (await f.call('GET', '/api/setter/gyms/sst/admin/settings', undefined, cookie)).json()).toEqual({ name: 'SST', timezone: 'America/Chicago', address: null, staleWeeks: 8, owner: true });
    const next = { name: 'Silver Street', timezone: 'America/New_York', address: '2416 Brunner', staleWeeks: 6 };
    expect(await (await f.call('PUT', '/api/setter/gyms/sst/admin/settings', next, cookie)).json()).toEqual({ ...next, owner: true });
    expect((await (await f.call('GET', '/api/setter/gyms/sst', undefined, cookie)).json()).staleWeeks).toBe(6);
  });

  it('a head setter saves address and rotation, but only an owner renames the gym or moves its time zone', async () => {
    const h = await f.signIn('hana');
    f.addStaff(h.email, 'admin');
    const put = (b: unknown) => f.call('PUT', '/api/setter/gyms/sst/admin/settings', b, h.cookie);
    const base = { name: 'SST', timezone: 'America/Chicago', address: null, staleWeeks: 8 };
    expect(await (await f.call('GET', '/api/setter/gyms/sst/admin/settings', undefined, h.cookie)).json()).toEqual({ ...base, owner: false });
    const ok = await put({ ...base, address: '2416 Brunner', staleWeeks: 6 });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ...base, address: '2416 Brunner', staleWeeks: 6, owner: false });
    for (const change of [{ timezone: 'America/New_York' }, { name: 'Silver Street' }]) {
      const res = await put({ ...base, staleWeeks: 4, ...change });
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: 'owner_only' });
    }
    expect(f.db.prepare("select g.name, g.timezone, sg.stale_weeks from gyms g join setter_gyms sg on sg.gym_id = g.id where g.id = 'sst'").get())
      .toEqual({ name: 'SST', timezone: 'America/Chicago', stale_weeks: 6 });
  });

  it('refuses a timezone that isn’t one', async () => {
    const res = await f.call('PUT', '/api/setter/gyms/sst/admin/settings', { name: 'SST', timezone: 'Mars/Base', address: null, staleWeeks: 8 }, cookie);
    expect(res.status).toBe(400);
  });
});

describe('roles', () => {
  it('makes a setter an admin and back', async () => {
    const sam = await f.signIn('sam');
    f.addStaff(sam.email, 'setter');
    const id = (f.db.prepare('select id from setter_staff where email = ?').get(sam.email) as { id: string }).id;
    const up = await (await f.call('PUT', `/api/setter/gyms/sst/staff/${id}/role`, { role: 'admin' }, cookie)).json();
    expect(up.find((s: { id: string }) => s.id === id).role).toBe('admin');
    // now Sam can use admin routes
    expect((await f.call('GET', '/api/setter/gyms/sst/admin/walls', undefined, sam.cookie)).status).toBe(200);
    await f.call('PUT', `/api/setter/gyms/sst/staff/${id}/role`, { role: 'setter' }, cookie);
    expect((await f.call('GET', '/api/setter/gyms/sst/admin/walls', undefined, sam.cookie)).status).toBe(403);
  });

  it('the last admin can’t demote themself', async () => {
    const ana = await f.signIn('ana');
    f.addStaff(ana.email, 'admin');
    const anaId = (f.db.prepare('select id from setter_staff where email = ?').get(ana.email) as { id: string }).id;
    f.db.prepare("update setter_staff set role = 'setter' where id != ?").run(anaId); // the owner's own row too
    const res = await f.call('PUT', `/api/setter/gyms/sst/staff/${anaId}/role`, { role: 'setter' }, ana.cookie);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'last_admin' });
    expect((await f.call('PUT', '/api/setter/gyms/sst/staff/nope/role', { role: 'setter' }, ana.cookie)).status).toBe(404);
  });
});

describe('bulk edit', () => {
  it('changes status, colour, grade and date on many climbs at once and the map follows', async () => {
    const set = currentSet();
    const rows = setterClimbs(set);
    const res = await f.call(
      'POST',
      '/api/setter/climbs/edit-many',
      { climbs: rows.map((r) => ({ id: r.id, version: r.version })), set: { status: 6, colorId: colorId('#389867'), grade: 7, dateSet: NOW } },
      cookie,
    );
    expect(res.status).toBe(200);
    expect((await res.json()).climbs).toHaveLength(2);
    expect(setterClimbs(set).map((r) => [r.status, r.grade, r.color_id, r.date_set, r.version])).toEqual(rows.map((r) => [6, 7, colorId('#389867'), NOW, r.version + 1]));
    expect(f.db.prepare("select grade_label, hold_color from climbs where set_id = 's1' order by id").all()).toEqual([
      { grade_label: 'V7', hold_color: '#389867' },
      { grade_label: 'V7', hold_color: '#389867' },
    ]);
  });

  it('is all or nothing: one stale version and nothing changes', async () => {
    const set = currentSet();
    const rows = setterClimbs(set);
    const res = await f.call('POST', '/api/setter/climbs/edit-many', { climbs: [{ id: rows[0]!.id, version: rows[0]!.version }, { id: rows[1]!.id, version: rows[1]!.version - 1 }], set: { status: 7 } }, cookie);
    expect(res.status).toBe(409);
    expect(setterClimbs(set).map((r) => r.status)).toEqual(rows.map((r) => r.status));
  });

  it('refuses colour or grade in a planned set, and another setter’s slot', async () => {
    const id = await plan();
    const rows = setterClimbs(id);
    const ids = rows.map((r) => ({ id: r.id, version: r.version }));
    expect(await (await f.call('POST', '/api/setter/climbs/edit-many', { climbs: ids, set: { grade: 5 } }, cookie)).json()).toEqual({ error: 'planned_in_day' });
    const sam = await f.signIn('sam');
    f.addStaff(sam.email, 'setter');
    f.db.exec(`update setter_climbs set claimed_by = (select id from setter_staff where name = 'owner' or role = 'admin' limit 1) where id = '${rows[0]!.id}'`);
    const res = await f.call('POST', '/api/setter/climbs/edit-many', { climbs: ids, set: { status: 3 } }, sam.cookie);
    expect(res.status).toBe(403);
    expect(setterClimbs(id).map((r) => r.status)).toEqual([1, 1]);
  });

  it('keeps a slot’s holder among its setters', async () => {
    const id = await plan();
    const rows = setterClimbs(id);
    const holder = (f.db.prepare("select id from setter_staff where role = 'admin' limit 1").get() as { id: string }).id;
    f.db.prepare('update setter_climbs set claimed_by = ? where id = ?').run(holder, rows[0]!.id);
    await f.call('POST', '/api/setter/climbs/edit-many', { climbs: rows.map((r) => ({ id: r.id, version: r.version })), set: { setterIds: [] } }, cookie);
    expect(setterClimbs(id).map((r) => JSON.parse(r.setter_ids_json))).toEqual([[holder], []]);
  });

  it('refuses climbs of two gyms, unknown ids, and outsiders', async () => {
    const rows = setterClimbs(currentSet());
    expect((await f.call('POST', '/api/setter/climbs/edit-many', { climbs: [{ id: 'nope', version: 1 }], set: { status: 2 } }, cookie)).status).toBe(404);
    const other = await f.signIn('other');
    expect((await f.call('POST', '/api/setter/climbs/edit-many', { climbs: [{ id: rows[0]!.id, version: rows[0]!.version }], set: { status: 2 } }, other.cookie)).status).toBe(403);
    expect((await f.call('POST', '/api/setter/climbs/edit-many', { climbs: [{ id: rows[0]!.id, version: 1 }], set: {} }, cookie)).status).toBe(400);
  });
});
