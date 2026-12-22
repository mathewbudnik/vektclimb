// Stage 3, claims: a setter claims a stretch and takes planned climbs into it; the server never lets two hold the same one.
import { beforeEach, describe, expect, it } from 'vitest';
import { NOW } from './sets-fixture';
import { dayRev, owner, setterFixture, type SetterFixture } from './setter-fixture';
import { stretchSlotsRelease, takeStatement } from '../src/setter/claims';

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
let slots: string[]; // w1's slot ids, plan order

const staffAs = async (name: string): Promise<Who> => {
  const s = await f.signIn(name);
  const staffId = crypto.randomUUID();
  f.db.prepare('insert into setter_staff (id, gym_id, email, name, role, added_at) values (?, ?, ?, ?, ?, 0)').run(staffId, 'sst', s.email, name, 'setter');
  return { cookie: s.cookie, staffId };
};

const day = async (cookie = ownerCookie) => (await f.call('GET', `${API}/gyms/sst/day/${DATE}`, undefined, cookie)).json();
const claim = (n: number, w: Who) => f.call('POST', `${API}/sets/${setId}/stretches/${n}/claim`, {}, w.cookie);
const releaseStretch = (n: number, cookie: string) => f.call('POST', `${API}/sets/${setId}/stretches/${n}/release`, {}, cookie);
const take = (id: string, stretch: number, pos: number, w: Who, tag: string | null = null) =>
  f.call('POST', `${API}/climbs/${id}/take`, { stretch, pos, tag }, w.cookie);
const release = (id: string, cookie: string) => f.call('POST', `${API}/climbs/${id}/release`, {}, cookie);
const row = (id: string) => f.db.prepare('select * from setter_climbs where id = ?').get(id) as Record<string, unknown>;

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
  // five slots on w1 (stretch size 4: two stretches), one on w2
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

