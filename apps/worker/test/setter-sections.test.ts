// Round 4, track S: a climb taken into a stretch gets its spot on the wall from its section and place; nobody places dots.
import { beforeEach, describe, expect, it } from 'vitest';
import { isSectionSpot, placeInSections, sectionsOf, type ClimbEdit, type SetterClimb } from '@vekt/shared';
import { NOW } from './sets-fixture';
import { dayRev, owner, setterFixture, type SetterFixture } from './setter-fixture';
import { spread } from '../src/setter/publish';

const DATE = '2026-11-18';
const API = '/api/setter';
type Pt = [number, number];
const LINE: Pt[] = [[0, 0], [100, 0]];

type Who = { cookie: string; staffId: string };
let f: SetterFixture;
let ownerCookie: string;
let ana: Who;
let ben: Who;
let green: string;
let setId: string;
let slots: string[];

const staffAs = async (name: string): Promise<Who> => {
  const s = await f.signIn(name);
  const staffId = crypto.randomUUID();
  f.db.prepare('insert into setter_staff (id, gym_id, email, name, role, added_at) values (?, ?, ?, ?, ?, 0)').run(staffId, 'sst', s.email, name, 'setter');
  return { cookie: s.cookie, staffId };
};
const claim = (n: number, w: Who) => f.call('POST', `${API}/sets/${setId}/stretches/${n}/claim`, {}, w.cookie);
const releaseStretch = (n: number, w: Who) => f.call('POST', `${API}/sets/${setId}/stretches/${n}/release`, {}, w.cookie);
const take = (id: string, stretch: number, pos: number, w: Who) => f.call('POST', `${API}/climbs/${id}/take`, { stretch, pos, tag: null }, w.cookie);
const move = (id: string, pos: number, w: Who) => f.call('POST', `${API}/climbs/${id}/move`, { pos }, w.cookie);
const release = (id: string, w: Who) => f.call('POST', `${API}/climbs/${id}/release`, {}, w.cookie);
const pin = (id: string): Pt | null => {
  const r = f.db.prepare('select pin_x, pin_y from setter_climbs where id = ?').get(id) as { pin_x: number | null; pin_y: number | null };
  return r.pin_x == null || r.pin_y == null ? null : [r.pin_x, r.pin_y];
};
const climbOf = async (id: string): Promise<SetterClimb> => (await f.call('GET', `${API}/climbs/${id}`, undefined, ownerCookie)).json();
const tap = async (id: string, at: Pt, w: Who) => {
  const c = await climbOf(id);
  const edit: ClimbEdit = {
    version: c.version, colorId: c.colorId, grade: c.grade, status: c.status, setterIds: c.setterIds, tags: c.tags, risk: c.risk, intensity: c.intensity,
    complexity: c.complexity, notes: c.notes, name: c.name, gem: c.gem, benchmark: c.benchmark, points: c.points, pin: at, dateSet: c.dateSet,
  };
  return f.call('PUT', `${API}/climbs/${id}`, edit, w.cookie);
};
/** Saves the day's plan for w1 with `n` green V3s. */
const plan = async (n: number) => {
  const res = await f.call('PUT', `${API}/gyms/sst/day/${DATE}`, { rev: await dayRev(f, 'sst', DATE, ownerCookie), walls: [{ wallId: 'w1', distribution: [{ colorId: green, counts: { '3': n } }] }] }, ownerCookie);
  expect(res.status).toBe(200);
  return (await res.json()).walls[0];
};

beforeEach(async () => {
  f = setterFixture();
  ownerCookie = (await owner(f)).cookie;
  f.db.exec(`update walls set polyline_json = '${JSON.stringify(LINE)}', label_at_json = '[50,0]' where id = 'w1'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature)
    values ('c1', 's1', 'p1', 0, 10, 20, 'V4', 4, '#7f0f7e', '#7f0f7e', '[]', 0)`);
  await f.call('POST', `${API}/gyms/sst/adopt`, {}, ownerCookie);
  const list = await (await f.call('POST', `${API}/gyms/sst/colors`, { name: 'Green', hex: '#22aa44' }, ownerCookie)).json();
  green = list.find((c: { name: string }) => c.name === 'Green').id as string;
  f.db.exec(`update setter_sets set set_date = ${NOW - 30 * 86_400_000}`);
  // twelve slots on w1 (stretch size 4: three stretches)
  const w = await plan(12);
  setId = w.set.id;
  slots = w.set.climbs.map((c: { id: string }) => c.id);
  ana = await staffAs('ana');
  ben = await staffAs('ben');
});

