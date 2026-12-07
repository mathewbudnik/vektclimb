// Stage 6: the crew's task list, days off and the calendar read.
import { beforeEach, describe, expect, it } from 'vitest';
import { pieceName } from '@vekt/shared';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

const API = '/api/setter';
const DAY_MS = 86_400_000;
let f: SetterFixture;
let ownerCookie: string;
type Who = { cookie: string; staffId: string };

const staffAs = async (name: string): Promise<Who> => {
  const s = await f.signIn(name);
  const staffId = crypto.randomUUID();
  f.db.prepare('insert into setter_staff (id, gym_id, email, name, role, added_at) values (?, ?, ?, ?, ?, 0)').run(staffId, 'sst', s.email, name, 'setter');
  return { cookie: s.cookie, staffId };
};
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: (f.db.prepare("select timezone from gyms where id = 'sst'").get() as { timezone: string }).timezone }).format(new Date());
const shift = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const add = (b: unknown, cookie = ownerCookie) => f.call('POST', `${API}/gyms/sst/tasks`, b, cookie);
const list = async (q = '', cookie = ownerCookie) => (await f.call('GET', `${API}/gyms/sst/tasks${q}`, undefined, cookie)).json();

beforeEach(async () => {
  f = setterFixture();
  ownerCookie = (await owner(f)).cookie;
  await f.call('POST', `${API}/gyms/sst/adopt`, {}, ownerCookie);
});

