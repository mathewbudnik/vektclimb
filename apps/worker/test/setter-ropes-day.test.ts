// Round 3, track R: a rope setting day as the owner described it (2026-12-07). Anchors 1 to 8 hold 1, 2, 1, 2… routes,
// so the 12 route places sit on anchors 1, 2, 2, 3, 4, 4, 5, 6, 6, 7, 8, 8 and a setter's pair (stretch of 2) is either on
// one anchor or across two neighbouring ones. Round 2's claims run unchanged.
import { beforeEach, describe, expect, it } from 'vitest';
import { NOW } from './sets-fixture';
import { dayRev, owner, setterFixture, type SetterFixture } from './setter-fixture';

const DATE = '2026-11-18';
const API = '/api/setter';

type Who = { cookie: string; staffId: string };
let f: SetterFixture;
let ownerCookie: string;
let ana: Who;
let ben: Who;
let setId: string;
const col: Record<string, string> = {};

const staffAs = async (name: string): Promise<Who> => {
  const s = await f.signIn(name);
  const staffId = crypto.randomUUID();
  f.db.prepare('insert into setter_staff (id, gym_id, email, name, role, added_at) values (?, ?, ?, ?, ?, 0)').run(staffId, 'sst', s.email, name, 'setter');
  return { cookie: s.cookie, staffId };
};
const day = async (cookie = ownerCookie) => (await f.call('GET', `${API}/gyms/katy/day/${DATE}`, undefined, cookie)).json();
const claim = (n: number, w: Who) => f.call('POST', `${API}/sets/${setId}/stretches/${n}/claim`, {}, w.cookie);
const take = (id: string, stretch: number, pos: number, w: Who) => f.call('POST', `${API}/climbs/${id}/take`, { stretch, pos, tag: null }, w.cookie);
type Climb = { id: string; colorId: string; grade: number; stretch: number | null; pos: number | null };
/** A pool route of colour `name` and grade `grade` on the rope wall that nobody holds yet. */
const poolRoute = (d: { walls: { id: string; set: { climbs: Climb[] } }[] }, name: string, grade: number) =>
  d.walls.find((w) => w.id === 'w1')!.set.climbs.find((c) => c.colorId === col[name] && c.grade === grade && c.stretch === null)!;

