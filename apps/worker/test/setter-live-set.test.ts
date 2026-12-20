// Changing a wall's live set from wall settings (rebuild map §8 row 11): an admin puts an older set back up.
import { beforeEach, describe, expect, it } from 'vitest';
import { NOW } from './sets-fixture';
import { publishSet } from '../src/setter/publish';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

let f: SetterFixture;
let cookie: string;
let climber: string;
let first: string; // the adopted set (the Plastic climbs c1, c2)
let second: string; // the reset that replaced it (3 climbs)

const current = () => (f.db.prepare("select id from setter_sets where wall_id = 'w1' and status = 'current'").get() as { id: string } | undefined)?.id ?? null;
const liveSet = () => (f.db.prepare("select id from sets where wall_id = 'w1' and status != 'archived' and ended_at is null").get() as { id: string } | undefined)?.id ?? null;
const ascents = () => f.db.prepare('select id, user_id, climb_id, set_id, wall_id from ascents order by id').all();
const banks = (setId: string) => (f.db.prepare('select count(*) as n from bank_events where set_id = ?').get(setId) as { n: number }).n;
const colorId = (hex: string) => (f.db.prepare('select id from setter_colors where hex = ?').get(hex) as { id: string }).id;
const send = (id: string, climbId: string, setId: string) =>
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    values ('${id}', 'c${id}', '${climber}', '${climbId}', '${setId}', 'w1', (select gym_id from walls where id = 'w1'), 'vekt', 'CORE', ${NOW}, ${NOW}, 'verified', 1)`);
const change = (setId: string, expectCurrent: string | null, who = cookie) => f.call('POST', '/api/setter/walls/w1/live-set', { setId, expectCurrent }, who);

beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
  climber = (await f.signIn('cleo')).id;
  f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]' where id = 'w1'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature) values
    ('c1', 's1', 'p1', 0, 10, 0, 'V4', 4, '#7f0f7e', '#7f0f7e', '[]', 0),
    ('c2', 's1', 'p2', 1, 30, 0, 'V2', 2, '#389867', '#389867', '[]', 0)`);
  await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie);
  first = current()!;
  send('a1', 'c1', 's1'); // a tick on the first set while it was up
  const res = await f.call('POST', '/api/setter/walls/w1/sets', { name: 'Reset', setDate: NOW, distribution: [{ colorId: colorId('#389867'), counts: { '3': 3 } }], setNow: true }, cookie);
  second = (await res.json()).id;
  const secondClimb = (f.db.prepare('select id from climbs where set_id = ? order by spatial_index limit 1').get(liveSet()) as { id: string }).id;
  send('a2', secondClimb, liveSet()!); // a tick on the reset
});

describe('the choices', () => {
  it('lists the set that is up and the older sets with what each would put up', async () => {
    const res = await f.call('GET', '/api/setter/walls/w1/live-set', undefined, cookie);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.current).toMatchObject({ id: second, climbs: 3 });
    expect(body.past).toEqual([expect.objectContaining({ id: first, climbs: 2 })]);
  });

  it('is for admins only', async () => {
    const sam = await f.signIn('sam');
    f.addStaff(sam.email, 'setter');
    expect((await f.call('GET', '/api/setter/walls/w1/live-set', undefined, sam.cookie)).status).toBe(403);
  });
});

