// Round 4, track W1: POST /climbs/swap trades the grade or the colour of two climbs of one setting day, whole or not at all.
import { beforeEach, describe, expect, it } from 'vitest';
import { pieceName } from '@vekt/shared';
import { NOW } from './sets-fixture';
import { dayRev, owner, setterFixture, type SetterFixture } from './setter-fixture';

const DATE = '2026-11-18';
const API = '/api/setter';

type Who = { cookie: string; staffId: string };
type Climb = { id: string; colorId: string; grade: number; version: number; claimedBy: string | null; stretch: number | null; pos: number | null };
let f: SetterFixture;
let boss: Who;
let ana: Who;
let ben: Who;
let cat: Who;
let green: string;
let orange: string;
let setId: string;
let anaClimb: Climb; // green V3, taken by ana
let benClimb: Climb; // orange V5, taken by ben
let poolClimb: Climb; // green V3, still in the pool
let slots: Climb[];

const staffAs = async (name: string): Promise<Who> => {
  const s = await f.signIn(name);
  const staffId = crypto.randomUUID();
  f.db.prepare('insert into setter_staff (id, gym_id, email, name, role, added_at) values (?, ?, ?, ?, ?, 0)').run(staffId, 'sst', s.email, name, 'setter');
  return { cookie: s.cookie, staffId };
};
const notices = (w: Who) => f.db.prepare('select kind, text, link from setter_notices where staff_id = ? order by created_at').all(w.staffId) as { kind: string; text: string; link: string }[];
const noticeCount = () => (f.db.prepare('select count(*) as n from setter_notices').get() as { n: number }).n;
const claim = (n: number, w: Who) => f.call('POST', `${API}/sets/${setId}/stretches/${n}/claim`, {}, w.cookie);
const take = (id: string, stretch: number, pos: number, w: Who) => f.call('POST', `${API}/climbs/${id}/take`, { stretch, pos, tag: null }, w.cookie);
const dayClimbs = async (): Promise<Climb[]> => (await (await f.call('GET', `${API}/gyms/sst/day/${DATE}`, undefined, boss.cookie)).json()).walls[0].set.climbs;
const row = (id: string) => f.db.prepare('select color_id, grade, status, version, claimed_by, stretch, pos from setter_climbs where id = ?').get(id) as { color_id: string; grade: number; status: number; version: number; claimed_by: string | null; stretch: number | null; pos: number | null };
const swap = (a: Climb, b: Climb, what: 'grade' | 'colour' | 'all', w: Who) =>
  f.call('POST', `${API}/climbs/swap`, { a: { id: a.id, version: a.version }, b: { id: b.id, version: b.version }, what }, w.cookie);
const holdSome = async () => {
  const greens = slots.filter((c) => c.colorId === green);
  const oranges = slots.filter((c) => c.colorId === orange);
  await claim(0, ana);
  await claim(1, ben);
  expect((await take(greens[0]!.id, 0, 0, ana)).status).toBe(200);
  expect((await take(oranges[0]!.id, 1, 0, ben)).status).toBe(200);
  const now = await dayClimbs();
  anaClimb = now.find((c) => c.id === greens[0]!.id)!;
  benClimb = now.find((c) => c.id === oranges[0]!.id)!;
  poolClimb = now.find((c) => c.id === greens[1]!.id)!;
};

beforeEach(async () => {
  f = setterFixture();
  const o = await owner(f);
  f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]' where id in ('w1', 'w2')`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
  await f.call('POST', `${API}/gyms/sst/adopt`, {}, o.cookie);
  f.db.exec(`update setter_sets set set_date = ${NOW - 30 * 86_400_000}`);
  for (const [name, hex] of [['Green', '#22aa44'], ['Orange', '#fd9827']]) {
    const list = await (await f.call('POST', `${API}/gyms/sst/colors`, { name, hex }, o.cookie)).json();
    const id = list.find((c: { name: string }) => c.name === name).id as string;
    if (name === 'Green') green = id;
    else orange = id;
  }
  const d = await (
    await f.call(
      'PUT',
      `${API}/gyms/sst/day/${DATE}`,
      { rev: await dayRev(f, 'sst', DATE, o.cookie), walls: [{ wallId: 'w1', distribution: [{ colorId: green, counts: { '3': 2 } }, { colorId: orange, counts: { '5': 3 } }] }] },
      o.cookie,
    )
  ).json();
  setId = d.walls[0].set.id;
  boss = { cookie: o.cookie, staffId: d.me };
  ana = await staffAs('ana');
  ben = await staffAs('ben');
  cat = await staffAs('cat');
  slots = d.walls[0].set.climbs;
});