beforeEach(async () => {
  f = setterFixture();
  // Silver Street has no ropes (gyms.ts), so the fixture gym plays Katy, which does.
  f.db.exec(`update gyms set slug = 'katy' where id = 'sst'`);
  ownerCookie = (await owner(f)).cookie;
  f.db.exec(`update walls set polyline_json = '[[0,0],[160,0]]', label_at_json = '[80,0]' where id in ('w1', 'w2')`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature)
    values ('c1', 's1', 'p1', 0, 10, 0, 'V4', 4, '#7f0f7e', '#7f0f7e', '[]', 0)`);
  await f.call('POST', `${API}/gyms/katy/adopt`, {}, ownerCookie);
  f.db.exec(`update setter_sets set set_date = ${NOW - 30 * 86_400_000}`);
  for (const [name, hex] of [['Red', '#ee2222'], ['Orange', '#fd9827'], ['Green', '#22aa44'], ['Blue', '#376bfb'], ['Black', '#000000'], ['Yellow', '#fffd38']]) {
    const list = await (await f.call('POST', `${API}/gyms/katy/colors`, { name, hex }, ownerCookie)).json();
    col[name!] = list.find((c: { name: string }) => c.name === name).id;
  }
  await f.call('POST', `${API}/gyms/katy/clashes`, { a: col.Red, b: col.Green }, ownerCookie);
  const rope = await f.call('PUT', `${API}/walls/w1/rope`, { kind: 'rope', anchorStart: 1, anchorEnd: 8, places: null }, ownerCookie);
  expect(rope.status).toBe(200);
  // 12 routes on the rope wall: grades 5.9 (6) to 5.11a (11)
  const put = await f.call(
    'PUT',
    `${API}/gyms/katy/day/${DATE}`,
    {
      rev: await dayRev(f, 'katy', DATE, ownerCookie),
      walls: [
        {
          wallId: 'w1',
          distribution: [
            { colorId: col.Red, counts: { '8': 2 } },
            { colorId: col.Orange, counts: { '9': 2 } },
            { colorId: col.Green, counts: { '9': 2 } },
            { colorId: col.Blue, counts: { '7': 2 } },
            { colorId: col.Black, counts: { '6': 2 } },
            { colorId: col.Yellow, counts: { '10': 1, '11': 1 } },
          ],
        },
      ],
    },
    ownerCookie,
  );
  expect(put.status).toBe(200);
  setId = (await put.json()).walls[0].set.id;
  ana = await staffAs('ana');
  ben = await staffAs('ben');
});

describe('a rope wall', () => {
  it('is a rope wall with a stretch of two, and the read gives its anchors and blend group', async () => {
    const r = await (await f.call('GET', `${API}/gyms/katy/ropes`, undefined, ownerCookie)).json();
    expect(r.walls.find((w: { id: string }) => w.id === 'w1')).toEqual({ id: 'w1', kind: 'rope', anchorStart: 1, anchorEnd: 8, places: null, stretchSize: 2 });
    expect(r.walls.find((w: { id: string }) => w.id === 'w2')).toMatchObject({ kind: 'boulder', stretchSize: 4 });
    expect(r.blends).toEqual([[col.Orange, col.Red].sort()]);
    const d = await day();
    expect(d.walls[0].stretchSize).toBe(2);
    expect(d.walls[0].stretches).toHaveLength(6);
  });

  it('one setter takes a pair on one anchor, another a pair across two, and neither can take the other’s', async () => {
    expect((await claim(2, ana)).status).toBe(200); // places 4 and 5: both on anchor 4
    expect((await claim(0, ben)).status).toBe(200); // places 0 and 1: anchors 1 and 2
    expect((await claim(2, ben)).status).toBe(409);
    let d = await day();
    const a1 = poolRoute(d, 'Blue', 7);
    expect((await take(a1.id, 2, 0, ana)).status).toBe(200);
    // Ben can't take a route Ana holds, nor a place in her pair
    expect((await take(a1.id, 0, 0, ben)).status).toBe(409);
    d = await day();
    const b1 = poolRoute(d, 'Black', 6);
    expect((await take(b1.id, 2, 1, ben)).status).toBe(403);
    expect((await take(b1.id, 0, 0, ben)).status).toBe(200);
    d = await day();
    expect((await take(poolRoute(d, 'Yellow', 10).id, 2, 1, ana)).status).toBe(200);
    d = await day();
    expect((await take(poolRoute(d, 'Green', 9).id, 0, 1, ben)).status).toBe(200);
    const ropes = await (await f.call('GET', `${API}/gyms/katy/ropes`, undefined, ownerCookie)).json();
    const placed = (await day()).walls[0].set.climbs.filter((c: Climb) => c.stretch !== null);
    expect(placed.map((c: Climb) => [c.stretch, c.pos, ropes.climbs[c.id].anchor]).sort()).toEqual([[0, 0, 1], [0, 1, 2], [2, 0, 4], [2, 1, 4]]);
  });

  it('red and orange on one anchor warn at once with the blend wording; two warms on one anchor warn', async () => {
    await claim(2, ana);
    let d = await day(ana.cookie);
    await take(poolRoute(d, 'Red', 8).id, 2, 0, ana);
    d = await day(ana.cookie);
    await take(poolRoute(d, 'Orange', 9).id, 2, 1, ana);
    d = await day(ana.cookie);
    expect(d.warnings[0]).toMatchObject({ kind: 'clash-neighbour', staffIds: [ana.staffId], text: 'Your red 5.10b and your orange 5.10c on anchor 4 will blend together' });
    // swap orange for yellow: no blend, but two warms on one anchor
    const orange = d.walls[0].set.climbs.find((c: Climb) => c.colorId === col.Orange && c.stretch === 2);
    await f.call('POST', `${API}/climbs/${orange.id}/release`, {}, ana.cookie);
    d = await day(ana.cookie);
    await take(poolRoute(d, 'Yellow', 10).id, 2, 1, ana);
    d = await day(ana.cookie);
    expect(d.warnings[0].text).toBe('Your red 5.10b and your yellow 5.10d on anchor 4 are both warm: one anchor needs a warm and a cool');
  });

  it('red on anchor 3 beside green on anchor 4 warns both setters; black beside anything does not', async () => {
    await claim(1, ben); // places 2, 3: anchors 2 and 3
    await claim(2, ana); // places 4, 5: anchor 4
    let d = await day();
    await take(poolRoute(d, 'Red', 8).id, 1, 1, ben); // anchor 3
    d = await day();
    await take(poolRoute(d, 'Green', 9).id, 2, 0, ana); // anchor 4
    d = await day();
    const clash = d.warnings.filter((w: { kind: string }) => w.kind === 'clash-neighbour');
    expect(clash).toHaveLength(1);
    expect(clash[0].staffIds.sort()).toEqual([ana.staffId, ben.staffId].sort());
    expect(clash[0].text).toBe("ben's red 5.10b on anchor 3 is next to ana's green 5.10c on anchor 4: hard to tell apart");
    // black on anchor 2 beside red on anchor 3: nothing
    d = await day();
    await take(poolRoute(d, 'Black', 6).id, 1, 0, ben);
    d = await day();
    expect(d.warnings.filter((w: { kind: string; text: string }) => w.kind.endsWith('-neighbour') && /black/.test(w.text))).toEqual([]);
  });

  it('a route’s anchor and lead flag are set through the route fields, and only on a rope wall', async () => {
    const d = await day();
    const r = d.walls[0].set.climbs[0];
    const res = await f.call('PUT', `${API}/climbs/${r.id}/route`, { anchor: 7, leadOnly: true }, ownerCookie);
    expect(res.status).toBe(200);
    const ropes = await (await f.call('GET', `${API}/gyms/katy/ropes`, undefined, ownerCookie)).json();
    expect(ropes.climbs[r.id]).toEqual({ anchor: 7, leadOnly: true });
    // a boulder wall's climb has no route fields (planning only w2 drops w1's plan, which this test no longer needs)
    const boulder = await f.call('PUT', `${API}/gyms/katy/day/${DATE}`, { rev: await dayRev(f, 'katy', DATE, ownerCookie), walls: [{ wallId: 'w2', distribution: [{ colorId: col.Red, counts: { '4': 1 } }] }] }, ownerCookie);
    const w2 = (await boulder.json()).walls.find((w: { id: string }) => w.id === 'w2').set.climbs[0];
    expect((await f.call('PUT', `${API}/climbs/${w2.id}/route`, { anchor: 1, leadOnly: false }, ownerCookie)).status).toBe(409);
  });

  it('only an admin changes a wall’s kind and anchors', async () => {
    const res = await f.call('PUT', `${API}/walls/w2/rope`, { kind: 'rope', anchorStart: 1, anchorEnd: 4, places: [2, 2, 2, 2] }, ana.cookie);
    expect(res.status).toBe(403);
    expect((await f.call('PUT', `${API}/walls/w2/rope`, { kind: 'rope', anchorStart: 1, anchorEnd: 4, places: [2, 2] }, ownerCookie)).status).toBe(400);
  });

  it('a wall that was already a rope wall gets a hand of two routes when its anchors are set', async () => {
    f.db.exec(`insert into setter_walls (wall_id, stretch_size, kind) values ('w2', 4, 'rope') on conflict(wall_id) do update set stretch_size = 4, kind = 'rope'`);
    const res = await f.call('PUT', `${API}/walls/w2/rope`, { kind: 'rope', anchorStart: 1, anchorEnd: 4, places: null }, ownerCookie);
    expect((await res.json()).stretchSize).toBe(2);
  });
});

describe('publishing and stripping a rope set', () => {
  /** Puts every route on its place left to right (as if the crew had taken them all), then publishes. */
  const publishAll = async () => {
    const climbs = f.db.prepare('select id from setter_climbs where set_id = ? and deleted_at is null order by created_at, id').all(setId) as { id: string }[];
    climbs.forEach((c, i) => f.db.prepare('update setter_climbs set stretch = ?, pos = ?, status = 5 where id = ?').run(Math.floor(i / 2), i % 2, c.id));
    const res = await f.call('POST', `${API}/sets/${setId}/publish`, {}, ownerCookie);
    expect(res.status).toBe(200);
  };

  it('writes 5.x labels, no numeric grade, a spot from the anchor, and the anchor on the setter climb', async () => {
    await publishAll();
    const rows = f.db
      .prepare(
        `select c.grade_label, c.grade_numeric, c.pin_x, c.pin_y, sc.anchor, sc.grade from climbs c join setter_climbs sc on sc.live_climb_id = c.id
         where sc.set_id = ? order by sc.stretch, sc.pos`,
      )
      .all(setId) as { grade_label: string; grade_numeric: number | null; pin_x: number; pin_y: number; anchor: number; grade: number }[];
    expect(rows).toHaveLength(12);
    expect(rows.map((r) => r.anchor)).toEqual([1, 2, 2, 3, 4, 4, 5, 6, 6, 7, 8, 8]);
    expect(rows.every((r) => r.grade_numeric === null)).toBe(true);
    expect(rows.every((r) => /^5\.(\d|1[0-2][a-d])$/.test(r.grade_label))).toBe(true);
    // anchors 1 to 8 spread evenly along a 160-long line: anchor a at x = (a - 0.5) * 20
    expect(rows.map((r) => r.pin_x)).toEqual([10, 30, 30, 50, 70, 70, 90, 110, 110, 130, 150, 150]);
    expect(rows.every((r) => r.pin_y === 0)).toBe(true);
  });

  it('a boulder wall still publishes V labels and numeric grades', async () => {
    const put = await f.call('PUT', `${API}/gyms/katy/day/${DATE}`, { rev: await dayRev(f, 'katy', DATE, ownerCookie), walls: [{ wallId: 'w2', distribution: [{ colorId: col.Red, counts: { '4': 1 } }] }] }, ownerCookie);
    const w2Set = (await put.json()).walls.find((w: { id: string }) => w.id === 'w2').set.id;
    await f.call('POST', `${API}/sets/${w2Set}/publish`, {}, ownerCookie);
    const r = f.db.prepare('select c.grade_label, c.grade_numeric from climbs c join setter_climbs sc on sc.live_climb_id = c.id where sc.set_id = ?').get(w2Set);
    expect(r).toEqual({ grade_label: 'V4', grade_numeric: 4 });
  });

  it('strip anchors 4 to 6 takes down exactly those routes', async () => {
    await publishAll();
    const res = await f.call('POST', `${API}/sets/${setId}/strip-anchors`, { anchors: [4, 5, 6] }, ownerCookie);
    expect(await res.json()).toEqual({ stripped: 5, wallStripped: false });
    const left = f.db.prepare('select anchor from setter_climbs where set_id = ? and stripped_at is null order by anchor').all(setId) as { anchor: number }[];
    expect(left.map((r) => r.anchor)).toEqual([1, 2, 2, 3, 7, 8, 8]);
    const removed = f.db.prepare('select count(*) as n from climbs c join setter_climbs sc on sc.live_climb_id = c.id where sc.set_id = ? and c.removed_at is not null').get(setId) as { n: number };
    expect(removed.n).toBe(5);
  });

  it('strip anchors refuses a set that has ended', async () => {
    await publishAll();
    f.db.prepare("update setter_sets set status = 'past' where id = ?").run(setId);
    const res = await f.call('POST', `${API}/sets/${setId}/strip-anchors`, { anchors: [4, 5, 6] }, ownerCookie);
    expect(res.status).toBe(409);
    expect(f.db.prepare('select count(*) as n from setter_climbs where set_id = ? and stripped_at is not null').get(setId)).toEqual({ n: 0 });
  });

  it('a route edited after publishing keeps its 5.x label and no numeric grade on the map', async () => {
    await publishAll();
    const sc = f.db.prepare('select * from setter_climbs where set_id = ? order by stretch, pos limit 1').get(setId) as Record<string, unknown>;
    const edit = {
      version: sc.version, colorId: sc.color_id, grade: 9, status: 5, setterIds: [], tags: [], risk: 0, intensity: 0, complexity: 0, notes: null,
      name: null, gem: false, benchmark: false, points: null, pin: [sc.pin_x, sc.pin_y], dateSet: sc.date_set,
    };
    expect((await f.call('PUT', `${API}/climbs/${sc.id}`, edit, ownerCookie)).status).toBe(200);
    expect(f.db.prepare('select grade_label, grade_numeric from climbs where id = ?').get(sc.live_climb_id as string)).toEqual({ grade_label: '5.10c', grade_numeric: null });
  });
});

describe('rotation for ropes', () => {
  const dueWall = async (id: string) => (await (await f.call('GET', `${API}/gyms/katy/due`, undefined, ownerCookie)).json()).walls.find((w: { id: string }) => w.id === id);
  const wallRead = async (id: string) => f.call('GET', `${API}/walls/${id}`, undefined, ownerCookie).then((r) => r.json());

  it('a rope wall aims for 12 weeks with a 16-week limit when the gym has set nothing; a boulder wall has no limit field', async () => {
    expect(await dueWall('w1')).toMatchObject({ rotationWeeks: 12, limitWeeks: 16 });
    expect(await dueWall('w2')).toMatchObject({ rotationWeeks: 8 });
    expect((await dueWall('w2')).limitWeeks).toBeUndefined();
    const d = await day();
    expect(d.walls.find((w: { id: string }) => w.id === 'w1')).toMatchObject({ rotationWeeks: 12, limitWeeks: 16 });
    expect(await wallRead('w1')).toMatchObject({ rotationWeeks: 12, limitWeeks: 16 });
    expect((await wallRead('w2')).limitWeeks).toBeUndefined();
  });

  it('a head setter changes the gym’s rope aim and limit, and the limit can’t be below the aim', async () => {
    expect((await f.call('PUT', `${API}/gyms/katy/rope-rotation`, { staleWeeksRope: 10, limitWeeksRope: 14 }, ownerCookie)).status).toBe(200);
    expect(await dueWall('w1')).toMatchObject({ rotationWeeks: 10, limitWeeks: 14 });
    expect((await day()).walls.find((w: { id: string }) => w.id === 'w1')).toMatchObject({ rotationWeeks: 10, limitWeeks: 14 });
    expect(await wallRead('w1')).toMatchObject({ rotationWeeks: 10, limitWeeks: 14 });
    const ropes = await (await f.call('GET', `${API}/gyms/katy/ropes`, undefined, ownerCookie)).json();
    expect([ropes.staleWeeksRope, ropes.limitWeeksRope]).toEqual([10, 14]);
    expect((await f.call('PUT', `${API}/gyms/katy/rope-rotation`, { staleWeeksRope: 16, limitWeeksRope: 12 }, ownerCookie)).status).toBe(400);
    expect((await f.call('PUT', `${API}/gyms/katy/rope-rotation`, { staleWeeksRope: 10, limitWeeksRope: 14 }, ana.cookie)).status).toBe(403);
  });

  it('the calendar’s due walls carry the limit too', async () => {
    // the sets went up 30 days ago: the boulder wall comes due in 26 days, the rope wall in 54 (calendar reads span 62 days at most)
    const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
    const cal = await f.call('GET', `${API}/gyms/katy/calendar?from=${iso(NOW - 86_400_000)}&to=${iso(NOW + 60 * 86_400_000)}`, undefined, ownerCookie).then((r) => r.json());
    const due = cal.days.flatMap((d: { dueWalls: { id: string }[] }) => d.dueWalls);
    expect(due.find((w: { id: string }) => w.id === 'w1')).toMatchObject({ rotationWeeks: 12, limitWeeks: 16 });
    expect(due.find((w: { id: string }) => w.id === 'w2')?.limitWeeks).toBeUndefined();
  });

  it('a slow rope wall with its own rotation of 0 is not rotated and has no limit to pass', async () => {
    expect((await f.call('PUT', `${API}/walls/w1/settings`, { rotationWeeks: 0, stretchSize: 2 }, ownerCookie)).status).toBe(200);
    expect(await dueWall('w1')).toMatchObject({ rotationWeeks: 0, limitWeeks: 0, daysLeft: null });
  });
});

describe('a gym without ropes', () => {
  // Silver Street is boulder only (gyms.ts); staging once saved one of its walls as a rope wall.
  const asSilverStreet = () => f.db.exec(`update gyms set slug = 'sst' where id = 'sst'`);
  const ropesRead = async () => (await f.call('GET', `${API}/gyms/sst/ropes`, undefined, ownerCookie)).json();

  it('refuses to make a wall a rope wall at Silver Street (409 no_ropes) and changes nothing', async () => {
    asSilverStreet();
    const res = await f.call('PUT', `${API}/walls/w2/rope`, { kind: 'rope', anchorStart: 1, anchorEnd: 8, places: null }, ownerCookie);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('no_ropes');
    expect(f.db.prepare(`select kind from setter_walls where wall_id = 'w2'`).get()?.kind ?? 'boulder').toBe('boulder');
  });

  it('still makes a rope wall at Katy, which has ropes', async () => {
    const res = await f.call('PUT', `${API}/walls/w2/rope`, { kind: 'rope', anchorStart: 1, anchorEnd: 4, places: null }, ownerCookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: 'w2', kind: 'rope', stretchSize: 2 });
  });

  it('reads an old rope row at Silver Street as a boulder wall, and setting it back to boulder gives a stretch of four', async () => {
    asSilverStreet();
    expect(f.db.prepare(`select kind from setter_walls where wall_id = 'w1'`).get()).toEqual({ kind: 'rope' });
    const r = await ropesRead();
    expect(r.walls.find((w: { id: string }) => w.id === 'w1')).toMatchObject({ kind: 'boulder' });
    expect(r.climbs).toEqual({});
    expect((await f.call('GET', `${API}/walls/w1`, undefined, ownerCookie).then((x) => x.json())).limitWeeks).toBeUndefined();
    const back = await f.call('PUT', `${API}/walls/w1/rope`, { kind: 'boulder', anchorStart: null, anchorEnd: null, places: null }, ownerCookie);
    expect(back.status).toBe(200);
    expect(await back.json()).toMatchObject({ id: 'w1', kind: 'boulder', stretchSize: 4 });
    expect(f.db.prepare(`select kind, stretch_size from setter_walls where wall_id = 'w1'`).get()).toEqual({ kind: 'boulder', stretch_size: 4 });
  });
});
