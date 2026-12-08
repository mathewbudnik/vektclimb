// Round 4, track W1: POST /climbs/swap trades the grade or the colour of two climbs of one setting day, whole or not at all.
import { beforeEach, describe, expect, it } from 'vitest';
import { pieceName } from '@vekt/shared';
import { NOW } from './sets-fixture';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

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
const row = (id: string) => f.db.prepare('select color_id, grade, version, claimed_by, stretch, pos from setter_climbs where id = ?').get(id) as { color_id: string; grade: number; version: number; claimed_by: string | null; stretch: number | null; pos: number | null };
const swap = (a: Climb, b: Climb, what: 'grade' | 'colour', w: Who) =>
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
      { walls: [{ wallId: 'w1', distribution: [{ colorId: green, counts: { '3': 2 } }, { colorId: orange, counts: { '5': 3 } }] }] },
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

  it('gives 403 not_yours to a setter who holds neither, and changes nothing', async () => {
    const res = await swap(anaClimb, benClimb, 'grade', cat);
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe('not_yours');
    expect(row(anaClimb.id).grade).toBe(3);
    expect(row(benClimb.id).grade).toBe(5);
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
    expect(notices(ben).map((n) => n.text)).toEqual([`ana swapped colours with your orange V5 on ${wall}: it's now green`]);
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
      await f.call('PUT', `${API}/gyms/sst/day/2026-11-25`, { walls: [{ wallId: 'w2', distribution: [{ colorId: green, counts: { '4': 1 } }] }] }, boss.cookie)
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
    expect((await f.call('PUT', `${API}/walls/w2/rope`, { kind: 'rope', anchorStart: 1, anchorEnd: 8, places: null }, boss.cookie)).status).toBe(200);
    const d = await (
      await f.call(
        'PUT',
        `${API}/gyms/sst/day/${DATE}`,
        {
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