describe('swapping two climbs of one day', () => {
  beforeEach(holdSome);

  it('swaps grades between two setters’ climbs', async () => {
    const res = await swap(anaClimb, benClimb, 'grade', ana);
    expect(res.status).toBe(200);
    const out = await res.json();
    expect(out.a.grade).toBe(5);
    expect(out.b.grade).toBe(3);
    expect(out.a.colorId).toBe(green);
    expect(out.b.colorId).toBe(orange);
    expect(out.a.version).toBe(anaClimb.version + 1);
    expect(out.b.version).toBe(benClimb.version + 1);
    for (const [before, after] of [[anaClimb, out.a], [benClimb, out.b]] as const) {
      expect([after.claimedBy, after.stretch, after.pos]).toEqual([before.claimedBy, before.stretch, before.pos]);
    }
    expect(row(anaClimb.id).grade).toBe(5);
    expect(row(benClimb.id).grade).toBe(3);
  });

  it('swaps colours', async () => {
    const res = await swap(anaClimb, benClimb, 'colour', ben);
    expect(res.status).toBe(200);
    const out = await res.json();
    expect(out.a.colorId).toBe(orange);
    expect(out.b.colorId).toBe(green);
    expect(out.a.grade).toBe(3);
    expect(out.b.grade).toBe(5);
    expect(out.a.version).toBe(anaClimb.version + 1);
    expect(out.b.version).toBe(benClimb.version + 1);
  });

  it.each(['a', 'b'] as const)('refuses when %s moved on, and neither row changes', async (moved) => {
    const target = moved === 'a' ? anaClimb : benClimb;
    f.db.prepare('update setter_climbs set version = version + 1 where id = ?').run(target.id);
    const res = await swap(anaClimb, benClimb, 'grade', ana); // the versions read before the bump
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'stale' });
    expect(row(anaClimb.id)).toMatchObject({ grade: 3, color_id: green });
    expect(row(benClimb.id)).toMatchObject({ grade: 5, color_id: orange });
    expect(noticeCount()).toBe(0);
  });

  it('refuses a climb that was stripped since the day was read', async () => {
    f.db.prepare('update setter_climbs set stripped_at = 1 where id = ?').run(benClimb.id);
    const res = await swap(anaClimb, benClimb, 'grade', ana);
    expect(res.status).toBe(409);
    expect(row(anaClimb.id).grade).toBe(3);
    expect(row(benClimb.id).grade).toBe(5);
  });

  it('lets a setter who holds neither swap two climbs, and tells both holders', async () => {
    const res = await swap(anaClimb, benClimb, 'grade', cat);
    expect(res.status).toBe(200);
    expect(row(anaClimb.id).grade).toBe(5);
    expect(row(benClimb.id).grade).toBe(3);
    expect(notices(ana).map((n) => n.kind)).toEqual(['edited']);
    expect(notices(ben).map((n) => n.kind)).toEqual(['edited']);
    expect(notices(cat)).toEqual([]);
  });

  it('swaps grade, colour and finished together with what: all', async () => {
    f.db.prepare('update setter_climbs set status = 5 where id = ?').run(anaClimb.id);
    f.db.prepare('update setter_climbs set status = 1 where id = ?').run(benClimb.id);
    const res = await swap(anaClimb, benClimb, 'all', ana);
    expect(res.status).toBe(200);
    expect(row(anaClimb.id)).toMatchObject({ color_id: orange, grade: 5, status: 1, version: anaClimb.version + 1 });
    expect(row(benClimb.id)).toMatchObject({ color_id: green, grade: 3, status: 5, version: benClimb.version + 1 });
    const wall = pieceName('sst', (f.db.prepare("select name from walls where id = 'w1'").get() as { name: string }).name);
    expect(notices(ana)).toEqual([]);
    expect(notices(ben)).toEqual([{ kind: 'edited', text: `ana swapped your orange V5 on ${wall} with a green V3`, link: `/setter/sst/day/${DATE}#wall-w1` }]);
  });

  it('what: all refuses a stale version and changes neither', async () => {
    f.db.prepare('update setter_climbs set status = 5 where id = ?').run(anaClimb.id);
    f.db.prepare('update setter_climbs set version = version + 1 where id = ?').run(benClimb.id);
    const res = await swap(anaClimb, benClimb, 'all', ana);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'stale' });
    expect(row(anaClimb.id)).toMatchObject({ color_id: green, grade: 3, status: 5, version: anaClimb.version });
    expect(row(benClimb.id)).toMatchObject({ color_id: orange, grade: 5, status: 1, version: benClimb.version + 1 });
    expect(noticeCount()).toBe(0);
  });

  it('tells the other holder with an edited notice, and not the swapper', async () => {
    expect((await swap(anaClimb, benClimb, 'grade', ana)).status).toBe(200);
    const wall = pieceName('sst', (f.db.prepare("select name from walls where id = 'w1'").get() as { name: string }).name);
    expect(notices(ana)).toEqual([]);
    expect(notices(ben)).toEqual([
      { kind: 'edited', text: `ana swapped grades with your orange V5 on ${wall}: it's now V3`, link: `/setter/sst/day/${DATE}#wall-w1` },
    ]);
  });

  it('words a colour swap the same way', async () => {
    expect((await swap(anaClimb, benClimb, 'colour', ana)).status).toBe(200);
    const wall = pieceName('sst', (f.db.prepare("select name from walls where id = 'w1'").get() as { name: string }).name);
    expect(notices(ben).map((n) => n.text)).toEqual([`ana swapped colors with your orange V5 on ${wall}: it's now green`]);
  });

  it('refuses climbs from a current set', async () => {
    f.db.prepare("update setter_sets set status = 'current' where id = ?").run(setId);
    const res = await swap(anaClimb, benClimb, 'grade', ana);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('not_pending');
    expect(row(anaClimb.id).grade).toBe(3);
  });

  it('swaps with a pool slot and tells nobody', async () => {
    const res = await swap(benClimb, poolClimb, 'grade', ben);
    expect(res.status).toBe(200);
    const out = await res.json();
    expect(out.a.grade).toBe(3);
    expect(out.b.grade).toBe(5);
    expect(out.b.claimedBy).toBeNull();
    expect(noticeCount()).toBe(0);
  });

  it('tells both holders when an admin swaps their climbs, and not the admin', async () => {
    expect((await swap(anaClimb, benClimb, 'grade', boss)).status).toBe(200);
    const wall = pieceName('sst', (f.db.prepare("select name from walls where id = 'w1'").get() as { name: string }).name);
    const who = (f.db.prepare('select name from setter_staff where id = ?').get(boss.staffId) as { name: string }).name;
    expect(notices(ana).map((n) => n.text)).toEqual([`${who} swapped grades with your green V3 on ${wall}: it's now V5`]);
    expect(notices(ben).map((n) => n.text)).toEqual([`${who} swapped grades with your orange V5 on ${wall}: it's now V3`]);
    expect(notices(boss)).toEqual([]);
  });

  it('refuses a swap with itself, and a body with no versions', async () => {
    expect((await swap(anaClimb, anaClimb, 'grade', ana)).status).toBe(400);
    expect((await f.call('POST', `${API}/climbs/swap`, { what: 'grade' }, ana.cookie)).status).toBe(400);
  });

  it('refuses climbs of different days', async () => {
    const other = await (
      await f.call('PUT', `${API}/gyms/sst/day/2026-11-25`, { rev: await dayRev(f, 'sst', '2026-11-25', boss.cookie), walls: [{ wallId: 'w2', distribution: [{ colorId: green, counts: { '4': 1 } }] }] }, boss.cookie)
    ).json();
    const far = other.walls.find((w: { id: string }) => w.id === 'w2').set.climbs[0] as Climb;
    const res = await swap(anaClimb, far, 'grade', boss);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('different_day');
  });
});

