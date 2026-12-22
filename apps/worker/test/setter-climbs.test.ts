// The wall read and versioned climb edits that reach the live climb on the climber map.
import { beforeEach, describe, expect, it } from 'vitest';
import type { ClimbEdit, SetterClimb } from '@vekt/shared';
import { NOW } from './sets-fixture';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';

let f: SetterFixture;
let cookie: string;

beforeEach(async () => {
  f = setterFixture();
  cookie = (await owner(f)).cookie;
  f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]' where id = 'w1'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature)
    values ('c1', 's1', 'p1', 0, 10, 20, 'V4', 4, '#7f0f7e', '#7f0f7e', '[]', 0)`);
  await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie);
});

const wall = async (cookieOf = cookie) => (await f.call('GET', '/api/setter/walls/w1', undefined, cookieOf)).json();
const edit = (climb: SetterClimb, change: Partial<ClimbEdit>): ClimbEdit => ({
  version: climb.version, colorId: climb.colorId, grade: climb.grade, status: climb.status, setterIds: climb.setterIds, tags: climb.tags,
  risk: climb.risk, intensity: climb.intensity, complexity: climb.complexity, notes: climb.notes, name: climb.name, gem: climb.gem,
  benchmark: climb.benchmark, points: climb.points, pin: climb.pin, dateSet: climb.dateSet, ...change,
});
const live = () => f.db.prepare("select grade_label, grade_numeric, pin_x, pin_y, style_tags_json from climbs where id = 'c1'").get();

describe('wall', () => {
  it('returns the drawing and the current set', async () => {
    const w = await wall();
    expect(w).toMatchObject({ id: 'w1', name: 'The Arch', gymSlug: 'sst', polyline: [[0, 0], [100, 0]], labelAt: [50, 0], pending: null, past: [] });
    expect(w.current.status).toBe('current');
    expect(w.current.climbs).toEqual([expect.objectContaining({ grade: 4, pin: [10, 20], live: true, version: 1 })]);
    expect(w.parts).toBeNull();
  });

  it('sends the wall’s 3D parts when it has them, as the climber map reads them', async () => {
    const parts = [{ kind: 'block', poly: [[0, 0], [10, 0], [10, 4]] }, { kind: 'rib', line: [[10, 2], [100, 2]] }];
    f.db.exec(`update walls set parts_json = '${JSON.stringify(parts)}' where id = 'w1'`);
    expect((await wall()).parts).toEqual(parts);
    f.db.exec(`update walls set parts_json = '[{"kind":"blob"}]' where id = 'w1'`);
    expect((await wall()).parts).toBeNull();
  });
});

describe('climb edits', () => {
  it('saves and reaches the live climb', async () => {
    const climb = (await wall()).current.climbs[0] as SetterClimb;
    const res = await f.call('PUT', `/api/setter/climbs/${climb.id}`, edit(climb, { grade: 6, pin: [12, 22], tags: ['holds-crimp'] }), cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ grade: 6, pin: [12, 22], version: 2 });
    expect(live()).toEqual({ grade_label: 'V6', grade_numeric: 6, pin_x: 12, pin_y: 22, style_tags_json: '["holds-crimp"]' });
  });

  it('refuses a stale save and keeps the first one', async () => {
    const climb = (await wall()).current.climbs[0] as SetterClimb;
    expect((await f.call('PUT', `/api/setter/climbs/${climb.id}`, edit(climb, { grade: 6 }), cookie)).status).toBe(200);
    const stale = await f.call('PUT', `/api/setter/climbs/${climb.id}`, edit(climb, { grade: 2 }), cookie);
    expect(stale.status).toBe(409);
    expect(await stale.json()).toEqual({ error: 'stale' });
    expect(live()).toMatchObject({ grade_label: 'V6' });
    expect((await wall()).current.climbs[0]).toMatchObject({ grade: 6, version: 2 });
  });

  it('writes V? to the map when the grade is cleared', async () => {
    const climb = (await wall()).current.climbs[0] as SetterClimb;
    await f.call('PUT', `/api/setter/climbs/${climb.id}`, edit(climb, { grade: null }), cookie);
    expect(live()).toMatchObject({ grade_label: 'V?', grade_numeric: null });
  });

  it('refuses every climb edit while Plastic runs the gym, and leaves the map alone', async () => {
    const climb = (await wall()).current.climbs[0] as SetterClimb;
    f.db.exec("update setter_gyms set run_by_vekt = 0 where gym_id = 'sst'");
    const put = await f.call('PUT', `/api/setter/climbs/${climb.id}`, edit(climb, { grade: 6, tags: ['holds-crimp'] }), cookie);
    expect(put.status).toBe(409);
    expect(await put.json()).toEqual({ error: 'not_run_by_vekt' });
    const tag = await f.call('POST', '/api/setter/climbs/tag', { ids: [climb.id], add: ['holds-crimp'], remove: [] }, cookie);
    expect(await tag.json()).toEqual({ error: 'not_run_by_vekt' });
    const many = await f.call('POST', '/api/setter/climbs/edit-many', { climbs: [{ id: climb.id, version: climb.version }], set: { grade: 6 } }, cookie);
    expect(await many.json()).toEqual({ error: 'not_run_by_vekt' });
    expect(live()).toEqual({ grade_label: 'V4', grade_numeric: 4, pin_x: 10, pin_y: 20, style_tags_json: '[]' });
  });

  it('refuses to edit a climb of a past set or a stripped climb', async () => {
    const climb = (await wall()).current.climbs[0] as SetterClimb;
    f.db.exec(`update setter_sets set status = 'past' where id = '${climb.setId}'`);
    const past = await f.call('PUT', `/api/setter/climbs/${climb.id}`, edit(climb, { grade: 6 }), cookie);
    expect(past.status).toBe(409);
    expect(await past.json()).toEqual({ error: 'not_editable' });
    expect(live()).toMatchObject({ grade_label: 'V4' });
    f.db.exec(`update setter_sets set status = 'current' where id = '${climb.setId}'`);
    f.db.exec(`update setter_climbs set stripped_at = 1 where id = '${climb.id}'`);
    const stripped = await f.call('PUT', `/api/setter/climbs/${climb.id}`, edit(climb, { notes: 'gone' }), cookie);
    expect(await stripped.json()).toEqual({ error: 'not_editable' });
  });

  it('credits only the gym’s own setters, keeping any already on the climb', async () => {
    const climb = (await wall()).current.climbs[0] as SetterClimb;
    f.db.exec(`update setter_climbs set setter_ids_json = '["old"]' where id = '${climb.id}'`);
    const me = (f.db.prepare("select id from setter_staff where gym_id = 'sst' and removed_at is null").get() as { id: string }).id;
    const ghost = await f.call('PUT', `/api/setter/climbs/${climb.id}`, edit(climb, { setterIds: ['old', 'ghost'] }), cookie);
    expect(ghost.status).toBe(400);
    expect(await ghost.json()).toEqual({ error: 'setter_not_found' });
    const many = await f.call('POST', '/api/setter/climbs/edit-many', { climbs: [{ id: climb.id, version: climb.version }], set: { setterIds: ['ghost'] } }, cookie);
    expect(await many.json()).toEqual({ error: 'setter_not_found' });
    const ok = await f.call('PUT', `/api/setter/climbs/${climb.id}`, edit(climb, { setterIds: ['old', me] }), cookie);
    expect((await ok.json()).setterIds).toEqual(['old', me]);
  });

  it('refuses staff of another gym', async () => {
    f.db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values ('m', 'memorial', 'Memorial', 'America/Chicago', 0, 0, '{}', '{}')`);
    const s = await f.signIn('other');
    f.addStaff(s.email, 'admin', 'm');
    const climb = (await wall()).current.climbs[0] as SetterClimb;
    expect((await f.call('PUT', `/api/setter/climbs/${climb.id}`, edit(climb, { grade: 1 }), s.cookie)).status).toBe(403);
    expect((await f.call('GET', '/api/setter/walls/w1', undefined, s.cookie)).status).toBe(403);
  });
});
