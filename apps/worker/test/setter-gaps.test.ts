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