describe('a rope wall and a boulder wall on one day', () => {
  let rope: Climb;
  let boulder: Climb;
  beforeEach(async () => {
    // Silver Street has no ropes; the fixture gym plays Katy, which does.
    f.db.exec(`update gyms set slug = 'katy' where id = 'sst'`);
    expect((await f.call('PUT', `${API}/walls/w2/rope`, { kind: 'rope', anchorStart: 1, anchorEnd: 8, places: null }, boss.cookie)).status).toBe(200);
    const d = await (
      await f.call(
        'PUT',
        `${API}/gyms/katy/day/${DATE}`,
        {
          rev: await dayRev(f, 'katy', DATE, boss.cookie),
          walls: [
            { wallId: 'w1', distribution: [{ colorId: green, counts: { '3': 1 } }] },
            { wallId: 'w2', distribution: [{ colorId: orange, counts: { '8': 1 } }] },
          ],
        },
        boss.cookie,
      )
    ).json();
    boulder = d.walls.find((w: { id: string }) => w.id === 'w1').set.climbs[0];
    rope = d.walls.find((w: { id: string }) => w.id === 'w2').set.climbs[0];
  });

  it('refuses a grade swap between them, and changes nothing', async () => {
    const res = await swap(boulder, rope, 'grade', boss);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('mixed_kinds');
    expect(row(boulder.id).grade).toBe(3);
    expect(row(rope.id).grade).toBe(8);
  });

  it('allows a colour swap between them', async () => {
    const res = await swap(boulder, rope, 'colour', boss);
    expect(res.status).toBe(200);
    expect(row(boulder.id).color_id).toBe(orange);
    expect(row(rope.id).color_id).toBe(green);
  });
});