describe('tasks', () => {
  it('a task with no due day and no wall is valid and comes back with nulls', async () => {
    const res = await add({ kind: 'other', title: 'Order chalk' });
    expect(res.status).toBe(200);
    const t = await res.json();
    expect(t).toMatchObject({ kind: 'other', title: 'Order chalk', wallId: null, wallName: null, dueDay: null, assignee: null, doneAt: null, doneBy: null });
    expect((await list()).tasks).toHaveLength(1);
  });

  it('validates the body, the wall and the assignee', async () => {
    expect((await add({ kind: 'mop', title: 'x' })).status).toBe(400);
    expect((await add({ kind: 'wash', title: '' })).status).toBe(400);
    expect((await add({ kind: 'wash', title: 'x'.repeat(81) })).status).toBe(400);
    expect((await add({ kind: 'wash', title: 'x', dueDay: '2026-13-45' })).status).toBe(400);
    expect((await add({ kind: 'wash', title: 'x', wallId: 'nope' })).status).toBe(404);
    expect((await add({ kind: 'wash', title: 'x', assignee: 'ghost' })).status).toBe(400);
    expect((await add({ kind: 'wash', title: 'x', wallId: '' })).status).toBe(400); // not a 500 from the wall's foreign key
    expect((await add({ kind: 'wash', title: 'x', assignee: '' })).status).toBe(400);
    f.db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values ('other', 'other', 'Other', 'America/Chicago', 0, 0, '{}', '{}')`);
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('ow', 'other', 'Far wall', '[]', '{}', 0)`);
    expect((await add({ kind: 'wash', title: 'x', wallId: 'ow' })).status).toBe(404);
    f.db.exec(`insert into setter_staff (id, gym_id, email, name, role, added_at) values ('away', 'other', 'a@b.c', 'Away', 'setter', 0)`);
    expect((await add({ kind: 'wash', title: 'x', assignee: 'away' })).status).toBe(400);
    expect((await list()).tasks).toHaveLength(0);
  });

  it('keeps non-staff out', async () => {
    const stranger = await f.signIn('stranger');
    expect((await add({ kind: 'other', title: 'x' }, stranger.cookie)).status).toBe(403);
    expect((await f.call('GET', `${API}/gyms/sst/tasks`, undefined, stranger.cookie)).status).toBe(403);
    expect((await f.call('GET', `${API}/gyms/sst/calendar?from=2026-12-01&to=2026-12-31`, undefined, stranger.cookie)).status).toBe(403);
  });

  it('shows the wall name through pieceName and names every staff id, removed staff included', async () => {
    const ana = await staffAs('ana');
    const t = await (await add({ kind: 'wash', title: 'Wash holds', wallId: 'w1', assignee: ana.staffId }, ownerCookie)).json();
    expect(t.wallName).toEqual(expect.any(String));
    await f.call('POST', `${API}/tasks/${t.id}/done`, {}, ana.cookie);
    f.db.exec(`update setter_staff set removed_at = 1 where id = '${ana.staffId}'`);
    const { tasks, names } = await list();
    expect(tasks[0].doneBy).toBe(ana.staffId);
    expect(names[ana.staffId]).toBe('ana');
    expect(Object.keys(names)).toContain(tasks[0].createdBy);
  });

  it('any staff member edits any task', async () => {
    const ana = await staffAs('ana');
    const t = await (await add({ kind: 'strip', title: 'Strip cave' })).json();
    const res = await f.call('PUT', `${API}/tasks/${t.id}`, { kind: 'inspect', title: 'Inspect cave', dueDay: '2026-12-20', assignee: ana.staffId }, ana.cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: t.id, kind: 'inspect', title: 'Inspect cave', dueDay: '2026-12-20', assignee: ana.staffId, createdBy: t.createdBy });
    expect((await f.call('PUT', `${API}/tasks/nope`, { kind: 'other', title: 'x' }, ana.cookie)).status).toBe(404);
  });

  it('sorts open tasks overdue first, then by due day, then no date; done last, newest done first', async () => {
    const t0 = today();
    const mk = async (title: string, dueDay: string | null) => (await (await add({ kind: 'other', title, dueDay })).json()).id as string;
    await mk('none', null);
    await mk('later', shift(t0, 5));
    await mk('late 3', shift(t0, -3));
    await mk('late 10', shift(t0, -10));
    await mk('today', t0);
    const d1 = await mk('done1', null);
    const d2 = await mk('done2', null);
    f.db.exec(`update setter_tasks set done_at = 100, done_by = created_by where id = '${d1}'`);
    f.db.exec(`update setter_tasks set done_at = 200, done_by = created_by where id = '${d2}'`);
    expect((await list()).tasks.map((t: { title: string }) => t.title)).toEqual(['late 10', 'late 3', 'today', 'later', 'none', 'done2', 'done1']);
    expect((await list('?open=1')).tasks.map((t: { title: string }) => t.title)).toEqual(['late 10', 'late 3', 'today', 'later', 'none']);
  });

  it('ticking twice leaves one done_at and the first ticker; undone clears both', async () => {
    const ana = await staffAs('ana');
    const ben = await staffAs('ben');
    const t = await (await add({ kind: 'strip', title: 'Strip' })).json();
    const first = await (await f.call('POST', `${API}/tasks/${t.id}/done`, {}, ana.cookie)).json();
    expect(first).toMatchObject({ doneBy: ana.staffId });
    const row = () => f.db.prepare('select done_at, done_by from setter_tasks where id = ?').get(t.id) as { done_at: number; done_by: string };
    const stamp = row();
    await new Promise((r) => setTimeout(r, 5));
    const second = await f.call('POST', `${API}/tasks/${t.id}/done`, {}, ben.cookie);
    expect(second.status).toBe(200);
    expect(await second.json()).toMatchObject({ doneBy: ana.staffId, doneAt: first.doneAt });
    expect(row()).toEqual(stamp);
    const undone = await (await f.call('POST', `${API}/tasks/${t.id}/undone`, {}, ben.cookie)).json();
    expect(undone).toMatchObject({ doneAt: null, doneBy: null });
    expect(row()).toEqual({ done_at: null, done_by: null });
    expect((await f.call('POST', `${API}/tasks/nope/done`, {}, ana.cookie)).status).toBe(404);
  });

  it('delete: an open task by its creator or an admin, never a done one', async () => {
    const ana = await staffAs('ana');
    const ben = await staffAs('ben');
    const mine = await (await add({ kind: 'other', title: 'mine' }, ana.cookie)).json();
    const del = (id: string, cookie: string) => f.call('DELETE', `${API}/tasks/${id}`, undefined, cookie);
    const refused = await del(mine.id, ben.cookie);
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ error: 'not_yours' });
    expect((await del(mine.id, ana.cookie)).status).toBe(200);
    const other = await (await add({ kind: 'other', title: 'other' }, ana.cookie)).json();
    expect((await del(other.id, ownerCookie)).status).toBe(200);
    const done = await (await add({ kind: 'other', title: 'done' }, ana.cookie)).json();
    await f.call('POST', `${API}/tasks/${done.id}/done`, {}, ben.cookie);
    const gone = await del(done.id, ana.cookie);
    expect(gone.status).toBe(409);
    expect(await gone.json()).toMatchObject({ error: 'done' });
    expect((await del('nope', ana.cookie)).status).toBe(404);
    expect((await list()).tasks).toHaveLength(1);
  });
});