describe('the worker writes the spot', () => {
  it('taking a slot gives the climb its section spot', async () => {
    await claim(1, ana);
    expect(pin(slots[0]!)).toBeNull();
    const res = await take(slots[0]!, 1, 2, ana);
    expect(res.status).toBe(200);
    const want = placeInSections(LINE, 3, 4, 1, 2);
    expect(pin(slots[0]!)).toEqual(want);
    // the day the take answers with already carries it
    const d = await res.json();
    expect(d.walls[0].set.climbs.find((c: SetterClimb) => c.id === slots[0]).pin).toEqual(want);
    // and it is inside ana's section
    const mine = sectionsOf(LINE, 3)[1]!;
    expect(want[0]).toBeGreaterThan(mine.line[0]![0]);
    expect(want[0]).toBeLessThan(mine.line.at(-1)![0]);
  });

  it('moving a climb moves its spot', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana);
    await take(slots[1]!, 0, 1, ana);
    expect((await move(slots[0]!, 3, ana)).status).toBe(200);
    expect(pin(slots[0]!)).toEqual(placeInSections(LINE, 3, 4, 0, 3));
    // a move onto a filled place swaps the two, spots included
    expect((await move(slots[0]!, 1, ana)).status).toBe(200);
    expect(pin(slots[0]!)).toEqual(placeInSections(LINE, 3, 4, 0, 1));
    expect(pin(slots[1]!)).toEqual(placeInSections(LINE, 3, 4, 0, 3));
  });

  it('a spot the setter tapped is kept', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana);
    await take(slots[1]!, 0, 1, ana);
    expect((await tap(slots[0]!, [41.2, 7], ana)).status).toBe(200);
    await move(slots[0]!, 2, ana);
    expect(pin(slots[0]!)).toEqual([41.2, 7]);
    // swapped by its neighbour's move, it still keeps the tap; the neighbour gets the new place's spot
    await move(slots[1]!, 2, ana);
    expect(pin(slots[0]!)).toEqual([41.2, 7]);
    expect(pin(slots[1]!)).toEqual(placeInSections(LINE, 3, 4, 0, 2));
    // nor does someone else's take move it
    await claim(1, ben);
    await take(slots[2]!, 1, 0, ben);
    expect(pin(slots[0]!)).toEqual([41.2, 7]);
  });

  it('releasing a climb back to the pool clears a computed spot', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana);
    expect(pin(slots[0]!)).not.toBeNull();
    await release(slots[0]!, ana);
    expect(pin(slots[0]!)).toBeNull();
    // and so does releasing the whole stretch
    await take(slots[1]!, 0, 1, ana);
    await releaseStretch(0, ana);
    expect(pin(slots[1]!)).toBeNull();
  });

  it('a rope wall is left alone: a route\'s spot comes from its anchor', async () => {
    f.db.exec(`update gyms set slug = 'katy' where id = 'sst'`); // Silver Street has no ropes; Katy does
    f.db.exec(`update setter_walls set kind = 'rope' where wall_id = 'w1'`);
    f.db.exec(`insert into setter_walls (wall_id, kind) select 'w1', 'rope' where not exists (select 1 from setter_walls where wall_id = 'w1')`);
    await claim(0, ana);
    expect((await take(slots[0]!, 0, 0, ana)).status).toBe(200);
    expect(pin(slots[0]!)).toBeNull();
  });
});