describe('change pair', () => {
  beforeEach(holdSome);
  const change = (c: Climb, body: { colorId: string; grade: number | null }, w: Who, version = c.version) =>
    f.call('PUT', `${API}/climbs/${c.id}/pair`, { version, ...body }, w.cookie);
  const counts = async () => {
    const tally: Record<string, number> = {};
    for (const c of await dayClimbs()) tally[`${c.colorId}:${c.grade}`] = (tally[`${c.colorId}:${c.grade}`] ?? 0) + 1;
    return tally;
  };

  it('holder changes colour and grade of their own climb', async () => {
    const res = await change(anaClimb, { colorId: orange, grade: 2 }, ana);
    expect(res.status).toBe(200);
    const out = await res.json();
    expect(out.colorId).toBe(orange);
    expect(out.grade).toBe(2);
    expect(out.version).toBe(anaClimb.version + 1);
    expect([out.claimedBy, out.stretch, out.pos]).toEqual([anaClimb.claimedBy, anaClimb.stretch, anaClimb.pos]);
    expect(noticeCount()).toBe(0);
  });

  it("the day's plan counts follow", async () => {
    const before = await counts();
    expect((await change(anaClimb, { colorId: orange, grade: 2 }, ana)).status).toBe(200);
    const after = await counts();
    expect(after[`${green}:3`]).toBe(before[`${green}:3`]! - 1);
    expect(after[`${orange}:2`]).toBe((before[`${orange}:2`] ?? 0) + 1);
    expect(Object.values(after).reduce((x, y) => x + y, 0)).toBe(Object.values(before).reduce((x, y) => x + y, 0));
  });

  it("can't choose a retired colour", async () => {
    f.db.prepare('update setter_colors set retired_at = 1 where id = ?').run(orange);
    const res = await change(anaClimb, { colorId: orange, grade: 2 }, ana);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('color_retired');
    expect(row(anaClimb.id)).toMatchObject({ color_id: green, grade: 3, version: anaClimb.version });
  });

  it('refuses an unknown colour', async () => {
    const res = await change(anaClimb, { colorId: 'nope', grade: 2 }, ana);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('color_not_found');
  });

  it("refuses a grade outside the wall's range", async () => {
    const res = await change(anaClimb, { colorId: orange, grade: 18 }, ana);
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('bad_grade');
    expect(row(anaClimb.id)).toMatchObject({ color_id: green, grade: 3 });
  });

  it('refuses a stale version', async () => {
    const res = await change(anaClimb, { colorId: orange, grade: 2 }, ana, anaClimb.version - 1);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'stale' });
    expect(row(anaClimb.id)).toMatchObject({ color_id: green, grade: 3 });
  });

  it('refuses a current set', async () => {
    f.db.prepare("update setter_sets set status = 'current' where id = ?").run(setId);
    const res = await change(anaClimb, { colorId: orange, grade: 2 }, ana);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('not_pending');
  });

  it("lets any setter change a pair on someone else's pending climb, and tells the holder", async () => {
    const res = await change(anaClimb, { colorId: orange, grade: 2 }, ben);
    expect(res.status).toBe(200);
    expect(row(anaClimb.id)).toMatchObject({ color_id: orange, grade: 2 });
    expect(notices(ana).map((n) => n.kind)).toEqual(['edited']);
    expect((await change(poolClimb, { colorId: orange, grade: 2 }, ben)).status).toBe(200);
  });

  it("still refuses someone who isn't staff of the gym", async () => {
    const outsider = await f.signIn('dan');
    const res = await f.call('PUT', `${API}/climbs/${anaClimb.id}/pair`, { version: anaClimb.version, colorId: orange, grade: 2 }, outsider.cookie);
    expect(res.status).toBe(403);
    const sw = await f.call('POST', `${API}/climbs/swap`, { a: { id: anaClimb.id, version: anaClimb.version }, b: { id: benClimb.id, version: benClimb.version }, what: 'grade' }, outsider.cookie);
    expect(sw.status).toBe(403);
    expect(row(anaClimb.id)).toMatchObject({ color_id: green, grade: 3 });
  });

  it("tells ana when an admin changes her climb", async () => {
    expect((await change(anaClimb, { colorId: orange, grade: 2 }, boss)).status).toBe(200);
    const wall = pieceName('sst', (f.db.prepare("select name from walls where id = 'w1'").get() as { name: string }).name);
    const who = (f.db.prepare('select name from setter_staff where id = ?').get(boss.staffId) as { name: string }).name;
    expect(notices(ana)).toEqual([{ kind: 'edited', text: `${who} changed your green V3 on ${wall} to orange V2`, link: `/setter/sst/day/${DATE}#wall-w1` }]);
    expect(notices(boss)).toEqual([]);
  });

  it("ben's change lands and ana's swap from before it gets 409", async () => {
    expect((await change(benClimb, { colorId: green, grade: 6 }, ben)).status).toBe(200);
    const res = await swap(anaClimb, benClimb, 'grade', ana);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('stale');
    expect(row(benClimb.id)).toMatchObject({ color_id: green, grade: 6 });
    expect(row(anaClimb.id)).toMatchObject({ color_id: green, grade: 3, version: anaClimb.version });
  });

  it("ana's swap lands and ben's change from before it gets 409", async () => {
    expect((await swap(anaClimb, benClimb, 'grade', ana)).status).toBe(200);
    const res = await change(benClimb, { colorId: green, grade: 6 }, ben);
    expect(res.status).toBe(409);
    expect(row(anaClimb.id)).toMatchObject({ color_id: green, grade: 5 });
    expect(row(benClimb.id)).toMatchObject({ color_id: orange, grade: 3 });
  });
});
