// Stage 3, task 2: round 1's edit, strip, delete and publish learn about claims; publish follows wall order.
import { beforeEach, describe, expect, it } from 'vitest';
import type { ClimbEdit, SetterClimb } from '@vekt/shared';
import { NOW } from './sets-fixture';
import { dayRev, owner, setterFixture, type SetterFixture } from './setter-fixture';

const DATE = '2026-11-18';
const API = '/api/setter';

type Who = { cookie: string; staffId: string };
let f: SetterFixture;
let ownerCookie: string;
let ana: Who;
let ben: Who;
let green: string;
let red: string;
let setId: string;
let slots: string[]; // w1's slot ids, plan order: three green V3, then two red V4

const staffAs = async (name: string): Promise<Who> => {
  const s = await f.signIn(name);
  const staffId = crypto.randomUUID();
  f.db.prepare('insert into setter_staff (id, gym_id, email, name, role, added_at) values (?, ?, ?, ?, ?, 0)').run(staffId, 'sst', s.email, name, 'setter');
  return { cookie: s.cookie, staffId };
};
const day = async () => (await f.call('GET', `${API}/gyms/sst/day/${DATE}`, undefined, ownerCookie)).json();
const claim = (n: number, w: Who) => f.call('POST', `${API}/sets/${setId}/stretches/${n}/claim`, {}, w.cookie);
const take = (id: string, stretch: number, pos: number, w: Who) => f.call('POST', `${API}/climbs/${id}/take`, { stretch, pos, tag: null }, w.cookie);
const row = (id: string) => f.db.prepare('select * from setter_climbs where id = ?').get(id) as Record<string, unknown>;
const editOf = (c: SetterClimb, change: Partial<ClimbEdit> = {}): ClimbEdit => ({
  version: c.version, colorId: c.colorId, grade: c.grade, status: c.status, setterIds: c.setterIds, tags: c.tags, risk: c.risk, intensity: c.intensity,
  complexity: c.complexity, notes: c.notes, name: c.name, gem: c.gem, benchmark: c.benchmark, points: c.points, pin: c.pin, dateSet: c.dateSet, ...change,
});
const climbOf = async (id: string, cookie = ownerCookie): Promise<SetterClimb> => (await f.call('GET', `${API}/climbs/${id}`, undefined, cookie)).json();
const save = async (id: string, change: Partial<ClimbEdit>, cookie: string) => f.call('PUT', `${API}/climbs/${id}`, editOf(await climbOf(id), change), cookie);

