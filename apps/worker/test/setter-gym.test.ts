// GET /api/setter/gyms/:slug, colours, and taking a gym over from Plastic.
import { beforeEach, describe, expect, it } from 'vitest';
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
});

const gym = async () => (await f.call('GET', '/api/setter/gyms/sst', undefined, cookie)).json();

describe('gym', () => {
  it('lists walls with climb counts and staleness before adoption', async () => {
    const g = await gym();
    expect(g).toMatchObject({ slug: 'sst', runByVekt: false, role: 'admin', staleWeeks: 8 });
    expect(g.walls).toEqual([
      { id: 'w1', name: 'The Arch', setDate: NOW - 70 * DAY, climbs: 2, pending: false, stale: true },
      { id: 'w2', name: 'Cave', setDate: null, climbs: 0, pending: false, stale: false },
    ]);
  });
});

describe('adopt', () => {
  it('copies colours, live sets and climbs into the setter tables once', async () => {
    const res = await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie);
    expect(res.status).toBe(200);
    const g = await gym();
    expect(g.runByVekt).toBe(true);
    expect(g.colors).toEqual([expect.objectContaining({ name: 'Purple', hex: '#7f0f7e', hex2: null })]);
    const rows = f.db.prepare('select live_climb_id, grade, status, tags_json, color_id from setter_climbs order by live_climb_id').all() as Record<string, unknown>[];
    expect(rows).toEqual([
      { live_climb_id: 'c1', grade: 4, status: 5, tags_json: '["holds-crimp"]', color_id: g.colors[0].id },
      { live_climb_id: 'c2', grade: null, status: 5, tags_json: '[]', color_id: g.colors[0].id },
    ]);
    expect(f.db.prepare("select status, live_set_id from setter_sets").all()).toEqual([{ status: 'current', live_set_id: 's1' }]);
    expect((await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie)).status).toBe(409);
  });

  it('only an admin can adopt or change colours', async () => {
    const s = await f.signIn('sam');
    f.addStaff(s.email, 'setter');
    expect((await f.call('POST', '/api/setter/gyms/sst/adopt', {}, s.cookie)).status).toBe(403);
    expect((await f.call('POST', '/api/setter/gyms/sst/colors', { name: 'Blue', hex: '#376bfb' }, s.cookie)).status).toBe(403);
  });

  it('a head setter can neither adopt nor hand back: only the owner', async () => {
    const h = await f.signIn('hana');
    f.addStaff(h.email, 'admin');
    const adopt = await f.call('POST', '/api/setter/gyms/sst/adopt', {}, h.cookie);
    expect(adopt.status).toBe(403);
    expect(await adopt.json()).toEqual({ error: 'owner_only' });
    expect(f.db.prepare('select count(*) as n from setter_sets').get()).toEqual({ n: 0 });
    await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie);
    const back = await f.call('POST', '/api/setter/gyms/sst/hand-back', {}, h.cookie);
    expect(back.status).toBe(403);
    expect(await back.json()).toEqual({ error: 'owner_only' });
    expect((await gym()).runByVekt).toBe(true);
  });
});

describe('hand back to Plastic', () => {
  const runByVekt = () => (f.db.prepare("select run_by_vekt from setter_gyms where gym_id = 'sst'").get() as { run_by_vekt: number }).run_by_vekt;

  it('gives the gym back to the Plastic sync and makes its next turn a full read', async () => {
    await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie);
    f.kv.set('sync/sst/state', JSON.stringify({ fingerprint: 'old', fullAt: NOW }));
    f.kv.set('sync/sst/pending-strips', '["w1"]');
    const res = await f.call('POST', '/api/setter/gyms/sst/hand-back', {}, cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(runByVekt()).toBe(0);
    expect(f.kv.has('sync/sst/state')).toBe(false);
    expect(f.kv.has('sync/sst/pending-strips')).toBe(false);
    // the setter tables stay for a later adopt to catch up
    expect(f.db.prepare('select count(*) as n from setter_climbs').get()).toEqual({ n: 2 });
    expect((await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie)).status).toBe(200);
  });

  it('clears the sync state before the gym is Plastic\'s again, and after', async () => {
    await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie);
    f.kv.set('sync/sst/state', JSON.stringify({ fingerprint: 'old', fullAt: NOW }));
    f.kv.set('sync/sst/pending-strips', '["w1"]');
    const atUpdate: boolean[] = [];
    const prepare = f.env.DB.prepare.bind(f.env.DB);
    f.env.DB.prepare = ((sql: string) => {
      if (sql.startsWith('UPDATE setter_gyms SET run_by_vekt = 0')) {
        atUpdate.push(f.kv.has('sync/sst/state') || f.kv.has('sync/sst/pending-strips'));
        f.kv.set('sync/sst/state', JSON.stringify({ fingerprint: 'old', fullAt: NOW })); // a turn wrote it back in between
      }
      return prepare(sql);
    }) as typeof f.env.DB.prepare;
    expect((await f.call('POST', '/api/setter/gyms/sst/hand-back', {}, cookie)).status).toBe(200);
    expect(atUpdate).toEqual([false]);
    expect(f.kv.has('sync/sst/state')).toBe(false);
  });

  it('is refused while any area is open', async () => {
    await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie);
    f.db.exec(`insert into setter_jobs (id, gym_id, state, doc_json, created_by, created_at, updated_at, down_at) values
      ('j1', 'sst', 'open', '{}', 'u', 0, 0, 0), ('j2', 'sst', 'open', '{}', 'u', 0, 0, 0), ('j3', 'sst', 'up', '{}', 'u', 0, 0, 0)`);
    f.kv.set('sync/sst/state', '{}');
    const res = await f.call('POST', '/api/setter/gyms/sst/hand-back', {}, cookie);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'open_jobs', open: 2 });
    expect(runByVekt()).toBe(1);
    expect(f.kv.has('sync/sst/state')).toBe(true);
  });

  it('at a gym Plastic already runs it answers ok and leaves the sync alone (a second press)', async () => {
    f.kv.set('sync/sst/state', '{}');
    expect((await f.call('POST', '/api/setter/gyms/sst/hand-back', {}, cookie)).status).toBe(200);
    expect(f.kv.has('sync/sst/state')).toBe(true);
  });
});