describe('stretches', () => {
  it('claim a stretch, then the other is refused', async () => {
    const d0 = await day();
    expect(d0.walls[0].stretches).toEqual([{ n: 0, staffId: null }, { n: 1, staffId: null }]);
    const res = await claim(0, ana);
    expect(res.status).toBe(200);
    const d = await res.json();
    expect(d.walls[0].stretches[0]).toEqual({ n: 0, staffId: ana.staffId });
    expect(d.me).toBe(ana.staffId);
    expect(d.names[ana.staffId]).toBe('ana');
    const second = await claim(0, ben);
    expect(second.status).toBe(409);
    expect(await second.json()).toMatchObject({ error: 'taken', holder: 'ana' });
    expect((await claim(0, ana)).status).toBe(200);
    expect((await claim(7, ana)).status).toBe(400);
  });

  it('releasing a stretch releases its slots', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana);
    await take(slots[1]!, 0, 1, ana);
    expect((await releaseStretch(0, ben.cookie)).status).toBe(403);
    const res = await releaseStretch(0, ana.cookie);
    expect(res.status).toBe(200);
    const d = await res.json();
    expect(d.walls[0].stretches[0].staffId).toBeNull();
    for (const id of [slots[0]!, slots[1]!]) expect(row(id)).toMatchObject({ claimed_by: null, stretch: null, pos: null, setter_ids_json: '[]' });
    expect(f.db.prepare('select count(*) as n from setter_stretches').get()).toEqual({ n: 0 });
  });

  it('a head setter assigns a stretch to a setter, who then takes slots into it', async () => {
    const assign = (n: number, staffId: string, cookie = ownerCookie) => f.call('POST', `${API}/sets/${setId}/stretches/${n}/claim`, { staffId }, cookie);
    const res = await assign(0, ana.staffId);
    expect(res.status).toBe(200);
    expect((await res.json()).walls[0].stretches[0]).toEqual({ n: 0, staffId: ana.staffId });
    expect((await take(slots[0]!, 0, 0, ana)).status).toBe(200);
    expect((await assign(0, ana.staffId)).status).toBe(200); // already hers
    const taken = await assign(0, ben.staffId);
    expect(taken.status).toBe(409);
    expect(await taken.json()).toMatchObject({ error: 'taken', holder: 'ana' });
    expect((await assign(9, ben.staffId)).status).toBe(400);
  });

  it('only an admin assigns, and only to active staff of the gym', async () => {
    const assign = (staffId: string, cookie = ownerCookie) => f.call('POST', `${API}/sets/${setId}/stretches/1/claim`, { staffId }, cookie);
    const setter = await assign(ana.staffId, ben.cookie);
    expect(setter.status).toBe(403);
    expect(await setter.json()).toEqual({ error: 'admin_only' });
    expect((await assign('ghost')).status).toBe(400);
    f.db.exec(`update setter_staff set removed_at = 1 where id = '${ben.staffId}'`);
    const removed = await assign(ben.staffId);
    expect(removed.status).toBe(400);
    expect(await removed.json()).toEqual({ error: 'invalid' });
    f.db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values ('other', 'other', 'Other', 'America/Chicago', 0, 0, '{}', '{}')`);
    f.db.exec(`insert into setter_staff (id, gym_id, email, name, role, added_at) values ('far', 'other', 'far@x.test', 'Far', 'setter', 0)`);
    expect((await assign('far')).status).toBe(400);
    expect(f.db.prepare('select count(*) as n from setter_stretches').get()).toEqual({ n: 0 });
    // naming yourself is an ordinary claim, and no body at all is a claim for yourself, as before
    expect((await assign(ana.staffId, ana.cookie)).status).toBe(200);
    expect((await f.call('POST', `${API}/sets/${setId}/stretches/1/claim`, undefined, ana.cookie)).status).toBe(200);
  });

  describe('unlessFinished', () => {
    const releaseKeeping = (n: number, cookie: string) => f.call('POST', `${API}/sets/${setId}/stretches/${n}/release`, { unlessFinished: true }, cookie);
    const finish = (id: string) => f.db.prepare('update setter_climbs set status = 5 where id = ?').run(id);
    const stretchRow = (n: number) => f.db.prepare('select staff_id from setter_stretches where set_id = ? and n = ?').get(setId, n);

    it('answers 409 has_finished and writes nothing when a boulder in the stretch is finished', async () => {
      await claim(0, ana);
      await take(slots[0]!, 0, 0, ana);
      await take(slots[1]!, 0, 1, ana);
      finish(slots[0]!);
      const before = [row(slots[0]!), row(slots[1]!)];
      const res = await releaseKeeping(0, ana.cookie);
      expect(res.status).toBe(409);
      expect(await res.json()).toEqual({ error: 'has_finished' });
      expect([row(slots[0]!), row(slots[1]!)]).toEqual(before);
      expect(row(slots[0]!)).toMatchObject({ status: 5, claimed_by: ana.staffId, stretch: 0, pos: 0 });
      expect(stretchRow(0)).toEqual({ staff_id: ana.staffId });
      expect(f.db.prepare('select count(*) as n from setter_guard').get()).toEqual({ n: 0 });
    });

    it('refuses an admin releasing someone else\'s stretch the same way, and tells nobody', async () => {
      await claim(0, ana);
      await take(slots[0]!, 0, 0, ana);
      finish(slots[0]!);
      const res = await releaseKeeping(0, ownerCookie);
      expect(res.status).toBe(409);
      expect(stretchRow(0)).toEqual({ staff_id: ana.staffId });
      expect(f.db.prepare('select count(*) as n from setter_notices where staff_id = ?').get(ana.staffId)).toEqual({ n: 0 });
    });

    it('releases as before when nothing in the stretch is finished', async () => {
      await claim(0, ana);
      await take(slots[0]!, 0, 0, ana);
      const res = await releaseKeeping(0, ana.cookie);
      expect(res.status).toBe(200);
      expect((await res.json()).walls[0].stretches[0].staffId).toBeNull();
      expect(row(slots[0]!)).toMatchObject({ claimed_by: null, stretch: null, pos: null });
      expect(stretchRow(0)).toBeUndefined();
    });

    it('without the flag a release is unchanged: the stretch goes, finished or not', async () => {
      await claim(0, ana);
      await take(slots[0]!, 0, 0, ana);
      finish(slots[0]!);
      expect((await releaseStretch(0, ana.cookie)).status).toBe(200);
      expect(row(slots[0]!)).toMatchObject({ claimed_by: null, stretch: null, status: 1 });
      expect(stretchRow(0)).toBeUndefined();
      // and no body at all, as older callers send
      await claim(0, ana);
      expect((await f.call('POST', `${API}/sets/${setId}/stretches/0/release`, undefined, ana.cookie)).status).toBe(200);
      expect(stretchRow(0)).toBeUndefined();
    });

    it('refuses a body that is not the schema', async () => {
      await claim(0, ana);
      expect((await f.call('POST', `${API}/sets/${setId}/stretches/0/release`, { unlessFinished: 'yes' }, ana.cookie)).status).toBe(400);
      expect(stretchRow(0)).toEqual({ staff_id: ana.staffId });
    });
  });

  it('an admin can release anyone\'s stretch', async () => {
    await claim(1, ana);
    expect((await releaseStretch(1, ownerCookie)).status).toBe(200);
    expect(f.db.prepare('select count(*) as n from setter_stretches').get()).toEqual({ n: 0 });
  });
});

describe('takes', () => {
  it('take a slot into your stretch', async () => {
    await claim(0, ana);
    const res = await take(slots[0]!, 0, 0, ana, 'holds-crimp');
    expect(res.status).toBe(200);
    const c = (await res.json()).walls[0].set.climbs.find((x: { id: string }) => x.id === slots[0]);
    expect(c).toMatchObject({ claimedBy: ana.staffId, setterIds: [ana.staffId], tags: ['holds-crimp'], stretch: 0, pos: 0 });
    expect(c.version).toBe(2);
  });

  it('not your stretch, and a place past the stretch size', async () => {
    await claim(0, ana);
    const res = await take(slots[0]!, 0, 0, ben);
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: 'not_your_stretch' });
    expect((await take(slots[0]!, 0, 4, ana)).status).toBe(400);
    expect((await take(slots[0]!, 1, 0, ana)).status).toBe(403); // an unclaimed stretch is not hers either
  });

  it('two takes of one slot: one wins', async () => {
    await claim(0, ana);
    await claim(1, ben);
    const [a, b] = await Promise.all([take(slots[0]!, 0, 0, ana), take(slots[0]!, 1, 0, ben)]);
    const codes = [a.status, b.status].sort();
    expect(codes).toEqual([200, 409]);
    const loser = a.status === 409 ? a : b;
    const winner = a.status === 409 ? 'ben' : 'ana';
    expect(await loser.json()).toMatchObject({ error: 'taken', holder: winner });
    expect(row(slots[0]!).claimed_by).toBe(winner === 'ana' ? ana.staffId : ben.staffId);
  });

  it('the conditional UPDATE changes no rows for a second taker', async () => {
    await claim(0, ana);
    await claim(1, ben);
    const r1 = await takeStatement(f.env.DB, slots[0]!, setId, ana.staffId, 0, 0, null, Date.now()).run();
    const r2 = await takeStatement(f.env.DB, slots[0]!, setId, ben.staffId, 1, 0, null, Date.now()).run();
    expect([r1.meta.changes, r2.meta.changes]).toEqual([1, 0]);
    expect(row(slots[0]!).claimed_by).toBe(ana.staffId);
  });

  it('a filled place is refused', async () => {
    await claim(0, ana);
    expect((await take(slots[0]!, 0, 0, ana)).status).toBe(200);
    const res = await take(slots[1]!, 0, 0, ana);
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: 'place_full' });
    expect(row(slots[1]!)).toMatchObject({ claimed_by: null, stretch: null, pos: null });
    expect(row(slots[0]!).claimed_by).toBe(ana.staffId);
  });

  it('the same place twice for a taken slot answers taken; the holder retrying is fine', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana);
    expect((await take(slots[0]!, 0, 0, ana)).status).toBe(200);
    expect(row(slots[0]!).version).toBe(2);
  });

  it('only a pending set takes claims', async () => {
    f.db.exec(`update setter_sets set status = 'current' where id = '${setId}'`);
    const res = await claim(0, ana);
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: 'not_pending' });
  });
});

describe('release, move, style', () => {
  it('release restores the slot as planned', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana, 'holds-crimp');
    await f.call('POST', `${API}/climbs/${slots[0]}/style`, { tag: 'holds-jug' }, ana.cookie);
    const c = row(slots[0]!);
    const put = await f.call(
      'PUT',
      `${API}/climbs/${slots[0]}`,
      {
        version: c.version, colorId: green, grade: 3, status: 5, setterIds: [ana.staffId, ben.staffId], tags: ['holds-jug'], risk: 0, intensity: 0,
        complexity: 0, notes: null, name: null, gem: false, benchmark: false, points: null, pin: [12, 34], dateSet: null,
      },
      ana.cookie,
    );
    expect(put.status).toBe(200);
    expect((await release(slots[0]!, ben.cookie)).status).toBe(403);
    expect(await (await release(slots[0]!, ben.cookie)).json()).toMatchObject({ error: 'not_yours' });
    const res = await release(slots[0]!, ana.cookie);
    expect(res.status).toBe(200);
    expect(row(slots[0]!)).toMatchObject({
      claimed_by: null, claimed_at: null, stretch: null, pos: null, setter_ids_json: '[]', tags_json: '[]', pin_x: null, pin_y: null, status: 1,
      color_id: green, grade: 3,
    });
    // an admin can release anyone's slot
    await take(slots[1]!, 0, 1, ana);
    expect((await release(slots[1]!, ownerCookie)).status).toBe(200);
    expect(row(slots[1]!).claimed_by).toBeNull();
  });

  it('move swaps two places', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana);
    await take(slots[1]!, 0, 1, ana);
    const mv = (id: string, pos: number, w: Who) => f.call('POST', `${API}/climbs/${id}/move`, { pos }, w.cookie);
    expect((await mv(slots[0]!, 1, ben)).status).toBe(403);
    expect((await mv(slots[0]!, 1, ana)).status).toBe(200);
    expect(row(slots[0]!).pos).toBe(1);
    expect(row(slots[1]!).pos).toBe(0);
    expect((await mv(slots[0]!, 3, ana)).status).toBe(200);
    expect(row(slots[0]!).pos).toBe(3);
    expect(row(slots[1]!).pos).toBe(0);
    expect((await mv(slots[0]!, 4, ana)).status).toBe(400);
  });

  it('style sets the tag for the holder only', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana, 'holds-crimp');
    const st = (tag: string | null, w: Who) => f.call('POST', `${API}/climbs/${slots[0]}/style`, { tag }, w.cookie);
    expect((await st('holds-jug', ben)).status).toBe(403);
    expect((await st('holds-jug', ana)).status).toBe(200);
    expect(row(slots[0]!).tags_json).toBe('["holds-jug"]');
    expect((await st(null, ana)).status).toBe(200);
    expect(row(slots[0]!).tags_json).toBe('[]');
  });
});

describe('names and the owner', () => {
  it('owner gets a staff row', async () => {
    const o = await f.signIn('boss'); // a second owner who has never opened this gym
    f.env.OWNER_EMAILS = `${f.env.OWNER_EMAILS},${o.email}`;
    expect(f.db.prepare('select count(*) as n from setter_staff where email = ?').get(o.email)).toEqual({ n: 0 });
    const res = await f.call('POST', `${API}/sets/${setId}/stretches/1/claim`, {}, o.cookie);
    expect(res.status).toBe(200);
    const r = f.db.prepare('select id, role, name from setter_staff where email = ?').get(o.email) as { id: string; role: string; name: string };
    expect(r).toMatchObject({ role: 'admin', name: 'boss' });
    const d = await res.json();
    expect(d.me).toBe(r.id);
    expect(d.names[d.me]).toBe('boss');
    expect(d.walls[0].stretches[1].staffId).toBe(r.id);
  });

  it('a removed setter\'s name still shows', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana);
    await claim(1, ana);
    f.db.exec(`update setter_staff set removed_at = 1 where id = '${ana.staffId}'`);
    const d = await day();
    expect(d.staff.map((s: { id: string }) => s.id)).not.toContain(ana.staffId);
    expect(d.names[ana.staffId]).toBe('ana');
    expect(d.walls[0].stretches[1].staffId).toBe(ana.staffId);
    expect((await release(slots[0]!, ownerCookie)).status).toBe(200);
    expect((await releaseStretch(1, ownerCookie)).status).toBe(200);
  });
});

describe('rev', () => {
  it('moves on every change and answers 204 when unchanged', async () => {
    const get = (rev?: string) => f.call('GET', `${API}/gyms/sst/day/${DATE}${rev === undefined ? '' : `?rev=${rev}`}`, undefined, ownerCookie);
    const revs: string[] = [(await day()).rev];
    const same = await get(revs[0]);
    expect(same.status).toBe(204);
    expect(await same.text()).toBe('');
    expect((await get(`${revs[0]}x`)).status).toBe(200);
    const step = async () => revs.push((await day()).rev);
    await claim(0, ana);
    await step();
    await take(slots[0]!, 0, 0, ana);
    await step();
    await f.call('POST', `${API}/climbs/${slots[0]}/style`, { tag: 'holds-jug' }, ana.cookie);
    await step();
    await take(slots[1]!, 0, 1, ana);
    await step();
    await f.call('POST', `${API}/climbs/${slots[0]}/move`, { pos: 1 }, ana.cookie);
    await step();
    await release(slots[0]!, ana.cookie);
    await step();
    await releaseStretch(0, ana.cookie);
    await step();
    // a stretch holding exactly one slot
    await claim(1, ben);
    await take(slots[4]!, 1, 0, ben);
    await step();
    await releaseStretch(1, ben.cookie);
    await step();
    for (let i = 1; i < revs.length; i++) expect(revs[i], `step ${i}`).not.toBe(revs[i - 1]);
    expect(new Set(revs).size).toBe(revs.length);
  });
});

describe('warnings', () => {
  it('come with the day, carrying the holders', async () => {
    await f.call('POST', `${API}/gyms/sst/clashes`, { a: red, b: green }, ownerCookie);
    await claim(0, ana);
    await claim(1, ben);
    const greens = slots.filter((id) => row(id).color_id === green);
    const reds = slots.filter((id) => row(id).color_id === red);
    await take(greens[0]!, 0, 3, ana);
    await take(reds[0]!, 1, 0, ben);
    const d = await day();
    const w = d.warnings.find((x: { kind: string }) => x.kind === 'clash-neighbour');
    expect(w).toBeTruthy();
    expect([...w.slotIds].sort()).toEqual([greens[0]!, reds[0]!].sort());
    expect([...w.staffIds].sort()).toEqual([ana.staffId, ben.staffId].sort());
  });

  it('speak to the reader: Your for the caller, the name for everyone else', async () => {
    await f.call('POST', `${API}/gyms/sst/clashes`, { a: red, b: green }, ownerCookie);
    await claim(0, ana);
    await claim(1, ben);
    await take(slots.filter((id) => row(id).color_id === green)[0]!, 0, 3, ana);
    await take(slots.filter((id) => row(id).color_id === red)[0]!, 1, 0, ben);
    const text = async (who: Who) => (await day(who.cookie)).warnings.find((x: { kind: string }) => x.kind === 'clash-neighbour').text as string;
    expect(await text(ana)).toBe('Your green V3 is next to ben\'s red V4: hard to tell apart');
    expect(await text(ben)).toBe('ana\'s green V3 is next to your red V4: hard to tell apart');
  });
});

describe('races and edges', () => {
  it('a take refuses a stretch the taker no longer holds', async () => {
    await claim(0, ana);
    f.db.exec(`delete from setter_stretches where set_id = '${setId}' and n = 0`);
    const r = await takeStatement(f.env.DB, slots[0]!, setId, ana.staffId, 0, 0, null, Date.now()).run();
    expect(r.meta.changes).toBe(0);
    await claim(0, ben); // ben holds it now; ana's stale take still changes nothing
    expect((await takeStatement(f.env.DB, slots[0]!, setId, ana.staffId, 0, 0, null, Date.now()).run()).meta.changes).toBe(0);
    expect(row(slots[0]!).claimed_by).toBeNull();
  });

  it('a take refuses a set that is no longer pending', async () => {
    await claim(0, ana);
    f.db.exec(`update setter_sets set status = 'current' where id = '${setId}'`);
    expect((await takeStatement(f.env.DB, slots[0]!, setId, ana.staffId, 0, 0, null, Date.now()).run()).meta.changes).toBe(0);
  });

  it('answers not_your_stretch when the stretch changed hands between read and write', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana);
    await releaseStretch(0, ana.cookie);
    await claim(0, ben);
    expect((await take(slots[1]!, 0, 1, ana)).status).toBe(403);
  });

  it('a stale stretch release leaves the new holder\'s slots alone', async () => {
    await claim(0, ana);
    await releaseStretch(0, ownerCookie);
    await claim(0, ben);
    await take(slots[0]!, 0, 0, ben);
    const r = await stretchSlotsRelease(f.env.DB, setId, 0, ana.staffId, Date.now()).run();
    expect(r.meta.changes).toBe(0);
    expect(row(slots[0]!).claimed_by).toBe(ben.staffId);
  });

  it('a move names only the holder\'s own stretch rows', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana);
    await take(slots[1]!, 0, 1, ana);
    expect((await f.call('POST', `${API}/climbs/${slots[0]}/move`, { pos: 1 }, ana.cookie)).status).toBe(200);
    expect(row(slots[0]!)).toMatchObject({ pos: 1 });
    expect(row(slots[1]!)).toMatchObject({ pos: 0 });
  });

  it('stretch release checks n like claim does', async () => {
    expect((await releaseStretch(-1, ownerCookie)).status).toBe(400);
    expect((await f.call('POST', `${API}/sets/${setId}/stretches/abc/release`, {}, ownerCookie)).status).toBe(400);
  });

  it('a take that fails because the slot was stripped, or the set published, meanwhile says so', async () => {
    await claim(0, ana);
    const meanwhile = (sql: string) => {
      const prepare = f.env.DB.prepare.bind(f.env.DB);
      f.env.DB.prepare = ((q: string) => {
        if (q.startsWith('UPDATE setter_climbs SET claimed_by = ?, claimed_at = ?')) f.db.exec(sql);
        return prepare(q);
      }) as typeof f.env.DB.prepare;
      return () => void (f.env.DB.prepare = prepare);
    };
    let undo = meanwhile(`update setter_climbs set stripped_at = 1 where id = '${slots[0]}'`);
    let res = await take(slots[0]!, 0, 0, ana);
    undo();
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'climb_not_found' });
    undo = meanwhile(`update setter_sets set status = 'current' where id = '${setId}'`);
    res = await take(slots[1]!, 0, 0, ana);
    undo();
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'not_pending' });
  });

  it('taking a slot the caller already holds elsewhere says use_move', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana);
    const res = await take(slots[0]!, 0, 2, ana);
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: 'use_move' });
  });

  it('a shrunk plan keeps held stretches past the end visible', async () => {
    await claim(1, ana);
    f.db.exec(`update setter_climbs set deleted_at = 1 where id in ('${slots[3]}', '${slots[4]}')`);
    const w = (await day()).walls[0];
    expect(w.stretches).toEqual([{ n: 0, staffId: null }, { n: 1, staffId: ana.staffId }]);
    f.db.exec(`update setter_climbs set deleted_at = 1 where id in ('${slots[2]}')`);
    expect((await day()).walls[0].stretches).toEqual([{ n: 0, staffId: null }, { n: 1, staffId: ana.staffId }]);
    expect((await releaseStretch(1, ana.cookie)).status).toBe(200);
    expect((await day()).walls[0].stretches).toEqual([{ n: 0, staffId: null }]);
  });

  it('stripping a pending slot frees its place and keeps the record of who had it', async () => {
    await claim(0, ana);
    await take(slots[0]!, 0, 0, ana);
    expect((await f.call('POST', `${API}/climbs/strip`, { ids: [slots[0]] }, ana.cookie)).status).toBe(200);
    expect(row(slots[0]!)).toMatchObject({ stretch: null, pos: null, claimed_by: ana.staffId, setter_ids_json: JSON.stringify([ana.staffId]) });
    expect((await take(slots[1]!, 0, 0, ana)).status).toBe(200);
  });
});