describe('putting an older set back up', () => {
  it('makes it the live set on the setter and climber maps, and the reset comes down', async () => {
    const res = await change(first, second);
    expect(res.status).toBe(200);
    expect(current()).toBe(first);
    expect(f.db.prepare('select status, ended_at from setter_sets where id = ?').get(first)).toEqual({ status: 'current', ended_at: null });
    expect(f.db.prepare('select status from setter_sets where id = ?').get(second)).toEqual({ status: 'past' });

    const map = await (await f.call('GET', '/api/gyms/sst')).json();
    const onWall = map.climbs.filter((c: { wallId: string }) => c.wallId === 'w1');
    expect(onWall.map((c: { grade: string }) => c.grade).sort()).toEqual(['V2', 'V4']);

    const wall = await (await f.call('GET', '/api/setter/walls/w1', undefined, cookie)).json();
    expect(wall.current.id).toBe(first);
    expect(wall.current.climbs).toHaveLength(2);
    expect(wall.past.map((s: { id: string }) => s.id)).toEqual([second]);
  });

  it('keeps every ascent on both sets as it was, and banks the first set only once', async () => {
    const before = ascents();
    const firstBanks = banks('s1');
    expect((await change(first, second)).status).toBe(200);
    expect(ascents()).toEqual(before);
    expect(banks('s1')).toBe(firstBanks);
    expect(f.db.prepare("select status from sets where id = 's1'").get()).toEqual({ status: 'archived' });
  });

  it('can go back to the reset again', async () => {
    await change(first, second);
    expect((await change(second, first)).status).toBe(200);
    expect(current()).toBe(second);
    const map = await (await f.call('GET', '/api/gyms/sst')).json();
    expect(map.climbs.filter((c: { wallId: string }) => c.wallId === 'w1')).toHaveLength(3);
  });

  it('refuses a setter and changes nothing', async () => {
    const sam = await f.signIn('sam');
    f.addStaff(sam.email, 'setter');
    const res = await change(first, second, sam.cookie);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'admin_only' });
    expect(current()).toBe(second);
  });

  it('refuses when the set that is up changed since the admin looked', async () => {
    const res = await change(first, 'someone-else');
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'changed' });
    expect(current()).toBe(second);
  });

  it('refuses a set that is up now, planned, deleted, or on another wall', async () => {
    expect((await change(second, second)).status).toBe(409);
    const planned = (await (await f.call('POST', '/api/setter/walls/w1/sets', { name: 'Next', setDate: NOW, distribution: [{ colorId: colorId('#389867'), counts: { '3': 1 } }], setNow: false }, cookie)).json()).id;
    expect((await change(planned, second)).status).toBe(404);
    const elsewhere = (await (await f.call('POST', '/api/setter/walls/w2/sets', { name: 'W2', setDate: NOW, distribution: [{ colorId: colorId('#389867'), counts: { '3': 1 } }], setNow: true }, cookie)).json()).id;
    f.db.exec(`update setter_sets set status = 'past' where id = '${elsewhere}'`);
    expect((await change(elsewhere, second)).status).toBe(404);
    f.db.exec(`update setter_sets set deleted_at = ${NOW} where id = '${first}'`);
    expect((await change(first, second)).status).toBe(404);
    expect((await change('nope', second)).status).toBe(404);
    expect(current()).toBe(second);
  });

  it('puts back only the climbs that were on the map: a climb held back from a publish stays off', async () => {
    const held = (f.db.prepare('select id from setter_climbs where set_id = ? order by created_at limit 1').get(second) as { id: string }).id;
    f.db.prepare('update setter_climbs set live_climb_id = null, grade = null where id = ?').run(held);
    await change(first, second);
    const choices = await (await f.call('GET', '/api/setter/walls/w1/live-set', undefined, cookie)).json();
    expect(choices.past).toEqual([expect.objectContaining({ id: second, climbs: 2 })]);
    expect((await change(second, first)).status).toBe(200);
    const map = await (await f.call('GET', '/api/gyms/sst')).json();
    expect(map.climbs.filter((c: { wallId: string }) => c.wallId === 'w1')).toHaveLength(2);
    expect(f.db.prepare('select live_climb_id from setter_climbs where id = ?').get(held)).toEqual({ live_climb_id: null });
  });

  it('refuses a set with nothing left to put up', async () => {
    f.db.exec(`update setter_climbs set stripped_at = ${NOW} where set_id = '${first}'`);
    const res = await change(first, second);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'nothing_to_put_up' });
    expect(current()).toBe(second);
  });

  it('works on a wall with nothing up', async () => {
    expect((await f.call('POST', `/api/setter/sets/${second}/delete`, { confirm: 'delete' }, cookie)).status).toBe(200);
    expect(current()).toBeNull();
    expect((await change(first, null)).status).toBe(200);
    expect(current()).toBe(first);
    expect(liveSet()).not.toBeNull();
  });
});

describe('several changes at once', () => {
  const states = () => ({ live: f.db.prepare("select count(*) as n from sets where wall_id = 'w1' and status != 'archived' and ended_at is null").get(), current: f.db.prepare("select live_set_id from setter_sets where wall_id = 'w1' and status = 'current'").all() });

  it('two different older sets put up together leave one set up, and the other press is refused', async () => {
    const res = await f.call('POST', '/api/setter/walls/w1/sets', { name: 'Third', setDate: NOW, distribution: [{ colorId: colorId('#389867'), counts: { '3': 1 } }], setNow: true }, cookie);
    const third = (await res.json()).id;
    const rs = await Promise.all([change(first, third), change(second, third)]);
    expect(rs.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(states()).toEqual({ live: { n: 1 }, current: [{ live_set_id: liveSet() }] });
  });

  it('a press that lands once its set is already up does not put it up again', async () => {
    expect((await change(first, second)).status).toBe(200);
    const up = liveSet();
    expect(await publishSet(f.env, first, Date.now() + 1, { wasLive: true })).toEqual({ published: 0, heldBack: [], lost: true });
    expect(liveSet()).toBe(up);
  });

  it('a set can be changed back straight away', async () => {
    expect((await change(first, second)).status).toBe(200);
    expect((await change(second, first)).status).toBe(200);
    expect(current()).toBe(second);
  });
});
