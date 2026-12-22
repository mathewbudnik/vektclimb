// Strip, delete and the Assignment page.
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
    ('c1', 's1', 'p1', 0, 10, 0, 'V4', 4, '#7f0f7e', '#7f0f7e', '["holds-crimp"]', 0),
    ('c2', 's1', 'p2', 1, 30, 0, 'V2', 2, '#389867', '#389867', '[]', 0),
    ('c3', 's1', 'p3', 2, 50, 0, 'V6', 6, '#7f0f7e', '#7f0f7e', '[]', 0)`);
  await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie);
});

const wall = async () => (await f.call('GET', '/api/setter/walls/w1', undefined, cookie)).json();
const mapGrades = async () =>
  ((await (await f.call('GET', '/api/gyms/sst')).json()).climbs as { wallId: string; grade: string }[]).filter((c) => c.wallId === 'w1').map((c) => c.grade);
const colorId = (hex: string) => (f.db.prepare('select id from setter_colors where hex = ?').get(hex) as { id: string }).id;

describe('strip', () => {
  it('strips one colour and leaves the rest on the map', async () => {
    const w = await wall();
    const res = await f.call('POST', '/api/setter/climbs/strip', { setId: w.current.id, colorIds: [colorId('#7f0f7e')] }, cookie);
    expect(await res.json()).toEqual({ stripped: 2, wallStripped: false });
    expect(await mapGrades()).toEqual(['V2']);
    const after = await wall();
    expect(after.current.climbs.filter((c: { stripped: boolean }) => c.stripped)).toHaveLength(2);
  });

  it('strips by tag', async () => {
    const w = await wall();
    await f.call('POST', '/api/setter/climbs/strip', { setId: w.current.id, tags: ['holds-crimp'] }, cookie);
    expect(await mapGrades()).toEqual(['V2', 'V6']);
  });

  it('stripping the last climbs ends the set and the wall shows bare', async () => {
    const w = await wall();
    const ids = w.current.climbs.map((c: { id: string }) => c.id);
    const res = await f.call('POST', '/api/setter/climbs/strip', { ids }, cookie);
    expect(await res.json()).toEqual({ stripped: 3, wallStripped: true });
    expect(await mapGrades()).toEqual([]);
    expect(f.db.prepare("select status from sets where id = 's1'").get()).toEqual({ status: 'archived' });
    const after = await wall();
    expect(after.current).toBeNull();
    expect(after.past).toHaveLength(1);
  });

  it('refuses another gym’s setter', async () => {
    f.db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values ('m', 'memorial', 'Memorial', 'America/Chicago', 0, 0, '{}', '{}')`);
    const s = await f.signIn('other');
    f.addStaff(s.email, 'admin', 'm');
    const w = await wall();
    expect((await f.call('POST', '/api/setter/climbs/strip', { ids: [w.current.climbs[0].id] }, s.cookie)).status).toBe(403);
  });
});

describe('signed out', () => {
  it('is told to sign in before anything about the ids', async () => {
    const made = crypto.randomUUID();
    expect((await f.call('POST', '/api/setter/climbs/strip', { ids: [made] })).status).toBe(401);
    expect((await f.call('POST', '/api/setter/climbs/strip', { setId: made, tags: ['holds-crimp'] })).status).toBe(401);
    expect((await f.call('DELETE', `/api/setter/climbs/${made}`)).status).toBe(401);
    expect((await f.call('GET', `/api/setter/climbs/${made}`)).status).toBe(401);
    expect((await f.call('GET', `/api/setter/climbs/${made}/walls`)).status).toBe(401);
    expect((await f.call('PUT', `/api/setter/climbs/${made}`, {})).status).toBe(401);
    expect((await f.call('POST', `/api/setter/climbs/${made}/publish`, {})).status).toBe(401);
  });
});

describe('delete', () => {
  it('removes the climb from the set and the map', async () => {
    const w = await wall();
    const res = await f.call('DELETE', `/api/setter/climbs/${w.current.climbs[0].id}`, undefined, cookie);
    expect(res.status).toBe(200);
    expect(await mapGrades()).toEqual(['V2', 'V6']);
    expect((await wall()).current.climbs).toHaveLength(2);
  });
});

