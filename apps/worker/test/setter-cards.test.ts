// The Setters page's read: climbs per setter, all time, by wall kind, grade and colour. Any staff may read.
import { beforeEach, describe, expect, it } from 'vitest';
import { SetterCardsSchema } from '@vekt/shared';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

const PATH = '/api/setter/gyms/sst/setters';
let f: SetterFixture;
let cookie: string;
let seq = 0;

const staff = (id: string, name: string, removed = false) =>
  f.db.prepare('insert into setter_staff (id, gym_id, email, name, role, added_at, removed_at) values (?, ?, ?, ?, ?, 0, ?)').run(id, 'sst', `${id}@x.test`, name, 'setter', removed ? 1 : null);
const setterSet = (id: string, wall = 'w1', over: { status?: string; deleted?: boolean; date?: number } = {}) =>
  f.db
    .prepare('insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at, deleted_at) values (?, ?, ?, ?, ?, ?, 0, ?)')
    .run(id, 'sst', wall, id, over.date ?? 1, over.status ?? 'past', over.deleted ? 1 : null);
type SC = { set: string; wall?: string; grade?: number | null; color?: string | null; setters?: string[]; deleted?: boolean; stripped?: boolean; gem?: boolean };
const climb = (o: SC) =>
  f.db
    .prepare(
      `insert into setter_climbs (id, set_id, wall_id, color_id, grade, setter_ids_json, tags_json, gem, stripped_at, deleted_at, created_at, updated_at)
       values (?, ?, ?, ?, ?, ?, '[]', ?, ?, ?, 0, 0)`,
    )
    .run(`sc${++seq}`, o.set, o.wall ?? 'w1', o.color ?? null, o.grade === undefined ? 3 : o.grade, JSON.stringify(o.setters ?? []), o.gem ? 1 : 0, o.stripped ? 1 : null, o.deleted ? 1 : null);
/** The read, without the signed-in owner's own card (reading as the owner puts them on the team). */
const read = async () => {
  const r = await (await f.call('GET', PATH, undefined, cookie)).json();
  expect(SetterCardsSchema.safeParse(r).success).toBe(true);
  return { setters: r.setters.filter((s: { name: string }) => s.name !== 'owner') };
};

beforeEach(async () => {
  f = setterFixture();
  seq = 0;
  cookie = (await owner(f)).cookie;
});

describe('setters page read', () => {
  it('counts each setter’s climbs and gems by grade and colour, most climbs first, from sets years apart', async () => {
    staff('ana', 'Ana');
    staff('bo', 'Bo');
    f.db.exec("insert into setter_colors (id, gym_id, name, hex, sort) values ('red', 'sst', 'Red', '#ff0000', 0)");
    setterSet('old', 'w1', { date: 1 });
    setterSet('new', 'w2', { status: 'current', date: Date.now() });
    climb({ set: 'old', setters: ['ana', 'bo'], grade: 4, color: 'red' });
    climb({ set: 'old', setters: ['ana'], grade: 4, color: 'red', gem: true });
    climb({ set: 'new', wall: 'w2', setters: ['ana', 'ana'], grade: null });
    const r = await read();
    expect(r.setters).toEqual([
      {
        staffId: 'ana',
        name: 'Ana',
        onTeam: true,
        cells: [
          { kind: 'boulder', grade: 4, colorId: 'red', count: 2, gems: 1 },
          { kind: 'boulder', grade: null, colorId: null, count: 1, gems: 0 },
        ],
      },
      { staffId: 'bo', name: 'Bo', onTeam: true, cells: [{ kind: 'boulder', grade: 4, colorId: 'red', count: 1, gems: 0 }] },
    ]);
  });

  it('keeps boulder and rope climbs of the same stored grade apart', async () => {
    staff('ana', 'Ana');
    f.db.exec("insert into setter_walls (wall_id, kind) values ('w2', 'rope')");
    setterSet('s1');
    setterSet('s2', 'w2');
    climb({ set: 's1', setters: ['ana'], grade: 5 });
    climb({ set: 's2', wall: 'w2', setters: ['ana'], grade: 5 });
    const r = await read();
    expect(r.setters[0].cells).toEqual([
      { kind: 'boulder', grade: 5, colorId: null, count: 1, gems: 0 },
      { kind: 'rope', grade: 5, colorId: null, count: 1, gems: 0 },
    ]);
  });

  it('leaves out deleted climbs, deleted sets and planned sets, and counts stripped climbs', async () => {
    staff('ana', 'Ana');
    setterSet('s1');
    setterSet('gone', 'w1', { deleted: true });
    setterSet('plan', 'w1', { status: 'pending' });
    climb({ set: 's1', setters: ['ana'], stripped: true });
    climb({ set: 's1', setters: ['ana'], deleted: true });
    climb({ set: 'gone', setters: ['ana'] });
    climb({ set: 'plan', setters: ['ana'] });
    const r = await read();
    expect(r.setters).toEqual([{ staffId: 'ana', name: 'Ana', onTeam: true, cells: [{ kind: 'boulder', grade: 3, colorId: null, count: 1, gems: 0 }] }]);
  });

  it('lists the team with no climbs, a removed setter only while credited, and no emails', async () => {
    staff('idle', 'Idle');
    staff('left', 'Left', true);
    staff('gone', 'Gone', true);
    setterSet('s1');
    climb({ set: 's1', setters: ['left', 'nobody'] });
    const r = await read();
    expect(r.setters).toEqual([
      { staffId: 'nobody', name: 'Former setter', onTeam: false, cells: [{ kind: 'boulder', grade: 3, colorId: null, count: 1, gems: 0 }] },
      { staffId: 'left', name: 'Left', onTeam: false, cells: [{ kind: 'boulder', grade: 3, colorId: null, count: 1, gems: 0 }] },
      { staffId: 'idle', name: 'Idle', onTeam: true, cells: [] },
    ]);
    expect(JSON.stringify(r)).not.toContain('@');
  });

  it('answers a setter, and nobody outside the team', async () => {
    const sam = await f.signIn('sam');
    f.addStaff(sam.email, 'setter');
    expect((await f.call('GET', PATH, undefined, sam.cookie)).status).toBe(200);
    const out = await f.signIn('out');
    expect((await f.call('GET', PATH, undefined, out.cookie)).status).toBe(403);
    expect((await f.call('GET', PATH)).status).toBe(401);
  });
});
