// Task 2: climbs take a gym's own tags (checked against the gym), and climbers still get only the 18 skills.
import { beforeEach, describe, expect, it } from 'vitest';
import type { ClimbEdit, SetterClimb, SetterTag } from '@vekt/shared';
import { NOW } from './sets-fixture';
import { dayRev, owner, setterFixture, type SetterFixture } from './setter-fixture';
import { addLiveClimb } from '../src/setter/publish';

const API = '/api/setter';
let f: SetterFixture;
let cookie: string;
let gymKey: string;
let gymTagId: string;
let ids: string[]; // setter climb ids of c1, c2

beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
  f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]' where id = 'w1'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
  for (const [i, id] of ['c1', 'c2'].entries())
    f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature)
      values ('${id}', 's1', 'p${i}', ${i}, 10, 20, 'V4', 4, '#7f0f7e', '#7f0f7e', '[]', 0)`);
  await f.call('POST', `${API}/gyms/sst/adopt`, {}, cookie);
  ids = (f.db.prepare("select id from setter_climbs order by live_climb_id").all() as { id: string }[]).map((r) => r.id);
  const made = (await (await f.call('POST', `${API}/gyms/sst/tags`, { name: 'League Boulder', type: 'general', color: '#aa2200', icon: 'star' }, cookie)).json()) as SetterTag[];
  const t = made.find((x) => x.name === 'League Boulder')!;
  gymKey = t.key;
  gymTagId = t.id;
});

const bulk = (body: unknown) => f.call('POST', `${API}/climbs/tag`, body, cookie);
const tagsOf = (id: string) => JSON.parse((f.db.prepare('select tags_json from setter_climbs where id = ?').get(id) as { tags_json: string }).tags_json) as string[];
const version = (id: string) => (f.db.prepare('select version from setter_climbs where id = ?').get(id) as { version: number }).version;
const liveTags = (id: string) => (f.db.prepare('select style_tags_json from climbs where id = ?').get(id) as { style_tags_json: string }).style_tags_json;
const climbOf = async (id: string): Promise<SetterClimb> => (await f.call('GET', `${API}/climbs/${id}`, undefined, cookie)).json();
const save = async (id: string, change: Partial<ClimbEdit>) => {
  const c = await climbOf(id);
  const e: ClimbEdit = {
    version: c.version, colorId: c.colorId, grade: c.grade, status: c.status, setterIds: c.setterIds, tags: c.tags, risk: c.risk, intensity: c.intensity,
    complexity: c.complexity, notes: c.notes, name: c.name, gem: c.gem, benchmark: c.benchmark, points: c.points, pin: c.pin, dateSet: c.dateSet, ...change,
  };
  return f.call('PUT', `${API}/climbs/${id}`, e, cookie);
};

// A pending set with one planned slot, as the day planner makes it.
const plan = async () => {
  const colors = await (await f.call('POST', `${API}/gyms/sst/colors`, { name: 'Green', hex: '#22aa44' }, cookie)).json();
  const green = colors.find((c: { name: string }) => c.name === 'Green').id as string;
  f.db.exec(`update setter_sets set set_date = ${NOW - 30 * 86_400_000}`);
  const d = await (await f.call('PUT', `${API}/gyms/sst/day/2026-11-18`, { rev: await dayRev(f, 'sst', '2026-11-18', cookie), walls: [{ wallId: 'w1', distribution: [{ colorId: green, counts: { '3': 1 } }] }] }, cookie)).json();
  return { setId: d.walls[0].set.id as string, slot: d.walls[0].set.climbs[0].id as string };
};

describe('bulk tag with a gym tag', () => {
  it('adds a gym tag', async () => {
    expect((await bulk({ ids: [ids[0]], add: [gymKey] })).status).toBe(200);
    expect(tagsOf(ids[0]!)).toContain(gymKey);
  });

  it("refuses a key the gym doesn't have, and changes nothing", async () => {
    const res = await bulk({ ids, add: ['holds-crimp', 'tag-nope'] });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'unknown_tag', tag: 'tag-nope' });
    for (const id of ids) expect(tagsOf(id)).toEqual([]);
    expect(version(ids[0]!)).toBe(1);
  });

  it('adds and removes in one call', async () => {
    await bulk({ ids: [ids[0]], add: ['holds-crimp'] });
    expect((await bulk({ ids: [ids[0]], add: [gymKey], remove: ['holds-crimp'] })).status).toBe(200);
    expect(tagsOf(ids[0]!)).toEqual([gymKey]);
  });

  it('a retired gym tag cannot be added, but stays where it is', async () => {
    await bulk({ ids: [ids[0]], add: [gymKey] });
    expect((await f.call('DELETE', `${API}/gyms/sst/tags/${gymTagId}`, undefined, cookie)).status).toBeLessThan(300);
    const res = await bulk({ ids: [ids[1]], add: [gymKey] });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'unknown_tag', tag: gymKey });
    expect((await save(ids[0]!, { notes: 'still saves' })).status).toBe(200);
    expect(tagsOf(ids[0]!)).toEqual([gymKey]);
  });
});

describe('the climb editor with tags', () => {
  it('keeps a key it already has, even one the gym does not list', async () => {
    f.db.prepare("update setter_climbs set tags_json = '[\"252\",\"terrain-cave\"]' where id = ?").run(ids[0]!);
    const c = await climbOf(ids[0]!);
    expect((await save(ids[0]!, { grade: 6 })).status).toBe(200);
    expect(c.tags).toEqual(['252', 'terrain-cave']);
    expect((await save(ids[0]!, { tags: ['252'] })).status).toBe(200);
    expect(tagsOf(ids[0]!)).toEqual(['252']);
  });

  it('refuses a new unknown key', async () => {
    const res = await save(ids[0]!, { tags: ['nope'] });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'unknown_tag', tag: 'nope' });
  });

  it('takes a gym tag', async () => {
    expect((await save(ids[0]!, { tags: [gymKey, 'holds-crimp'] })).status).toBe(200);
    expect(tagsOf(ids[0]!)).toEqual([gymKey, 'holds-crimp']);
  });
});

describe('climbers only get the skills', () => {
  it('a saved live climb mirrors only the 18 skills', async () => {
    expect((await save(ids[0]!, { tags: [gymKey, 'holds-crimp'] })).status).toBe(200);
    expect(liveTags('c1')).toBe('["holds-crimp"]');
  });

  it('bulk tagging a live climb mirrors only the skills too', async () => {
    await bulk({ ids: [ids[0]], add: [gymKey, 'holds-pinch'] });
    expect(tagsOf(ids[0]!)).toEqual([gymKey, 'holds-pinch']);
    expect(liveTags('c1')).toBe('["holds-pinch"]');
  });

  it('publishing carries only the skills to the map', async () => {
    const { setId, slot } = await plan();
    expect((await save(slot, { tags: [gymKey, 'holds-crimp'], pin: [10, 0] })).status).toBe(200);
    expect((await f.call('POST', `${API}/sets/${setId}/publish`, {}, cookie)).status).toBe(200);
    const row = f.db.prepare('select c.style_tags_json from climbs c join setter_climbs sc on sc.live_climb_id = c.id where sc.id = ?').get(slot) as { style_tags_json: string };
    expect(row.style_tags_json).toBe('["holds-crimp"]');
  });

  it('a climb added to a set already up carries only the skills to the map', async () => {
    f.db.exec(`insert into setter_climbs (id, set_id, wall_id, color_id, grade, tags_json, created_at, updated_at)
      select 'late', set_id, wall_id, color_id, grade, '${JSON.stringify([gymKey, 'holds-crimp'])}', 0, 0 from setter_climbs where id = '${ids[0]}'`);
    expect(await addLiveClimb(f.env, 'late', NOW)).toBe(true);
    const row = f.db.prepare('select c.style_tags_json from climbs c join setter_climbs sc on sc.live_climb_id = c.id where sc.id = ?').get('late') as { style_tags_json: string };
    expect(row.style_tags_json).toBe('["holds-crimp"]');
    expect(tagsOf('late')).toEqual([gymKey, 'holds-crimp']);
  });

    it("the board's style stays a skill", async () => {
    const { slot } = await plan();
    const res = await f.call('POST', `${API}/climbs/${slot}/style`, { tag: gymKey }, cookie);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: 'invalid' });
  });
});

describe('strip by tags', () => {
  it('accepts a gym tag key', async () => {
    await bulk({ ids: [ids[0]], add: [gymKey] });
    const setId = (f.db.prepare('select set_id from setter_climbs where id = ?').get(ids[0]!) as { set_id: string }).set_id;
    const res = await f.call('POST', `${API}/climbs/strip`, { setId, tags: [gymKey] }, cookie);
    expect(res.status).not.toBe(400);
  });
});