describe('a plan that changes after stretches were claimed', () => {
  it('re-places every worked-out spot when the wall has fewer stretches, each inside its holder\'s section and none shared', async () => {
    await claim(0, ana);
    await claim(1, ben);
    for (let p = 0; p < 4; p++) await take(slots[p]!, 0, p, ana);
    for (let p = 0; p < 3; p++) await take(slots[4 + p]!, 1, p, ben);
    await tap(slots[1]!, [33.3, 9], ana);
    // 12 climbs become 7: the wall is two stretches now, not three
    const w = await plan(7);
    expect(w.stretches).toHaveLength(2);
    // the next thing anyone does on the wall puts the spots right
    expect((await move(slots[6]!, 3, ben)).status).toBe(200);
    const sections = sectionsOf(LINE, 2);
    const held = [...slots.slice(0, 4).map((id, p) => ({ id, s: 0, p })), { id: slots[4]!, s: 1, p: 0 }, { id: slots[5]!, s: 1, p: 1 }, { id: slots[6]!, s: 1, p: 3 }];
    for (const h of held) {
      if (h.id === slots[1]) continue;
      expect(pin(h.id)).toEqual(placeInSections(LINE, 2, 4, h.s, h.p));
      expect(pin(h.id)![0]).toBeGreaterThan(sections[h.s]!.line[0]![0]);
      expect(pin(h.id)![0]).toBeLessThan(sections[h.s]!.line.at(-1)![0]);
    }
    expect(pin(slots[1]!)).toEqual([33.3, 9]); // the tap stays
    expect(new Set(held.map((h) => pin(h.id)!.join())).size).toBe(held.length);
  });

  it('a re-placed spot moves the day and wall revs, so phones polling pick it up, but not the climb\'s version', async () => {
    await claim(1, ana);
    await take(slots[0]!, 1, 0, ana);
    // the wall's cut changes behind the routes' backs, so nothing has re-placed the spot yet
    f.db.exec(`insert into setter_walls (wall_id, stretch_size) values ('w1', 3) on conflict(wall_id) do update set stretch_size = 3`);
    const rev = async () => [(await (await f.call('GET', `${API}/gyms/sst/day/${DATE}`, undefined, ownerCookie)).json()).rev, (await (await f.call('GET', `${API}/walls/w1?set=${setId}`, undefined, ownerCookie)).json()).rev];
    const before = await rev();
    expect(pin(slots[0]!)).toEqual(placeInSections(LINE, 3, 4, 1, 0));
    const version = (await climbOf(slots[0]!)).version;
    await claim(0, ben); // nothing of ana's is touched, but her climb's spot is worked out again for four stretches of three
    expect(pin(slots[0]!)).toEqual(placeInSections(LINE, 4, 3, 1, 0));
    expect((await climbOf(slots[0]!)).version).toBe(version);
    const after = await rev();
    expect(after[0]).not.toBe(before[0]);
    expect(after[1]).not.toBe(before[1]);
  });

  it('saving the plan puts held spots right at once, before anyone does anything else on the wall', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana);
    await tap(slots[0]!, [12.3, 4], ana);
    await claim(1, ben);
    await take(slots[4]!, 1, 2, ben);
    const w = await plan(7);
    expect(pin(slots[4]!)).toEqual(placeInSections(LINE, 2, 4, 1, 2));
    expect(w.set.climbs.find((c: SetterClimb) => c.id === slots[4]).pin).toEqual(placeInSections(LINE, 2, 4, 1, 2));
    expect(pin(slots[0]!)).toEqual([12.3, 4]); // the tap stays
  });

  it('changing the wall\'s stretch size re-places held spots for the new size, and keeps a tapped one', async () => {
    await claim(0, ana);
    await claim(1, ben);
    await take(slots[0]!, 0, 1, ana);
    await take(slots[1]!, 0, 2, ana);
    await take(slots[4]!, 1, 0, ben);
    await tap(slots[1]!, [44.4, 6], ana);
    const res = await f.call('PUT', `${API}/walls/w1/settings`, { rotationWeeks: null, stretchSize: 3 }, ownerCookie);
    expect(res.status).toBe(200);
    // twelve climbs in threes: four stretches
    expect(pin(slots[0]!)).toEqual(placeInSections(LINE, 4, 3, 0, 1));
    expect(pin(slots[4]!)).toEqual(placeInSections(LINE, 4, 3, 1, 0));
    expect(pin(slots[1]!)).toEqual([44.4, 6]);
    // and a later take still lands on the new grid
    await take(slots[5]!, 1, 1, ben);
    expect(pin(slots[5]!)).toEqual(placeInSections(LINE, 4, 3, 1, 1));
    expect(pin(slots[0]!)).toEqual(placeInSections(LINE, 4, 3, 0, 1));
  });

  it('a stretch still held past the end keeps its own piece until it is released', async () => {
    await claim(0, ana);
    await claim(2, ben);
    await take(slots[0]!, 0, 0, ana);
    await take(slots[1]!, 2, 0, ben);
    await plan(7); // two stretches by count, but ben still holds the third: the day shows three
    await take(slots[2]!, 0, 1, ana);
    expect(pin(slots[1]!)).toEqual(placeInSections(LINE, 3, 4, 2, 0));
    expect(pin(slots[2]!)).toEqual(placeInSections(LINE, 3, 4, 0, 1));
    // ben lets it go: the wall is two stretches, and ana's spots follow
    await releaseStretch(2, ben);
    expect(pin(slots[0]!)).toEqual(placeInSections(LINE, 2, 4, 0, 0));
    expect(pin(slots[2]!)).toEqual(placeInSections(LINE, 2, 4, 0, 1));
  });
});

describe('the sections and the publish spread agree', () => {
  const places = (line: Pt[]) => Array.from({ length: 12 }, (_, i) => placeInSections(line, 3, 4, Math.floor(i / 4), i % 4));
  it('on an open line, a full wall\'s section spots are the even spread publishing used before', () => {
    const lines: Pt[][] = [LINE, [[12, 40], [55.5, 38], [80, 61.3], [131, 60], [150.2, 22]]];
    for (const line of lines) {
      expect(places(line)).toEqual(spread(line, 12));
      expect(places(line).every((p, i) => isSectionSpot(line, 4, Math.floor(i / 4), i % 4, p))).toBe(true);
    }
  });
  it('on a wall outline, each is that spread point stepped out in front of the face', () => {
    const outline: Pt[] = [[0, 0], [100, 0], [100, 2], [0, 2], [0, 0.5]];
    const even = spread(outline, 12);
    for (const [i, p] of places(outline).entries()) expect(Math.hypot(p[0] - even[i]![0], p[1] - even[i]![1])).toBeCloseTo(5, 0);
  });
});
