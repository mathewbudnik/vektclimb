// Stage 8 gaps: edit a set, retire a colour, the gym's default rotation, and the wall's rev.
import { beforeEach, describe, expect, it } from 'vitest';
import { NOW } from './sets-fixture';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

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

const API = '/api/setter';
const reset = (setNow: boolean, wall = 'w1', counts: Record<string, number> = { '3': 2 }) =>
  f.call('POST', `${API}/walls/${wall}/sets`, { name: 'Zone reset', setDate: NOW, distribution: [{ colorId: purple, counts }], setNow }, cookie);

describe('PUT /sets/:id', () => {
  it('renames a set and changes its notes; a pending set can move to another day at 12:00 gym time', async () => {
    const made = await (await reset(false)).json();
    const res = await f.call('PUT', `${API}/sets/${made.id}`, { name: '  New name ', notes: 'wash first', setDate: '2026-07-04' }, cookie);
    expect(res.status).toBe(200);
    const set = await res.json();
    expect(set).toMatchObject({ id: made.id, name: 'New name', notes: 'wash first', status: 'pending' });
    expect(new Date(set.setDate).toISOString()).toBe('2026-07-04T17:00:00.000Z');
    expect(set.climbs).toHaveLength(2);
    const cleared = await (await f.call('PUT', `${API}/sets/${made.id}`, { name: 'Again', notes: null }, cookie)).json();
    expect(cleared).toMatchObject({ name: 'Again', notes: null, setDate: set.setDate });
  });

  it('moves a date only for a pending set: a current set answers not_pending and keeps everything', async () => {
    const made = await (await reset(true)).json();
    const res = await f.call('PUT', `${API}/sets/${made.id}`, { name: 'Renamed', notes: null, setDate: '2026-07-04' }, cookie);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'not_pending' });
    expect(f.db.prepare('select name, set_date from setter_sets where id = ?').get(made.id)).toEqual({ name: 'Zone reset', set_date: NOW });
    const ok = await f.call('PUT', `${API}/sets/${made.id}`, { name: 'Renamed', notes: 'n' }, cookie);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ name: 'Renamed', notes: 'n', status: 'current', setDate: NOW });
  });

  it('is for staff of the gym, and validates the body', async () => {
    const made = await (await reset(false)).json();
    const body = { name: 'X', notes: null };
    expect((await f.call('PUT', `${API}/sets/${made.id}`, body)).status).toBe(401);
    const stranger = await f.signIn('stranger');
    expect((await f.call('PUT', `${API}/sets/${made.id}`, body, stranger.cookie)).status).toBe(403);
    f.addStaff(stranger.email, 'setter');
    expect((await f.call('PUT', `${API}/sets/${made.id}`, body, stranger.cookie)).status).toBe(200);
    for (const bad of [{ ...body, name: '' }, { ...body, name: 'x'.repeat(61) }, { ...body, notes: 'x'.repeat(501) }, { ...body, setDate: '2026-13-45' }, { name: 'X' }]) {
      expect((await f.call('PUT', `${API}/sets/${made.id}`, bad, cookie)).status).toBe(400);
    }
    expect((await f.call('PUT', `${API}/sets/nope`, body, cookie)).status).toBe(404);
  });
});

describe('DELETE /gyms/:slug/colors/:id', () => {
  const add = async (name: string, hex: string) => {
    const list = await (await f.call('POST', `${API}/gyms/sst/colors`, { name, hex }, cookie)).json();
    return list.find((c: { name: string }) => c.name === name).id as string;
  };

  it('retires a colour nobody uses and drops its clash pairs; the list no longer shows it', async () => {
    const teal = await add('Teal', '#008080');
    const lime = await add('Lime', '#00ff00');
    await f.call('POST', `${API}/gyms/sst/clashes`, { a: teal, b: lime }, cookie);
    await f.call('POST', `${API}/gyms/sst/clashes`, { a: teal, b: purple }, cookie);
    await f.call('POST', `${API}/gyms/sst/clashes`, { a: lime, b: purple }, cookie);
    const res = await f.call('DELETE', `${API}/gyms/sst/colors/${teal}`, undefined, cookie);
    expect(res.status).toBe(200);
    expect((await res.json()).map((c: { id: string }) => c.id)).not.toContain(teal);
    expect(f.db.prepare('select retired_at from setter_colors where id = ?').get(teal)).toEqual({ retired_at: expect.any(Number) });
    expect(await (await f.call('GET', `${API}/gyms/sst/clashes`, undefined, cookie)).json()).toEqual([expect.objectContaining(lime < purple ? { a: lime, b: purple } : { a: purple, b: lime })]);
    expect((await f.call('DELETE', `${API}/gyms/sst/colors/${teal}`, undefined, cookie)).status).toBe(404); // already retired
  });

  it('is refused with the count while a climb in a pending or current set uses it; stripped and deleted ones do not count', async () => {
    const teal = await add('Teal', '#008080');
    const made = await (await f.call('POST', `${API}/walls/w1/sets`, { name: 'R', setDate: NOW, distribution: [{ colorId: teal, counts: { '3': 3 } }], setNow: false }, cookie)).json();
    const res = await f.call('DELETE', `${API}/gyms/sst/colors/${teal}`, undefined, cookie);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'in_use', count: 3 });
    expect(f.db.prepare('select retired_at from setter_colors where id = ?').get(teal)).toEqual({ retired_at: null });
    const [a, b] = made.climbs as { id: string }[];
    f.db.exec(`update setter_climbs set stripped_at = 1 where id = '${a!.id}'; update setter_climbs set deleted_at = 1 where id = '${b!.id}'`);
    expect(await (await f.call('DELETE', `${API}/gyms/sst/colors/${teal}`, undefined, cookie)).json().then((x) => x.error)).toBe('in_use'); // one left
    f.db.exec(`update setter_climbs set deleted_at = 1 where color_id = '${teal}'`);
    expect((await f.call('DELETE', `${API}/gyms/sst/colors/${teal}`, undefined, cookie)).status).toBe(200);
  });

  it('is for admins, and only for this gym\'s colours', async () => {
    const teal = await add('Teal', '#008080');
    const setter = await f.signIn('sam');
    f.addStaff(setter.email, 'setter');
    expect((await f.call('DELETE', `${API}/gyms/sst/colors/${teal}`, undefined, setter.cookie)).status).toBe(403);
    expect((await f.call('DELETE', `${API}/gyms/sst/colors/nope`, undefined, cookie)).status).toBe(404);
  });
});

