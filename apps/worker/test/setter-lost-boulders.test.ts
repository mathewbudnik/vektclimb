// Diagnosis (2026-12-17): the map board's own request sequence for "place, grade and colour boulders in section 0, then take
// section 1" (MapBoard take -> toGiveBack -> release {unlessFinished: true}). It passes: it records what the server does to
// the boulders placed in section 0 when the board gives it back.
import { beforeEach, expect, it } from 'vitest';
import { NOW } from './sets-fixture';
import { dayRev, owner, setterFixture, type SetterFixture } from './setter-fixture';

const DATE = '2026-11-18';
const API = '/api/setter';
let f: SetterFixture;
let cookie: string;
let setId: string;
let slots: { id: string; version: number }[];
let orange: string;

beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
  f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]' where id = 'w1'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
  await f.call('POST', `${API}/gyms/sst/adopt`, {}, cookie);
  f.db.exec(`update setter_sets set set_date = ${NOW - 30 * 86_400_000}`);
  const add = async (name: string, hex: string) =>
    ((await (await f.call('POST', `${API}/gyms/sst/colors`, { name, hex }, cookie)).json()) as { id: string; name: string }[]).find((c) => c.name === name)!.id;
  const green = await add('Green', '#22aa44');
  orange = await add('Orange', '#fd9827');
  // eight green V3 slots: two sections of four
  const d = await (await f.call('PUT', `${API}/gyms/sst/day/${DATE}`, { rev: await dayRev(f, 'sst', DATE, cookie), walls: [{ wallId: 'w1', distribution: [{ colorId: green, counts: { '3': 8 } }] }] }, cookie)).json();
  setId = d.walls[0].set.id;
  slots = d.walls[0].set.climbs;
});

it('giving back a section (as the board does when you take another) empties its places: grade and colour stay on the pool slot, the placement is gone', async () => {
  expect((await f.call('POST', `${API}/sets/${setId}/stretches/0/claim`, {}, cookie)).status).toBe(200);
  // Place two boulders in section 0 and give each a colour and grade (writePair: take, then PUT /climbs/:id/pair).
  for (const [pos, s] of slots.slice(0, 2).entries()) {
    const taken = await (await f.call('POST', `${API}/climbs/${s.id}/take`, { stretch: 0, pos, tag: null }, cookie)).json();
    const v = taken.walls[0].set.climbs.find((c: { id: string }) => c.id === s.id).version;
    expect((await f.call('PUT', `${API}/climbs/${s.id}/pair`, { version: v, colorId: orange, grade: 6 + pos }, cookie)).status).toBe(200);
  }
  // Take section 1: the board then releases section 0 because nothing in it is marked Finished.
  expect((await f.call('POST', `${API}/sets/${setId}/stretches/1/claim`, {}, cookie)).status).toBe(200);
  expect((await f.call('POST', `${API}/sets/${setId}/stretches/0/release`, { unlessFinished: true }, cookie)).status).toBe(200);
  const rows = slots.slice(0, 2).map((s) => f.db.prepare('select color_id, grade, claimed_by, stretch, pos, deleted_at from setter_climbs where id = ?').get(s.id));
  expect(rows).toEqual([
    { color_id: orange, grade: 6, claimed_by: null, stretch: null, pos: null, deleted_at: null },
    { color_id: orange, grade: 7, claimed_by: null, stretch: null, pos: null, deleted_at: null },
  ]);
  // The day the board reads: section 0 has no holder and no placed boulder, so its places draw as empty pills.
  const d = await (await f.call('GET', `${API}/gyms/sst/day/${DATE}`, undefined, cookie)).json();
  expect(d.walls[0].stretches[0].staffId).toBeNull();
  expect(d.walls[0].set.climbs.filter((c: { stretch: number | null }) => c.stretch === 0)).toEqual([]);
});

it('a colour picked first on an empty place: the pair goes in with no grade, and the boulder keeps none', async () => {
  // The board's writePair for a colour with no grade tapped (pairWork): take the easiest slot, then PUT pair with grade null.
  expect((await f.call('POST', `${API}/sets/${setId}/stretches/0/claim`, {}, cookie)).status).toBe(200);
  const taken = await (await f.call('POST', `${API}/climbs/${slots[0]!.id}/take`, { stretch: 0, pos: 0, tag: null }, cookie)).json();
  const v = taken.walls[0].set.climbs.find((c: { id: string }) => c.id === slots[0]!.id).version;
  const res = await f.call('PUT', `${API}/climbs/${slots[0]!.id}/pair`, { version: v, colorId: orange, grade: null }, cookie);
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ id: slots[0]!.id, colorId: orange, grade: null, stretch: 0, pos: 0 });
});
