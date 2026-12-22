// Stage 4, task 1: POST /climbs/tag adds or removes style tags on many climbs in one request and one D1 batch.
import { beforeEach, describe, expect, it } from 'vitest';
import { NOW, addMemorial } from './sets-fixture';
import { dayRev, owner, setterFixture, type SetterFixture } from './setter-fixture';

const DATE = '2026-11-18';
const API = '/api/setter';

type Who = { cookie: string; staffId: string };
let f: SetterFixture;
let ownerCookie: string;
let ana: Who;
let ben: Who;
let setId: string;
let slots: string[]; // w1's pending slot ids

const staffAs = async (name: string): Promise<Who> => {
  const s = await f.signIn(name);
  const staffId = crypto.randomUUID();
  f.db.prepare('insert into setter_staff (id, gym_id, email, name, role, added_at) values (?, ?, ?, ?, ?, 0)').run(staffId, 'sst', s.email, name, 'setter');
  return { cookie: s.cookie, staffId };
};
const tag = (body: unknown, cookie = ownerCookie) => f.call('POST', `${API}/climbs/tag`, body, cookie);
const row = (id: string) => f.db.prepare('select tags_json, version, updated_at from setter_climbs where id = ?').get(id) as { tags_json: string; version: number; updated_at: number };
const tags = (id: string) => JSON.parse(row(id).tags_json) as string[];