describe('days off', () => {
  const put = (b: unknown, cookie: string) => f.call('PUT', `${API}/gyms/sst/days-off`, b, cookie);
  const get = async (q: string, cookie = ownerCookie) => (await f.call('GET', `${API}/gyms/sst/days-off${q}`, undefined, cookie)).json();

  it('a setter sets and clears their own; not another setter’s', async () => {
    const ana = await staffAs('ana');
    const ben = await staffAs('ben');
    expect((await put({ staffId: ana.staffId, day: '2026-12-10', off: true }, ana.cookie)).status).toBe(200);
    expect((await put({ staffId: ana.staffId, day: '2026-12-10', off: true }, ana.cookie)).status).toBe(200); // twice is fine
    const refused = await put({ staffId: ana.staffId, day: '2026-12-11', off: true }, ben.cookie);
    expect(refused.status).toBe(403);
    expect(await refused.json()).toMatchObject({ error: 'not_yours' });
    expect(await get('?from=2026-12-01&to=2026-12-31')).toEqual([{ staffId: ana.staffId, day: '2026-12-10' }]);
    await put({ staffId: ana.staffId, day: '2026-12-10', off: false }, ana.cookie);
    expect(await get('?from=2026-12-01&to=2026-12-31')).toEqual([]);
  });

  it('an admin sets anyone’s; a bad day, range or person is refused', async () => {
    const ana = await staffAs('ana');
    expect((await put({ staffId: ana.staffId, day: '2026-12-10', off: true }, ownerCookie)).status).toBe(200);
    expect((await put({ staffId: ana.staffId, day: '2026-02-30', off: true }, ownerCookie)).status).toBe(400);
    expect((await put({ staffId: 'ghost', day: '2026-12-10', off: true }, ownerCookie)).status).toBe(400);
    expect((await get('?from=2026-12-01&to=2026-12-31')).length).toBe(1);
    expect((await f.call('GET', `${API}/gyms/sst/days-off?from=2026-12-01&to=nope`, undefined, ownerCookie)).status).toBe(400);
    expect((await f.call('GET', `${API}/gyms/sst/days-off`, undefined, ownerCookie)).status).toBe(400);
  });

  it('filters by range, inclusive', async () => {
    const ana = await staffAs('ana');
    for (const d of ['2026-12-09', '2026-12-10', '2026-12-12', '2026-12-13']) await put({ staffId: ana.staffId, day: d, off: true }, ana.cookie);
    expect((await get('?from=2026-12-10&to=2026-12-12')).map((r: { day: string }) => r.day)).toEqual(['2026-12-10', '2026-12-12']);
  });
});