describe('PUT /gyms/:slug/settings', () => {
  const put = (b: unknown, ck = cookie) => f.call('PUT', `${API}/gyms/sst/settings`, b, ck);
  const targets = async () => (await f.call('GET', `${API}/gyms/sst/targets`, undefined, cookie)).json();

  it('sets the gym\'s default rotation, which the targets read and the gym screen uses, and leaves run_by_vekt alone', async () => {
    expect((await targets()).staleWeeks).toBe(8);
    const res = await put({ staleWeeks: 12 });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ staleWeeks: 12 });
    expect((await targets()).staleWeeks).toBe(12);
    expect(f.db.prepare('select run_by_vekt, stale_weeks from setter_gyms where gym_id = ?').get('sst')).toEqual({ run_by_vekt: 1, stale_weeks: 12 });
    expect((await (await f.call('GET', `${API}/gyms/sst`, undefined, cookie)).json()).staleWeeks).toBe(12);
  });

  it('makes the row when the gym has none, still not run by VEKT', async () => {
    f.db.exec('delete from setter_gyms');
    expect((await put({ staleWeeks: 6 })).status).toBe(200);
    expect(f.db.prepare('select run_by_vekt, stale_weeks from setter_gyms where gym_id = ?').get('sst')).toEqual({ run_by_vekt: 0, stale_weeks: 6 });
  });

  it('takes whole weeks from 1 to 520, from admins only', async () => {
    for (const bad of [{ staleWeeks: 0 }, { staleWeeks: 521 }, { staleWeeks: 2.5 }, { staleWeeks: '8' }, {}]) expect((await put(bad)).status).toBe(400);
    expect((await put({ staleWeeks: 520 })).status).toBe(200);
    expect((await put({ staleWeeks: 1 })).status).toBe(200);
    const setter = await f.signIn('sam');
    f.addStaff(setter.email, 'setter');
    expect((await put({ staleWeeks: 4 }, setter.cookie)).status).toBe(403);
    expect((await targets()).staleWeeks).toBe(1);
  });
});

describe('GET /walls/:id rev', () => {
  const get = (q = '') => f.call('GET', `${API}/walls/w1${q}`, undefined, cookie);

  it('carries a rev, and answers 204 for the same one', async () => {
    const wall = await (await get()).json();
    expect(typeof wall.rev).toBe('string');
    const same = await get(`?rev=${encodeURIComponent(wall.rev)}`);
    expect(same.status).toBe(204);
    expect(await same.text()).toBe('');
    expect((await get('?rev=other')).status).toBe(200);
  });

  it('changes when a climb of the current or pending set is added, edited or removed, or a set is made, published or renamed', async () => {
    const seen = new Set<string>([(await (await get()).json()).rev]);
    const step = async (name: string) => {
      const rev = (await (await get()).json()).rev as string;
      expect(seen.has(rev), name).toBe(false);
      seen.add(rev);
    };
    const made = await (await reset(false)).json();
    await step('a pending set made');
    await f.call('POST', `${API}/climbs`, { setId: made.id, colorId: purple, grade: 5 }, cookie);
    await step('a climb added to the pending set');
    f.db.exec(`update setter_climbs set version = version + 1, updated_at = updated_at + 1 where id = '${made.climbs[0].id}'`);
    await step('a climb edited');
    await f.call('PUT', `${API}/sets/${made.id}`, { name: 'Renamed', notes: null }, cookie);
    await step('the pending set renamed');
    await f.call('DELETE', `${API}/climbs/${made.climbs[1].id}`, undefined, cookie);
    await step('a climb deleted');
    await f.call('POST', `${API}/sets/${made.id}/publish`, {}, cookie);
    await step('published');
    f.db.exec(`update setter_climbs set stripped_at = 9, version = version + 1 where id = '${made.climbs[0].id}'`);
    await step('a climb stripped');
  });
});

describe('wall rev and past sets', () => {
  it('changes when a past set is renamed', async () => {
    const first = await (await reset(true)).json();
    await reset(true); // the first goes past
    const rev = (await (await f.call('GET', `${API}/walls/w1`, undefined, cookie)).json()).rev;
    await f.call('PUT', `${API}/sets/${first.id}`, { name: 'Old name', notes: null }, cookie);
    expect((await (await f.call('GET', `${API}/walls/w1`, undefined, cookie)).json()).rev).not.toBe(rev);
  });
});