beforeEach(async () => {
  f = setterFixture();
  ownerCookie = (await owner(f)).cookie;
  f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]' where id = 'w1'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature)
    values ('c1', 's1', 'p1', 0, 10, 20, 'V4', 4, '#7f0f7e', '#7f0f7e', '[]', 0)`);
  await f.call('POST', `${API}/gyms/sst/adopt`, {}, ownerCookie);
  const list = await (await f.call('POST', `${API}/gyms/sst/colors`, { name: 'Green', hex: '#22aa44' }, ownerCookie)).json();
  const green = list.find((c: { name: string }) => c.name === 'Green').id as string;
  f.db.exec(`update setter_sets set set_date = ${NOW - 30 * 86_400_000}`);
  const put = await f.call('PUT', `${API}/gyms/sst/day/${DATE}`, { rev: await dayRev(f, 'sst', DATE, ownerCookie), walls: [{ wallId: 'w1', distribution: [{ colorId: green, counts: { '3': 3 } }] }] }, ownerCookie);
  const d = await put.json();
  setId = d.walls[0].set.id;
  slots = d.walls[0].set.climbs.map((c: { id: string }) => c.id);
  ana = await staffAs('ana');
  ben = await staffAs('ben');
});

describe('bulk tagging', () => {
  it('adds a tag to several climbs, bumping each version', async () => {
    const res = await tag({ ids: slots, add: ['holds-crimp'] });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ changed: slots, skipped: [] });
    for (const id of slots) expect(row(id)).toMatchObject({ tags_json: '["holds-crimp"]', version: 2 });
  });

  it('answers with each changed climb’s new version and tags, so the page can update its copy (audit S1)', async () => {
    const res = await (await tag({ ids: [slots[0]], add: ['holds-crimp'] })).json();
    expect(res.saved).toEqual([{ id: slots[0], version: 2, tags: ['holds-crimp'] }]);
    const none = await (await tag({ ids: [slots[0]], add: ['holds-crimp'] })).json();
    expect(none.saved).toEqual([]);
  });

  it('adds a tag named twice once (audit S6)', async () => {
    await tag({ ids: [slots[0]], add: ['holds-crimp', 'holds-crimp'] });
    expect(tags(slots[0]!)).toEqual(['holds-crimp']);
  });

  it('refuses to take a climb past 30 tags, as the climb editor does, and writes nothing (audit S6)', async () => {
    const many = Array.from({ length: 29 }, (_, i) => String(i + 1));
    f.db.prepare('update setter_climbs set tags_json = ? where id = ?').run(JSON.stringify(many), slots[0]!);
    const res = await tag({ ids: [slots[0], slots[1]], add: ['holds-crimp', 'holds-pinch'] });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid', field: 'tags' });
    expect(tags(slots[0]!)).toEqual(many);
    expect(tags(slots[1]!)).toEqual([]);
  });

  it('changes nothing, and bumps no version, when the tags are already as asked (Focus 4)', async () => {
    await tag({ ids: slots, add: ['holds-crimp'] });
    const again = await (await tag({ ids: slots, add: ['holds-crimp'], remove: ['holds-pinch'] })).json();
    expect(again).toMatchObject({ changed: [], skipped: [] });
    for (const id of slots) expect(row(id)).toMatchObject({ tags_json: '["holds-crimp"]', version: 2 });
  });

  it('removes a tag, keeping the order of the rest; adds go after, in the tag list order', async () => {
    const id = slots[0]!;
    await tag({ ids: [id], add: ['holds-sloper', 'holds-crimp'] });
    const first = tags(id);
    expect(first).toHaveLength(2);
    await tag({ ids: [id], add: ['holds-pinch'], remove: [first[0]!] });
    expect(tags(id)).toEqual([first[1], 'holds-pinch']);
    expect(row(id).version).toBe(3);
  });

  it('reaches the live climb on the climber map (Focus 3)', async () => {
    const live = f.db.prepare("select id from setter_climbs where live_climb_id = 'c1'").get() as { id: string };
    expect(await (await tag({ ids: [live.id], add: ['holds-crimp'] })).json()).toMatchObject({ changed: [live.id], skipped: [] });
    expect(f.db.prepare("select style_tags_json from climbs where id = 'c1'").get()).toEqual({ style_tags_json: '["holds-crimp"]' });
    await tag({ ids: [live.id], remove: ['holds-crimp'] });
    expect(f.db.prepare("select style_tags_json from climbs where id = 'c1'").get()).toEqual({ style_tags_json: '[]' });
  });

  it('skips a taken pending slot held by another setter; the holder and an admin change it', async () => {
    await f.call('POST', `${API}/sets/${setId}/stretches/0/claim`, {}, ana.cookie);
    await f.call('POST', `${API}/climbs/${slots[0]}/take`, { stretch: 0, pos: 0, tag: null }, ana.cookie);
    const pool = slots[1]!;
    const refused = await (await tag({ ids: [slots[0], pool], add: ['holds-crimp'] }, ben.cookie)).json();
    expect(refused).toMatchObject({ changed: [pool], skipped: [{ id: slots[0], reason: 'not_yours' }] });
    expect(tags(slots[0]!)).toEqual([]);
    expect((await (await tag({ ids: [slots[0]], add: ['holds-crimp'] }, ana.cookie)).json()).changed).toEqual([slots[0]]);
    expect((await (await tag({ ids: [slots[0]], add: ['holds-pinch'] })).json()).changed).toEqual([slots[0]]);
  });

  it('skips unknown, stripped and past-set climbs as not_found', async () => {
    const live = f.db.prepare("select id from setter_climbs where live_climb_id = 'c1'").get() as { id: string };
    const stripped = slots[0]!;
    f.db.prepare('update setter_climbs set stripped_at = 1 where id = ?').run(stripped);
    f.db.prepare("update setter_sets set status = 'past' where id = (select set_id from setter_climbs where id = ?)").run(live.id);
    const res = await (await tag({ ids: ['nope', stripped, live.id, slots[1]], add: ['holds-crimp'] })).json();
    expect(res.changed).toEqual([slots[1]]);
    expect(res.skipped).toEqual([
      { id: 'nope', reason: 'not_found' },
      { id: stripped, reason: 'not_found' },
      { id: live.id, reason: 'not_found' },
    ]);
  });

  it('skips a climb saved by someone else between the read and the batch, and leaves its live climb alone', async () => {
    const live = f.db.prepare("select id from setter_climbs where live_climb_id = 'c1'").get() as { id: string };
    const real = f.env.DB.batch.bind(f.env.DB);
    f.env.DB.batch = ((stmts: D1PreparedStatement[]) => {
      f.db.prepare("update setter_climbs set tags_json = '[\"holds-jug\"]', version = version + 1 where id = ?").run(live.id);
      return real(stmts);
    }) as typeof f.env.DB.batch;
    const res = await (await tag({ ids: [live.id, slots[0]], add: ['holds-crimp'] })).json();
    f.env.DB.batch = real;
    expect(res).toMatchObject({ changed: [slots[0]], skipped: [{ id: live.id, reason: 'stale' }] });
    expect(res.saved.map((x: { id: string }) => x.id)).toEqual([slots[0]]);
    expect(row(live.id)).toMatchObject({ tags_json: '["holds-jug"]', version: 2 });
    expect(f.db.prepare("select style_tags_json from climbs where id = 'c1'").get()).toEqual({ style_tags_json: '[]' });
    expect(tags(slots[0]!)).toEqual(['holds-crimp']);
  });

  it('skips a soft-deleted climb as not_found', async () => {
    f.db.prepare('update setter_climbs set deleted_at = 1 where id = ?').run(slots[0]!);
    const res = await (await tag({ ids: [slots[0], slots[1]], add: ['holds-crimp'] })).json();
    expect(res).toMatchObject({ changed: [slots[1]], skipped: [{ id: slots[0], reason: 'not_found' }] });
  });

  it('answers a signed-out caller 401 even with ids from two gyms', async () => {
    addMemorial(f.db);
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('m-set', 'memorial', 'memorial-w1', 'M', 0, 'current', 0)`);
    f.db.exec(`insert into setter_climbs (id, set_id, wall_id, created_at, updated_at) values ('m-climb', 'm-set', 'memorial-w1', 0, 0)`);
    expect((await f.call('POST', `${API}/climbs/tag`, { ids: [slots[0], 'm-climb'], add: ['holds-crimp'] })).status).toBe(401);
  });

  it('refuses ids from two gyms', async () => {
    addMemorial(f.db);
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('m-set', 'memorial', 'memorial-w1', 'M', 0, 'current', 0)`);
    f.db.exec(`insert into setter_climbs (id, set_id, wall_id, created_at, updated_at) values ('m-climb', 'm-set', 'memorial-w1', 0, 0)`);
    const res = await tag({ ids: [slots[0], 'm-climb'], add: ['holds-crimp'] });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'mixed_gyms' });
    expect(tags(slots[0]!)).toEqual([]);
  });

  it('refuses a signed-out caller, a non-staff caller and a bad tag', async () => {
    expect((await f.call('POST', `${API}/climbs/tag`, { ids: slots, add: ['holds-crimp'] })).status).toBe(401);
    const cara = await f.signIn('cara');
    expect((await tag({ ids: slots, add: ['holds-crimp'] }, cara.cookie)).status).toBe(403);
    expect((await tag({ ids: slots, add: ['nope'] })).status).toBe(400);
    expect((await tag({ ids: [], add: ['holds-crimp'] })).status).toBe(400);
  });

  it('tags 60 climbs in one request and one D1 batch (Focus 2)', async () => {
    const base = slots[0]!;
    for (let i = 0; i < 57; i++) {
      f.db.exec(`insert into setter_climbs (id, set_id, wall_id, color_id, grade, created_at, updated_at)
        select 'x${i}', set_id, wall_id, color_id, grade, 0, 0 from setter_climbs where id = '${base}'`);
    }
    const ids = [...slots, ...Array.from({ length: 57 }, (_, i) => `x${i}`)];
    expect(ids).toHaveLength(60);
    const real = f.env.DB.batch.bind(f.env.DB);
    let batches = 0;
    f.env.DB.batch = ((stmts: D1PreparedStatement[]) => (batches++, real(stmts))) as typeof f.env.DB.batch;
    const res = await tag({ ids, add: ['movement-drop-knee'] });
    f.env.DB.batch = real;
    expect(res.status).toBe(200);
    expect((await res.json()).changed).toHaveLength(60);
    expect(batches).toBe(1);
    expect(tags('x56')).toEqual(['movement-drop-knee']);
  });
});