describe('calendar', () => {
  const cal = (q: string, cookie = ownerCookie) => f.call('GET', `${API}/gyms/sst/calendar${q}`, undefined, cookie);

  it('an empty month is an empty list', async () => {
    const res = await cal('?from=2026-12-01&to=2026-12-31');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ days: [], names: {} });
  });

  it('refuses a bad or too long range', async () => {
    expect((await cal('?from=2026-12-01&to=2026-11-01')).status).toBe(400);
    expect((await cal('?from=2026-12-01&to=2027-02-15')).status).toBe(400); // 76 days
    expect((await cal('?from=2026-12-01&to=2027-01-31')).status).toBe(200); // 61 days apart
    expect((await cal('?from=2026-12-01&to=2027-02-01')).status).toBe(200); // 62 days apart: the limit
    expect((await cal('?from=2026-12-01&to=2027-02-02')).status).toBe(400); // 63
    expect((await cal('?from=2026-12-01')).status).toBe(400);
    expect((await cal('?from=2026-12-xx&to=2026-12-05')).status).toBe(400);
  });

  it('lists only days with sets, days off or open tasks due; a day off with held slots is a conflict', async () => {
    const ana = await staffAs('ana');
    const ben = await staffAs('ben');
    const noon = (d: string) => Date.parse(`${d}T18:00:00Z`);
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('sa', 'sst', 'w1', 'a', ${noon('2026-12-10')}, 'pending', 1)`);
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('sp', 'sst', 'w2', 'p', ${noon('2026-12-10')}, 'past', 1)`);
    const climb = (id: string, extra: string) =>
      f.db.exec(`insert into setter_climbs (id, set_id, wall_id, status, created_at, updated_at${extra ? ', ' + extra.split('|')[0] : ''}) values ('${id}', 'sa', 'w1', 1, 1, 1${extra ? ', ' + extra.split('|')[1] : ''})`);
    climb('k1', `claimed_by|'${ana.staffId}'`);
    climb('k2', `claimed_by|'${ana.staffId}'`);
    climb('k3', `claimed_by|'${ben.staffId}'`);
    climb('k4', '');
    climb('k5', `stripped_at|5`);
    climb('k6', `deleted_at|5`);
    await f.call('PUT', `${API}/gyms/sst/days-off`, { staffId: ana.staffId, day: '2026-12-10', off: true }, ana.cookie);
    await f.call('PUT', `${API}/gyms/sst/days-off`, { staffId: ben.staffId, day: '2026-12-11', off: true }, ben.cookie);
    await f.call('PUT', `${API}/gyms/sst/days-off`, { staffId: ben.staffId, day: '2027-01-30', off: true }, ben.cookie); // out of range
    await add({ kind: 'strip', title: 'one', dueDay: '2026-12-12' });
    await add({ kind: 'strip', title: 'two', dueDay: '2026-12-12' });
    const done = await (await add({ kind: 'strip', title: 'done', dueDay: '2026-12-14' })).json();
    await f.call('POST', `${API}/tasks/${done.id}/done`, {}, ownerCookie);
    await add({ kind: 'strip', title: 'no date' });
    const { days, names } = await (await cal('?from=2026-12-01&to=2026-12-31')).json();
    expect(days.map((d: { day: string }) => d.day)).toEqual(['2026-12-10', '2026-12-11', '2026-12-12']);
    expect(days[0]).toMatchObject({
      off: [ana.staffId],
      tasks: 0,
      conflicts: ['ana is off but holds 2 slots'],
      sets: [{ wallId: 'w1', status: 'pending', slots: 4, taken: 3 }],
    });
    expect(days[0].sets[0].wallName).toEqual(expect.any(String));
    expect(days[1]).toMatchObject({ off: [ben.staffId], sets: [], tasks: 0, conflicts: [] });
    expect(days[2]).toMatchObject({ off: [], sets: [], tasks: 2, conflicts: [] });
    expect(names).toMatchObject({ [ana.staffId]: 'ana', [ben.staffId]: 'ben' });
  });

  it('shows when walls come due; an overdue wall shows on today, only when today is in range', async () => {
    const t = today();
    const noon = (d: string) => Date.parse(`${d}T18:00:00Z`);
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values
      ('z3', 'sst', 'Slab', '[]', '{}', 2), ('z4', 'sst', 'Roof', '[]', '{}', 3)`);
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values
      ('c1', 'sst', 'w1', 'a', ${noon(shift(t, -20))}, 'current', 1),
      ('c2', 'sst', 'w2', 'b', ${noon(shift(t, -70))}, 'current', 1),
      ('c3', 'sst', 'z3', 'c', ${noon(shift(t, -70))}, 'current', 1)`); // z4 has nothing up
    f.db.exec(`insert into setter_walls (wall_id, rotation_weeks, stretch_size) values ('w1', 4, 4), ('z3', 0, 4)`); // w2 follows the gym's 8 weeks
    const { days } = await (await cal(`?from=${shift(t, -3)}&to=${shift(t, 20)}`)).json();
    expect(days.map((d: { day: string; due: string[] }) => [d.day, d.due])).toEqual([
      [t, [pieceName('sst', 'Cave')]], // 70 days up on an 8-week rotation: 14 days over
      [shift(t, 8), [pieceName('sst', 'The Arch')]], // 20 days up on 4 weeks
    ]);
    expect(days[0]).toMatchObject({ sets: [], off: [], tasks: 0, conflicts: [] });
    expect(days.map((d: { dueWalls: unknown }) => d.dueWalls)).toEqual([[{ id: 'w2', name: pieceName('sst', 'Cave'), ageDays: 70, rotationWeeks: 8 }], [{ id: 'w1', name: pieceName('sst', 'The Arch'), ageDays: 20, rotationWeeks: 4 }]]); // the same walls, with ids, age and rotation
    const later = await (await cal(`?from=${shift(t, 1)}&to=${shift(t, 20)}`)).json();
    expect(later.days.map((d: { day: string; due: string[] }) => [d.day, d.due])).toEqual([[shift(t, 8), [pieceName('sst', 'The Arch')]]]);
  });

  it('says "1 slot" for one', async () => {
    const ana = await staffAs('ana');
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('sa', 'sst', 'w1', 'a', ${Date.parse('2026-12-10T18:00:00Z')}, 'current', 1)`);
    f.db.exec(`insert into setter_climbs (id, set_id, wall_id, status, claimed_by, created_at, updated_at) values ('k1', 'sa', 'w1', 1, '${ana.staffId}', 1, 1)`);
    await f.call('PUT', `${API}/gyms/sst/days-off`, { staffId: ana.staffId, day: '2026-12-10', off: true }, ana.cookie);
    const { days } = await (await cal('?from=2026-12-10&to=2026-12-10')).json();
    expect(days[0].conflicts).toEqual(['ana is off but holds 1 slot']);
  });
});
