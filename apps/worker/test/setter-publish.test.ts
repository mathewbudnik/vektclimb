// Reset, fill-in and publish: setter sets reach the climber map through the set lifecycle.
import { beforeEach, describe, expect, it } from 'vitest';
import { NOW } from './sets-fixture';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';
import { climbsOf } from '../src/setter/sets';
import { publishSet, spread } from '../src/setter/publish';

let f: SetterFixture;
let cookie: string;
let purple: string;

beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
  f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]' where id = 'w1'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature)
    values ('c1', 's1', 'p1', 0, 10, 20, 'V4', 4, '#7f0f7e', '#7f0f7e', '[]', 0)`);
  await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie);
  purple = (f.db.prepare('select id from setter_colors').get() as { id: string }).id;
});

const reset = (setNow: boolean, counts: Record<string, number> = { '3': 2, none: 1 }) =>
  f.call('POST', '/api/setter/walls/w1/sets', { name: 'Zone reset', setDate: NOW, distribution: [{ colorId: purple, counts }], setNow }, cookie);
const mapClimbs = async () => {
  const g = await (await f.call('GET', '/api/gyms/sst')).json();
  return (g.climbs as { wallId: string; grade: string }[]).filter((c) => c.wallId === 'w1');
};

describe('climbsOf', () => {
  it('lists the grid easiest first with no-grade last', () => {
    expect(climbsOf([{ colorId: 'p', counts: { none: 1, '3': 2, '1': 1 } }])).toEqual([
      { colorId: 'p', grade: 1 }, { colorId: 'p', grade: 3 }, { colorId: 'p', grade: 3 }, { colorId: 'p', grade: null },
    ]);
  });
  it('spreads spots evenly along the wall', () => {
    expect(spread([[0, 0], [100, 0]], 2)).toEqual([[25, 0], [75, 0]]);
  });
  it('spreads along one face of a wall drawn as a closed outline', () => {
    expect(spread([[0, 0], [100, 0], [100, 2], [0, 2], [0, 0]], 2)).toEqual([[25.5, 0], [76.5, 0]]);
  });
});

describe('reset', () => {
  it('plans a pending set from the count grid', async () => {
    const res = await reset(false);
    expect(res.status).toBe(200);
    const s = await res.json();
    expect(s.status).toBe('pending');
    expect(s.climbs.map((c: { grade: number | null }) => c.grade)).toEqual([3, 3, null]);
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V4']);
    // Looking at the pending set still sends the set that's up now (Publish warns what comes off the map).
    const w = await (await f.call('GET', `/api/setter/walls/w1?set=${s.id}`, undefined, cookie)).json();
    expect(w.pending.id).toBe(s.id);
    expect(w.current.climbs).toHaveLength(1);
  });

  it('allows one pending set per wall', async () => {
    await reset(false);
    const again = await reset(false);
    expect(again.status).toBe(409);
    expect(await again.json()).toEqual({ error: 'pending_exists' });
  });

  it('the database holds one pending set per wall', () => {
    const add = (id: string) => f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('${id}', 'sst', 'w1', 'x', 1, 'pending', 0)`);
    add('p1');
    expect(() => add('p2')).toThrow(/UNIQUE/);
  });

  it('a pending set made between the check and the insert answers pending_exists, and nothing is half made', async () => {
    const prepare = f.env.DB.prepare.bind(f.env.DB);
    f.env.DB.prepare = ((sql: string) => {
      if (/^\s*INSERT INTO setter_sets/.test(sql))
        f.db.exec(`insert or ignore into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('other', 'sst', 'w1', 'Other', 1, 'pending', 0)`);
      return prepare(sql);
    }) as typeof f.env.DB.prepare;
    const res = await reset(false);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'pending_exists' });
    expect(f.db.prepare(`select id from setter_sets where wall_id = 'w1' and status = 'pending'`).all()).toEqual([{ id: 'other' }]);
    expect(f.db.prepare(`select count(*) as n from setter_climbs where set_id not in (select id from setter_sets)`).get()).toEqual({ n: 0 });
  });

  it('a plain setter on the crew can publish a set', async () => {
    const pending = await (await reset(false, { '3': 1 })).json();
    const s = await f.signIn('sam');
    f.addStaff(s.email, 'setter');
    const res = await f.call('POST', `/api/setter/sets/${pending.id}/publish`, {}, s.cookie);
    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe('current');
  });

  it('publishes: the old set is banked, the map shows the new climbs with spots', async () => {
    const pending = await (await reset(false, { '3': 2, '5': 1 })).json();
    const res = await f.call('POST', `/api/setter/sets/${pending.id}/publish`, {}, cookie);
    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe('current');
    expect(f.db.prepare("select status from sets where id = 's1'").get()).toEqual({ status: 'archived' });
    const map = await mapClimbs();
    expect(map.map((c) => c.grade)).toEqual(['V3', 'V3', 'V5']);
    const pins = f.db.prepare("select pin_x, pin_y from climbs c join sets s on s.id = c.set_id where s.wall_id = 'w1' and s.status != 'archived'").all();
    expect(pins).toEqual([{ pin_x: 100 / 6, pin_y: 0 }, { pin_x: 50, pin_y: 0 }, { pin_x: 250 / 3, pin_y: 0 }].map((p) => ({ pin_x: Math.round(p.pin_x * 10) / 10, pin_y: 0 })));
    const w = await (await f.call('GET', '/api/setter/walls/w1', undefined, cookie)).json();
    expect(w.current.id).toBe(pending.id);
    expect(w.current.climbs.every((c: { live: boolean; pin: unknown }) => c.live && c.pin)).toBe(true);
    expect(w.past).toHaveLength(1);
  });

  it('a publish cut off after the new set went up is finished by the next press, not ended and opened again', async () => {
    const pending = await (await reset(false, { '3': 2 })).json();
    f.db.exec("create trigger cut before update of status on setter_sets when new.status = 'current' begin select raise(abort, 'cut off'); end");
    await expect(publishSet(f.env, pending.id, NOW + 1000)).rejects.toThrow();
    f.db.exec('drop trigger cut');
    const live = () => f.db.prepare("select id, started_at from sets where wall_id = 'w1' and ended_at is null and status != 'archived'").all();
    expect(live()).toEqual([{ id: expect.any(String), started_at: NOW + 1000 }]);
    // the set is still planned until the next press: a grade changed and a climb added meanwhile go up with it
    f.db.prepare('update setter_climbs set grade = 6 where id = ?').run(pending.climbs[0].id);
    f.db.prepare(`insert into setter_climbs (id, set_id, wall_id, color_id, grade, status, created_at, updated_at) values ('late', ?, 'w1', ?, 7, 1, ${NOW + 2000}, ${NOW + 2000})`).run(pending.id, purple);
    expect((await publishSet(f.env, pending.id, NOW + 120_000)).published).toBe(3);
    expect(live()).toEqual([{ id: expect.any(String), started_at: NOW + 1000 }]);
    expect(f.db.prepare("select count(*) as n from sets where wall_id = 'w1'").get()).toEqual({ n: 2 });
    expect(f.db.prepare('select status, published_at from setter_sets where id = ?').get(pending.id)).toEqual({ status: 'current', published_at: NOW + 120_000 });
    expect((await mapClimbs()).map((c) => c.grade).sort()).toEqual(['V3', 'V6', 'V7']);
    const w = await (await f.call('GET', '/api/setter/walls/w1', undefined, cookie)).json();
    expect(w.current.climbs.every((c: { live: boolean }) => c.live)).toBe(true);
  });

  it('a publish whose new set fails to start puts the old set back up', async () => {
    const pending = await (await reset(false, { '3': 2 })).json();
    f.db.exec("create trigger cut before insert on sets when new.wall_id = 'w1' begin select raise(abort, 'cut off'); end");
    await expect(publishSet(f.env, pending.id, NOW + 1000)).rejects.toThrow();
    f.db.exec('drop trigger cut');
    expect(f.db.prepare("select status, ended_at from sets where id = 's1'").get()).toEqual({ status: 'turf', ended_at: null });
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V4']);
    expect((await publishSet(f.env, pending.id, NOW + 2000)).published).toBe(2);
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V3', 'V3']);
  });

  it('sets the wall straight away with setNow', async () => {
    const s = await (await reset(true, { '5': 1 })).json();
    expect(s.status).toBe('current');
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V5']);
    // Climbs carry the set's date, not the moment someone pressed the button.
    expect(f.db.prepare("select set_at from climbs where source_id != 'p1'").all()).toEqual([{ set_at: NOW }]);
    expect(f.db.prepare('select date_set from setter_climbs where set_id = ?').all(s.id)).toEqual([{ date_set: NOW }]);
  });

  it('setNow leaves nothing behind when its climbs fail to save, or when another publish of the wall is going up', async () => {
    const sets = () => f.db.prepare("select status from setter_sets where wall_id = 'w1' order by status").all();
    f.db.exec("create trigger cut before insert on setter_climbs begin select raise(abort, 'cut off'); end");
    expect((await reset(true, { '3': 2 })).status).toBe(500);
    f.db.exec('drop trigger cut');
    expect(sets()).toEqual([{ status: 'current' }]);
    // a set of this wall stamped as going up a moment ago (a publish still running)
    f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at, published_at) values ('busy', 'sst', 'w1', 'B', ${NOW}, 'past', ${NOW}, ${Date.now()})`);
    const res = await reset(true, { '3': 2 });
    expect([res.status, await res.json()]).toEqual([409, { error: 'not_pending' }]);
    expect(sets()).toEqual([{ status: 'current' }, { status: 'past' }]);
    expect(f.db.prepare("select count(*) as n from setter_climbs where set_id not in (select id from setter_sets)").get()).toEqual({ n: 0 });
  });

  it('setNow refuses an empty set and climbs with no grade, and leaves nothing behind', async () => {
    const empty = await f.call('POST', '/api/setter/walls/w1/sets', { name: 'Empty', setDate: NOW, distribution: [], setNow: true }, cookie);
    expect([empty.status, await empty.json()]).toEqual([409, { error: 'nothing_to_put_up' }]);
    const ungraded = await reset(true);
    expect([ungraded.status, await ungraded.json()]).toEqual([409, { error: 'not_ready' }]);
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V4']);
    expect(f.db.prepare("select count(*) as n from setter_sets where status != 'current'").get()).toEqual({ n: 0 });
  });

  it('refuses a set date years away from today', async () => {
    for (const setDate of [9e15, -9e15, Date.now() + 20 * 365 * 86_400_000]) {
      const res = await f.call('POST', '/api/setter/walls/w1/sets', { name: 'Far', setDate, distribution: [{ colorId: purple, counts: { '3': 1 } }], setNow: false }, cookie);
      expect([res.status, await res.json()]).toEqual([400, { error: 'invalid', field: 'setDate' }]);
    }
  });

  it('refuses a gym still run by Plastic', async () => {
    f.db.exec('update setter_gyms set run_by_vekt = 0');
    expect((await reset(false)).status).toBe(409);
  });
});

describe('fill-in and one more climb', () => {
  it('adds live climbs to the current set', async () => {
    const w = await (await f.call('GET', '/api/setter/walls/w1', undefined, cookie)).json();
    const res = await f.call('POST', `/api/setter/sets/${w.current.id}/fill`, { distribution: [{ colorId: purple, counts: { '2': 1 } }] }, cookie);
    expect(res.status).toBe(200);
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V4', 'V2']);
    const one = await f.call('POST', '/api/setter/climbs', { setId: w.current.id, colorId: purple, grade: 7 }, cookie);
    expect((await one.json()).live).toBe(true);
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V4', 'V2', 'V7']);
  });

  it('a climb added to the set that is up stays off the map until it has a grade and a colour', async () => {
    const w = await (await f.call('GET', '/api/setter/walls/w1', undefined, cookie)).json();
    const add = async (colorId: string | null, grade: number | null) => (await f.call('POST', '/api/setter/climbs', { setId: w.current.id, colorId, grade }, cookie)).json();
    const bare = await add(null, null);
    expect(bare.live).toBe(false);
    expect((await add(purple, null)).live).toBe(false);
    expect((await add(null, 3)).live).toBe(false);
    await f.call('POST', `/api/setter/sets/${w.current.id}/fill`, { distribution: [{ colorId: purple, counts: { none: 1, '2': 1 } }] }, cookie);
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V4', 'V2']);
    // Finished later, it is published on its own, as a climb a publish kept back is.
    f.db.prepare('update setter_climbs set color_id = ?, grade = 5, status = 5, pin_x = 10, pin_y = 0 where id = ?').run(purple, bare.id);
    expect((await f.call('POST', `/api/setter/climbs/${bare.id}/publish`, {}, cookie)).status).toBe(200);
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V4', 'V2', 'V5']);
  });

  it('goes on the map by itself when an edit gives it the last of its grade and colour', async () => {
    const w = await (await f.call('GET', '/api/setter/walls/w1', undefined, cookie)).json();
    const add = async (colorId: string | null, grade: number | null) => (await f.call('POST', '/api/setter/climbs', { setId: w.current.id, colorId, grade }, cookie)).json();
    const edit = (ids: { id: string; version: number }[], set: object) => f.call('POST', '/api/setter/climbs/edit-many', { climbs: ids.map(({ id, version }) => ({ id, version })), set }, cookie);
    const one = await add(null, null);
    const half = (await (await edit([one], { grade: 6 })).json()).climbs[0];
    expect(half.live).toBe(false);
    const whole = (await (await edit([half], { colorId: purple })).json()).climbs[0];
    expect(whole.live).toBe(true);
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V4', 'V6']);
    // Another edit moves the same one, and never adds a second.
    expect((await edit([whole], { grade: 7 })).status).toBe(200);
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V4', 'V7']);
    // Not while Plastic runs the gym: the edit is refused.
    const other = await add(purple, null);
    f.db.exec('update setter_gyms set run_by_vekt = 0');
    expect(await (await edit([other], { grade: 2 })).json()).toEqual({ error: 'not_run_by_vekt' });
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V4', 'V7']);
  });

  it('adds to a pending set without touching the map', async () => {
    const p = await (await reset(false)).json();
    await f.call('POST', `/api/setter/sets/${p.id}/fill`, { distribution: [{ colorId: purple, counts: { '2': 1 } }] }, cookie);
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V4']);
  });
});

describe('the publish check (round 4)', () => {
  it('per-wall publish refuses a climb without a grade and names it', async () => {
    const pending = await (await reset(false)).json();
    const res = await f.call('POST', `/api/setter/sets/${pending.id}/publish`, {}, cookie);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'not_ready', climbs: [{ climbId: pending.climbs[2].id, text: 'purple V?', problems: ['no_grade'] }] });
    expect(f.db.prepare('select status from setter_sets where id = ?').get(pending.id)).toEqual({ status: 'pending' });
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V4']);
  });

  it('per-wall publish of the finished only checks the climbs that would go up', async () => {
    const pending = await (await reset(false)).json();
    f.db.prepare('update setter_climbs set status = 5 where id = ?').run(pending.climbs[0].id);
    const res = await f.call('POST', `/api/setter/sets/${pending.id}/publish`, { finishedOnly: true }, cookie);
    expect(res.status).toBe(200);
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V3']);
  });
});

describe('keepUnready (round 4, publish day)', () => {
  const planned = async () => {
    const p = await (await reset(false, { '3': 2, '5': 1 })).json();
    return { id: p.id as string, ids: p.climbs.map((c: { id: string }) => c.id) as string[] };
  };
  const finish = (ids: string[]) => f.db.exec(`update setter_climbs set status = 5, pin_x = 10, pin_y = 0 where id in (${ids.map((i) => `'${i}'`).join(',')})`);
  const row = (id: string) => f.db.prepare('select live_climb_id is not null as live, deleted_at, version from setter_climbs where id = ?').get(id) as { live: number; deleted_at: number | null; version: number };

  it('keepUnready publishes the ready climbs and leaves the others in the set with no live climb', async () => {
    const p = await planned();
    finish(p.ids.slice(0, 2));
    const before = row(p.ids[0]!).version;
    const out = await publishSet(f.env, p.id, NOW + 1, { keepUnready: true });
    expect(out).toEqual({ published: 2, heldBack: [{ climbId: p.ids[2], problems: ['not_complete', 'no_spot'] }] });
    expect(f.db.prepare('select status from setter_sets where id = ?').get(p.id)).toEqual({ status: 'current' });
    expect(f.db.prepare("select status from sets where id = 's1'").get()).toEqual({ status: 'archived' });
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V3', 'V3']);
    expect(row(p.ids[0]!)).toEqual({ live: 1, deleted_at: null, version: before + 1 }); // a save made from the old version is refused
    expect(row(p.ids[2]!)).toEqual({ live: 0, deleted_at: null, version: before }); // its holder's save still lands
  });

  it('a set with nothing ready stays planned', async () => {
    const p = await planned();
    const out = await publishSet(f.env, p.id, NOW + 1, { keepUnready: true });
    expect(out.published).toBe(0);
    expect(out.heldBack.map((h) => h.climbId)).toEqual(p.ids);
    expect(f.db.prepare('select status from setter_sets where id = ?').get(p.id)).toEqual({ status: 'pending' });
    expect(f.db.prepare("select status from sets where id = 's1'").get()).toEqual({ status: 'turf' }); // what is up stays up
    expect((await mapClimbs()).map((c) => c.grade)).toEqual(['V4']);
  });

  it('finished-only mode still deletes, as before', async () => {
    const p = await planned();
    finish(p.ids.slice(0, 1));
    expect((await f.call('POST', `/api/setter/sets/${p.id}/publish`, { finishedOnly: true }, cookie)).status).toBe(200);
    expect(row(p.ids[0]!).live).toBe(1);
    expect(row(p.ids[1]!).deleted_at).not.toBeNull();
    expect(row(p.ids[2]!).deleted_at).not.toBeNull();
  });

  describe('allFinished', () => {
    const publish = (id: string, body: unknown) => f.call('POST', `/api/setter/sets/${id}/publish`, body, cookie);
    const setStatus = (id: string) => f.db.prepare('select status from setter_sets where id = ?').get(id);
    it('publishes when every climb is finished', async () => {
      const pending = await (await reset(false, { '3': 2, '5': 1 })).json();
      f.db.prepare('update setter_climbs set status = 5 where set_id = ?').run(pending.id);
      expect((await publish(pending.id, { allFinished: true })).status).toBe(200);
      expect(setStatus(pending.id)).toEqual({ status: 'current' });
    });
    it('refuses not_ready and writes nothing when one graded, coloured climb is not finished; no body still publishes', async () => {
      const pending = await (await reset(false, { '3': 2, '5': 1 })).json();
      f.db.prepare('update setter_climbs set status = 5 where set_id = ?').run(pending.id);
      f.db.prepare('update setter_climbs set status = 1 where id = ?').run(pending.climbs[0].id);
      const res = await publish(pending.id, { allFinished: true });
      expect(res.status).toBe(409);
      expect((await res.json()).error).toBe('not_ready');
      expect(setStatus(pending.id)).toEqual({ status: 'pending' });
      expect(f.db.prepare('select count(*) as n from setter_climbs where set_id = ? and deleted_at is not null').get(pending.id)).toEqual({ n: 0 });
      expect((await publish(pending.id, {})).status).toBe(200);
      expect(setStatus(pending.id)).toEqual({ status: 'current' });
    });
    it('answers 400 when sent with finishedOnly', async () => {
      const pending = await (await reset(false, { '3': 2 })).json();
      expect((await publish(pending.id, { allFinished: true, finishedOnly: true })).status).toBe(400);
    });
  });
});
