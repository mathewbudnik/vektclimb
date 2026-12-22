// Task 2 of the setting-day flow: PUT /climbs/:id/finished marks a placed, graded, coloured boulder finished, for any setter.
import { beforeEach, describe, expect, it } from 'vitest';
import { pieceName, SETTER_STATUS } from '@vekt/shared';
import { NOW } from './sets-fixture';
import { dayRev, owner, setterFixture, type SetterFixture } from './setter-fixture';

const DATE = '2026-11-18';
const API = '/api/setter';

type Who = { cookie: string; staffId: string };
type Climb = { id: string; colorId: string; grade: number; version: number; stretch: number | null };
let f: SetterFixture;
let ana: Who;
let ben: Who;
let green: string;
let setId: string;
let placed: Climb; // green V3, taken by ana
let pooled: Climb; // green V3, still in the pool (no place)

const staffAs = async (name: string): Promise<Who> => {
  const s = await f.signIn(name);
  const staffId = crypto.randomUUID();
  f.db.prepare('insert into setter_staff (id, gym_id, email, name, role, added_at) values (?, ?, ?, ?, ?, 0)').run(staffId, 'sst', s.email, name, 'setter');
  return { cookie: s.cookie, staffId };
};
const row = (id: string) => f.db.prepare('select color_id, grade, status, version from setter_climbs where id = ?').get(id) as { color_id: string | null; grade: number | null; status: number; version: number };
const notices = (w: Who) => f.db.prepare('select kind, text, link from setter_notices where staff_id = ? order by created_at').all(w.staffId) as { kind: string; text: string; link: string }[];
const finish = (c: Climb, finished: boolean, w: Who, version = c.version) => f.call('PUT', `${API}/climbs/${c.id}/finished`, { version, finished }, w.cookie);

beforeEach(async () => {
  f = setterFixture();
  const o = await owner(f);
  f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]' where id in ('w1', 'w2')`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
  await f.call('POST', `${API}/gyms/sst/adopt`, {}, o.cookie);
  f.db.exec(`update setter_sets set set_date = ${NOW - 30 * 86_400_000}`);
  const list = await (await f.call('POST', `${API}/gyms/sst/colors`, { name: 'Green', hex: '#22aa44' }, o.cookie)).json();
  green = list.find((c: { name: string }) => c.name === 'Green').id as string;
  const d = await (await f.call('PUT', `${API}/gyms/sst/day/${DATE}`, { rev: await dayRev(f, 'sst', DATE, o.cookie), walls: [{ wallId: 'w1', distribution: [{ colorId: green, counts: { '3': 2 } }] }] }, o.cookie)).json();
  setId = d.walls[0].set.id;
  ana = await staffAs('ana');
  ben = await staffAs('ben');
  expect((await f.call('POST', `${API}/sets/${setId}/stretches/0/claim`, {}, ana.cookie)).status).toBe(200);
  const slots: Climb[] = d.walls[0].set.climbs;
  expect((await f.call('POST', `${API}/climbs/${slots[0]!.id}/take`, { stretch: 0, pos: 0, tag: null }, ana.cookie)).status).toBe(200);
  const now: Climb[] = (await (await f.call('GET', `${API}/gyms/sst/day/${DATE}`, undefined, o.cookie)).json()).walls[0].set.climbs;
  placed = now.find((c) => c.id === slots[0]!.id)!;
  pooled = now.find((c) => c.id === slots[1]!.id)!;
});

describe('mark finished', () => {
  it('marks a placed, graded, coloured climb finished, for any setter', async () => {
    const res = await finish(placed, true, ben);
    expect(res.status).toBe(200);
    const out = await res.json();
    expect(out.status).toBe(SETTER_STATUS.COMPLETE);
    expect(out.version).toBe(placed.version + 1);
    expect(row(placed.id)).toMatchObject({ status: SETTER_STATUS.COMPLETE, version: placed.version + 1 });
  });

  it('clears finished', async () => {
    const done = await (await finish(placed, true, ana)).json();
    const res = await finish({ ...placed, version: done.version }, false, ben);
    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe(SETTER_STATUS.NOT_SET);
    expect(row(placed.id).status).toBe(SETTER_STATUS.NOT_SET);
  });

  it('refuses finishing a climb with no colour, no grade or no place', async () => {
    const before = row(placed.id);
    for (const [label, sql, target] of [
      ['no place', 'update setter_climbs set stretch = null, pos = null where id = ?', placed],
      ['no colour', 'update setter_climbs set color_id = null where id = ?', placed],
      ['no grade', 'update setter_climbs set grade = null where id = ?', placed],
    ] as const) {
      f.db.prepare('update setter_climbs set stretch = 0, pos = 0, color_id = ?, grade = 3 where id = ?').run(green, target.id);
      f.db.prepare(sql).run(target.id);
      const v = row(target.id).version;
      const res = await finish({ ...target, version: v }, true, ben);
      expect([label, res.status, (await res.json()).error]).toEqual([label, 409, 'not_ready']);
      expect(row(target.id)).toMatchObject({ status: before.status, version: v });
    }
    expect((await finish(pooled, true, ben)).status).toBe(409);
  });

  it('refuses a current set', async () => {
    f.db.prepare("update setter_sets set status = 'current' where id = ?").run(setId);
    const res = await finish(placed, true, ana);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('not_pending');
  });

  it('refuses a stale version', async () => {
    const res = await finish(placed, true, ana, placed.version - 1);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'stale' });
    expect(row(placed.id)).toMatchObject({ status: SETTER_STATUS.NOT_SET, version: placed.version });
  });

  it('tells the holder when someone else finishes their climb, and not the actor', async () => {
    expect((await finish(placed, true, ben)).status).toBe(200);
    const wall = pieceName('sst', (f.db.prepare("select name from walls where id = 'w1'").get() as { name: string }).name);
    const who = (f.db.prepare('select name from setter_staff where id = ?').get(ben.staffId) as { name: string }).name;
    expect(notices(ana)).toEqual([{ kind: 'edited', text: `${who} marked your green V3 on ${wall} finished`, link: `/setter/sst/day/${DATE}#wall-w1` }]);
    expect(notices(ben)).toEqual([]);
  });

  it('does not notify the holder who finishes their own climb', async () => {
    expect((await finish(placed, true, ana)).status).toBe(200);
    expect(notices(ana)).toEqual([]);
  });

  it('refuses a gym that is not run in VEKT, and writes nothing', async () => {
    f.db.exec("update setter_gyms set run_by_vekt = 0 where gym_id = 'sst'");
    const res = await finish(placed, true, ana);
    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('not_run_by_vekt');
    expect(row(placed.id)).toMatchObject({ status: SETTER_STATUS.NOT_SET, version: placed.version });
  });

  it('refuses someone who is not staff of the gym', async () => {
    const outsider = await f.signIn('dan');
    expect((await finish(placed, true, { cookie: outsider.cookie, staffId: '' })).status).toBe(403);
  });
});