describe('colours', () => {
  it('adds and edits a colour', async () => {
    const add = await (await f.call('POST', '/api/setter/gyms/sst/colors', { name: 'Blue', hex: '#376bfb', gradeStart: 2, gradeEnd: 4 }, cookie)).json();
    expect(add).toEqual([expect.objectContaining({ name: 'Blue', hex: '#376bfb', gradeStart: 2, gradeEnd: 4 })]);
    const edit = await (await f.call('PUT', `/api/setter/gyms/sst/colors/${add[0].id}`, { name: 'Dark blue', hex: '#1d3a8a', gradeStart: 3, gradeEnd: 5 }, cookie)).json();
    expect(edit).toEqual([expect.objectContaining({ name: 'Dark blue', hex: '#1d3a8a', gradeStart: 3, gradeEnd: 5 })]);
  });

  it('a new hex reaches the climbs already on the map', async () => {
    await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie);
    const purple = (await gym()).colors[0].id;
    f.db.exec("update climbs set removed_at = 1 where id = 'c2'");
    // a climb of a set that came down keeps the colour it had
    f.db.exec(`insert into sets (id, wall_id, status, started_at, ended_at) values ('s0', 'w2', 'archived', ${NOW - 200 * DAY}, ${NOW - 100 * DAY})`);
    f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, set_at, style_tags_json, is_feature) values
      ('c0', 's0', 'p0', 0, 10, 20, 'V1', 1, '#7f0f7e', '#7f0f7e', ${NOW - 200 * DAY}, '[]', 0)`);
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('ss0', 'sst', 'w2', 'Old', ${NOW - 200 * DAY}, 'past', 0)`);
    f.db.prepare("insert into setter_climbs (id, set_id, wall_id, color_id, live_climb_id, created_at, updated_at) values ('sc0', 'ss0', 'w2', ?, 'c0', 0, 0)").run(purple);
    expect((await f.call('PUT', `/api/setter/gyms/sst/colors/${purple}`, { name: 'Purple', hex: '#6a0dad', hex2: '#ffffff' }, cookie)).status).toBe(200);
    expect(f.db.prepare('select id, hold_color, hold_color2 from climbs order by id').all()).toEqual([
      { id: 'c0', hold_color: '#7f0f7e', hold_color2: '#7f0f7e' },
      { id: 'c1', hold_color: '#6a0dad', hold_color2: '#ffffff' },
      { id: 'c2', hold_color: '#7f0f7e', hold_color2: '#7f0f7e' },
    ]);
    await f.call('PUT', `/api/setter/gyms/sst/colors/${purple}`, { name: 'Purple', hex: '#6a0dad' }, cookie);
    expect(f.db.prepare("select hold_color, hold_color2 from climbs where id = 'c1'").get()).toEqual({ hold_color: '#6a0dad', hold_color2: '#6a0dad' });
  });

  it('a colour edit at a gym Plastic still runs leaves the map alone', async () => {
    await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie);
    const purple = (await gym()).colors[0].id;
    f.db.exec("update setter_gyms set run_by_vekt = 0 where gym_id = 'sst'");
    expect((await f.call('PUT', `/api/setter/gyms/sst/colors/${purple}`, { name: 'Purple', hex: '#6a0dad' }, cookie)).status).toBe(200);
    expect((await gym()).colors[0].hex).toBe('#6a0dad');
    expect(f.db.prepare('select id, hold_color from climbs order by id').all()).toEqual([
      { id: 'c1', hold_color: '#7f0f7e' },
      { id: 'c2', hold_color: '#7f0f7e' },
    ]);
  });
});