describe('a past set', () => {
  it('refuses to strip or delete its climbs', async () => {
    const w = await wall();
    f.db.exec(`update setter_sets set status = 'past', ended_at = ${NOW} where id = '${w.current.id}'`);
    const [a, b] = w.current.climbs.map((c: { id: string }) => c.id);
    const strip = await f.call('POST', '/api/setter/climbs/strip', { ids: [a] }, cookie);
    expect(strip.status).toBe(409);
    expect(await strip.json()).toEqual({ error: 'not_editable' });
    expect((await f.call('POST', '/api/setter/climbs/strip', { setId: w.current.id, tags: ['holds-crimp'] }, cookie)).status).toBe(409);
    const del = await f.call('DELETE', `/api/setter/climbs/${b}`, undefined, cookie);
    expect(del.status).toBe(409);
    expect(f.db.prepare('select count(*) as n from setter_climbs where stripped_at is not null or deleted_at is not null').get()).toEqual({ n: 0 });
    expect(f.db.prepare('select count(*) as n from climbs where removed_at is not null').get()).toEqual({ n: 0 });
  });
});

describe('assignment', () => {
  it('lists the sets on a day with their climbs', async () => {
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date(NOW));
    const dates = await (await f.call('GET', '/api/setter/gyms/sst/set-dates', undefined, cookie)).json();
    expect(dates).toEqual([day]);
    const a = await (await f.call('GET', `/api/setter/gyms/sst/assignment?date=${day}`, undefined, cookie)).json();
    expect(a.date).toBe(day);
    expect(a.sets).toHaveLength(1);
    expect(a.sets[0].wall).toEqual({ id: 'w1', name: 'The Arch' });
    expect(a.sets[0].set.climbs).toHaveLength(3);
  });
});

describe('while the wall is publishing', () => {
  const planned = async () =>
    (await (await f.call('POST', '/api/setter/walls/w1/sets', { name: 'Next', setDate: NOW, distribution: [{ colorId: colorId('#389867'), counts: { '3': 3 } }], setNow: false }, cookie)).json()) as { id: string; climbs: { id: string }[] };
  /** Runs `act` once, just before the first batch that has `sql` in it is written. */
  const beforeBatch = (sql: RegExp, act: () => Promise<unknown>) => {
    const db = f.env.DB;
    const [prepare, batch] = [db.prepare.bind(db), db.batch.bind(db)];
    let armed = false;
    let done = false;
    db.prepare = ((q: string) => ((armed ||= !done && sql.test(q)), prepare(q))) as typeof db.prepare;
    db.batch = (async (list: D1PreparedStatement[]) => {
      if (armed && !done) {
        done = true;
        await act();
      }
      return batch(list);
    }) as typeof db.batch;
  };
  const strip = (ids: string[]) => f.call('POST', '/api/setter/climbs/strip', { ids }, cookie);

  it('climbs stripped or deleted after the publish read them do not stay on the map', async () => {
    const p = await planned();
    beforeBatch(/SET status = 'current', published_at/, async () => {
      await strip([p.climbs[0]!.id]);
      await f.call('DELETE', `/api/setter/climbs/${p.climbs[1]!.id}`, undefined, cookie);
    });
    expect((await f.call('POST', `/api/setter/sets/${p.id}/publish`, {}, cookie)).status).toBe(200);
    expect(await mapGrades()).toEqual(['V3']);
  });

  it('a strip that read the climb before it went up still takes it down', async () => {
    const p = await planned();
    beforeBatch(/UPDATE setter_climbs SET stripped_at/, () => f.call('POST', `/api/setter/sets/${p.id}/publish`, {}, cookie));
    expect((await strip([p.climbs[0]!.id])).status).toBe(200);
    expect(await mapGrades()).toEqual(['V3', 'V3']);
  });

  it('stripping the last of the old climbs does not end the set that just went up', async () => {
    const old = (await wall()).current.climbs.map((c: { id: string }) => c.id);
    const p = await planned();
    const prepare = f.env.DB.prepare.bind(f.env.DB);
    let left = 1;
    // the publish lands between the strip finding the wall bare and ending its set
    f.env.DB.prepare = ((q: string) => {
      const s = prepare(q);
      if (!/SELECT id, started_at, turf_started_at FROM sets/.test(q) || left-- !== 1) return s;
      const bind = s.bind.bind(s);
      return { ...s, bind: (...a: unknown[]) => ({ ...bind(...a), first: async () => (await f.call('POST', `/api/setter/sets/${p.id}/publish`, {}, cookie), bind(...a).first()) }) };
    }) as typeof f.env.DB.prepare;
    expect((await strip(old)).status).toBe(200);
    expect(await mapGrades()).toEqual(['V3', 'V3', 'V3']);
    expect((await wall()).current.id).toBe(p.id);
  });
});