beforeEach(async () => {
  f = setterFixture();
  ownerCookie = (await owner(f)).cookie;
  f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]' where id = 'w1'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature)
    values ('c1', 's1', 'p1', 0, 10, 20, 'V4', 4, '#7f0f7e', '#7f0f7e', '[]', 0)`);
  await f.call('POST', `${API}/gyms/sst/adopt`, {}, ownerCookie);
  const add = async (name: string, hex: string) => {
    const list = await (await f.call('POST', `${API}/gyms/sst/colors`, { name, hex }, ownerCookie)).json();
    return list.find((c: { name: string }) => c.name === name).id as string;
  };
  f.db.exec(`update setter_sets set set_date = ${NOW - 30 * 86_400_000}`);
  green = await add('Green', '#22aa44');
  red = await add('Red', '#ee2222');
  const put = await f.call(
    'PUT',
    `${API}/gyms/sst/day/${DATE}`,
    { rev: await dayRev(f, 'sst', DATE, ownerCookie), walls: [{ wallId: 'w1', distribution: [{ colorId: green, counts: { '3': 3 } }, { colorId: red, counts: { '4': 2 } }] }] },
    ownerCookie,
  );
  const d = await put.json();
  setId = d.walls[0].set.id;
  slots = d.walls[0].set.climbs.map((c: { id: string }) => c.id);
  ana = await staffAs('ana');
  ben = await staffAs('ben');
});

describe('editing a slot in a pending set', () => {
  it('refuses a different colour or grade: that is the plan\'s job', async () => {
    for (const change of [{ colorId: red }, { grade: 5 }, { grade: null }]) {
      const res = await save(slots[0]!, change, ana.cookie);
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'planned_in_day' });
    }
    expect(row(slots[0]!)).toMatchObject({ color_id: green, grade: 3, version: 1 });
    expect((await save(slots[0]!, { notes: 'sloper top', status: 5 }, ana.cookie)).status).toBe(200); // a pool slot, same colour and grade
  });

  it('a taken slot: the holder and an admin edit, another setter gets not_yours', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana);
    const refused = await save(slots[0]!, { notes: 'mine now' }, ben.cookie);
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({ error: 'not_yours', holder: 'ana' });
    expect(row(slots[0]!).notes).toBeNull();
    expect((await save(slots[0]!, { notes: 'by ana' }, ana.cookie)).status).toBe(200);
    expect((await save(slots[0]!, { notes: 'by the owner' }, ownerCookie)).status).toBe(200);
    expect(row(slots[0]!).notes).toBe('by the owner');
  });

  it('keeps the holder in setterIds however the body lists them', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana);
    let res = await save(slots[0]!, { setterIds: [ben.staffId] }, ana.cookie);
    expect((await res.json()).setterIds).toEqual([ana.staffId, ben.staffId]);
    res = await save(slots[0]!, { setterIds: [] }, ana.cookie);
    expect((await res.json()).setterIds).toEqual([ana.staffId]);
    res = await save(slots[0]!, { setterIds: [] }, ownerCookie); // an admin editing someone else's slot can't drop the holder either
    expect((await res.json()).setterIds).toEqual([ana.staffId]);
    res = await save(slots[0]!, { setterIds: [ana.staffId, ben.staffId] }, ana.cookie);
    expect((await res.json()).setterIds).toEqual([ana.staffId, ben.staffId]);
  });
});

describe('stripping and deleting a taken slot', () => {
  beforeEach(async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana);
  });

  it('strip: another setter gets not_yours and nothing is stripped; the holder and an admin may', async () => {
    const refused = await f.call('POST', `${API}/climbs/strip`, { ids: [slots[1]!, slots[0]!] }, ben.cookie);
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({ error: 'not_yours', holder: 'ana' });
    expect(row(slots[1]!).stripped_at).toBeNull();
    expect(row(slots[0]!).stripped_at).toBeNull();
    expect((await f.call('POST', `${API}/climbs/strip`, { ids: [slots[0]!] }, ana.cookie)).status).toBe(200);
    expect(row(slots[0]!).stripped_at).not.toBeNull();
    await take(slots[1]!, 0, 1, ana);
    expect((await f.call('POST', `${API}/climbs/strip`, { setId, colorIds: [green] }, ownerCookie)).status).toBe(200);
    expect(row(slots[1]!).stripped_at).not.toBeNull();
  });

  it('strip by colour across a set holding someone else\'s slot is refused for a setter', async () => {
    const res = await f.call('POST', `${API}/climbs/strip`, { setId, colorIds: [green] }, ben.cookie);
    expect(res.status).toBe(403);
    expect(row(slots[2]!).stripped_at).toBeNull();
  });

  it('delete: another setter gets not_yours; the holder and an admin may; a pool slot is anyone\'s', async () => {
    const refused = await f.call('DELETE', `${API}/climbs/${slots[0]}`, undefined, ben.cookie);
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({ error: 'not_yours', holder: 'ana' });
    expect(row(slots[0]!).deleted_at).toBeNull();
    expect((await f.call('DELETE', `${API}/climbs/${slots[0]}`, undefined, ana.cookie)).status).toBe(200);
    expect((await f.call('DELETE', `${API}/climbs/${slots[3]}`, undefined, ben.cookie)).status).toBe(200);
    await take(slots[1]!, 0, 0, ana);
    expect((await f.call('DELETE', `${API}/climbs/${slots[1]}`, undefined, ownerCookie)).status).toBe(200);
  });
});

describe('a slot taken between the read and the strip or delete', () => {
  const takeMeanwhile = (id: string, by: Who) => {
    const batch = f.env.DB.batch.bind(f.env.DB);
    f.env.DB.batch = (async (statements: D1PreparedStatement[]) => {
      f.db.exec(`update setter_climbs set claimed_by = '${by.staffId}', claimed_at = 1 where id = '${id}'`);
      f.env.DB.batch = batch;
      return batch(statements);
    }) as typeof f.env.DB.batch;
  };

  it('is not stripped by another setter, and the count says so', async () => {
    takeMeanwhile(slots[1]!, ana);
    const res = await f.call('POST', `${API}/climbs/strip`, { ids: [slots[1]!, slots[2]!] }, ben.cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ stripped: 1 });
    expect(row(slots[1]!).stripped_at).toBeNull();
    expect(row(slots[2]!).stripped_at).not.toBeNull();
  });

  it('is not deleted by another setter: not_yours', async () => {
    takeMeanwhile(slots[1]!, ana);
    const res = await f.call('DELETE', `${API}/climbs/${slots[1]}`, undefined, ben.cookie);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'not_yours', holder: 'ana' });
    expect(row(slots[1]!).deleted_at).toBeNull();
  });

  it('an admin still strips it', async () => {
    takeMeanwhile(slots[1]!, ana);
    expect(await (await f.call('POST', `${API}/climbs/strip`, { ids: [slots[1]!] }, ownerCookie)).json()).toMatchObject({ stripped: 1 });
    expect(row(slots[1]!).stripped_at).not.toBeNull();
  });
});

describe('a current set keeps round 1\'s rules', () => {
  it('a taken climb of a current set edits, strips and deletes freely, colour included', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana);
    f.db.exec(`update setter_sets set status = 'current' where id = '${setId}'`);
    expect((await save(slots[0]!, { colorId: red, grade: 6 }, ben.cookie)).status).toBe(200);
    expect(row(slots[0]!)).toMatchObject({ color_id: red, grade: 6 });
    expect((await f.call('POST', `${API}/climbs/strip`, { ids: [slots[0]!] }, ben.cookie)).status).toBe(200);
    expect((await f.call('DELETE', `${API}/climbs/${slots[0]}`, undefined, ben.cookie)).status).toBe(200);
  });
});

describe('publishing', () => {
  const publish = (body?: unknown, cookie = ownerCookie) => f.call('POST', `${API}/sets/${setId}/publish`, body, cookie);
  const liveOrder = () =>
    f.db
      .prepare(`select source_id, spatial_index, pin_x, pin_y from climbs where set_id = (select live_set_id from setter_sets where id = ?) order by spatial_index`)
      .all(setId) as { source_id: string; spatial_index: number; pin_x: number; pin_y: number }[];

  it('goes in wall order: stretch, then place, then the pool by creation', async () => {
    await claim(0, ana);
    await claim(1, ben);
    await take(slots[3]!, 0, 1, ana);
    await take(slots[1]!, 1, 0, ben);
    await take(slots[4]!, 0, 0, ana);
    expect((await publish()).status).toBe(200);
    expect(liveOrder().map((c) => c.source_id)).toEqual([slots[4], slots[3], slots[1], slots[0], slots[2]]);
    expect(liveOrder().map((c) => c.spatial_index)).toEqual([0, 1, 2, 3, 4]);
    const xs = liveOrder().map((c) => c.pin_x);
    // climbs held in a stretch sit in their section, left to right in that order (round 4, track S); the two never taken
    // keep the even spread over the whole wall, each on a spot of its own
    expect(xs.slice(0, 3)).toEqual([6.3, 18.8, 56.3]);
    expect(new Set(xs).size).toBe(5);
  });

  it('finishedOnly publishes status 5 and up, and the rest are gone from the set', async () => {
    await save(slots[0]!, { status: 5 }, ownerCookie);
    await save(slots[3]!, { status: 7 }, ownerCookie);
    await save(slots[1]!, { status: 4 }, ownerCookie);
    expect((await publish({ finishedOnly: true })).status).toBe(200);
    expect(liveOrder().map((c) => c.source_id).sort()).toEqual([slots[0], slots[3]].sort());
    for (const id of [slots[1]!, slots[2]!, slots[4]!]) expect(row(id).deleted_at).not.toBeNull();
    const wall = await (await f.call('GET', `${API}/walls/w1`, undefined, ownerCookie)).json();
    expect(wall.current.id).toBe(setId);
    expect(wall.current.climbs.map((c: { id: string }) => c.id).sort()).toEqual([slots[0], slots[3]].sort());
  });

  it('finishedOnly with nothing finished answers nothing_finished and changes nothing', async () => {
    const res = await publish({ finishedOnly: true });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'nothing_finished' });
    for (const id of slots) expect(row(id).deleted_at).toBeNull();
    expect(f.db.prepare('select status from setter_sets where id = ?').get(setId)).toEqual({ status: 'pending' });
  });

  it('finishedOnly would delete someone else\'s unfinished slot: a setter gets not_yours with the holders; the holder and an admin may', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana); // ana's, not finished
    await save(slots[1]!, { status: 5 }, ownerCookie);
    const refused = await publish({ finishedOnly: true }, ben.cookie);
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({ error: 'not_yours', holders: ['ana'] });
    for (const id of slots) expect(row(id).deleted_at).toBeNull();
    expect((await publish({ finishedOnly: true }, ana.cookie)).status).toBe(200);
    expect(row(slots[0]!).deleted_at).not.toBeNull();
  });

  it('an admin may publish the finished over a setter\'s unfinished slot', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana);
    await save(slots[1]!, { status: 5 }, ownerCookie);
    expect((await publish({ finishedOnly: true })).status).toBe(200);
    expect(liveOrder().map((c) => c.source_id)).toEqual([slots[1]]);
  });

  it('a publish that fails leaves the unfinished slots in the set', async () => {
    await save(slots[0]!, { status: 5 }, ownerCookie);
    const prepare = f.env.DB.prepare.bind(f.env.DB);
    f.env.DB.prepare = ((sql: string) => {
      if (sql.startsWith('SELECT id, started_at, turf_started_at FROM sets')) throw new Error('lost the connection'); // banking the live set fails
      return prepare(sql);
    }) as typeof f.env.DB.prepare;
    const res = await publish({ finishedOnly: true });
    expect(res.status).toBe(500);
    for (const id of slots) expect(row(id).deleted_at).toBeNull();
  });

  it('a slot that reached status 5 after the read is deleted, not left in the set without a live climb', async () => {
    await save(slots[0]!, { status: 5 }, ownerCookie);
    const prepare = f.env.DB.prepare.bind(f.env.DB);
    f.env.DB.prepare = ((sql: string) => {
      if (sql.startsWith('UPDATE setter_climbs SET deleted_at')) f.db.exec(`update setter_climbs set status = 5 where id = '${slots[1]}'`); // finished between the read and the batch
      return prepare(sql);
    }) as typeof f.env.DB.prepare;
    expect((await publish({ finishedOnly: true })).status).toBe(200);
    expect(row(slots[0]!).deleted_at).toBeNull();
    expect(row(slots[1]!).deleted_at).not.toBeNull();
    expect(liveOrder().map((c) => c.source_id)).toEqual([slots[0]]);
  });

  it('no body, or finishedOnly false, publishes all', async () => {
    expect((await publish()).status).toBe(200);
    expect(liveOrder()).toHaveLength(5);
  });

  it('refuses a body that is not the right shape', async () => {
    expect((await publish({ finishedOnly: 'yes' })).status).toBe(400);
    expect(row(slots[0]!).deleted_at).toBeNull();
  });

  it('the wall stays on that day\'s board, live; its slots can no longer be taken', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana);
    await publish();
    const d = await day();
    expect(d.walls[0].set.status).toBe('current');
    expect(d.walls[0].set.climbs).toHaveLength(5);
    const res = await take(slots[1]!, 0, 1, ana);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'not_pending' });
    expect((await claim(1, ben)).status).toBe(409);
  });
});
