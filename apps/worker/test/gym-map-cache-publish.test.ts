// A setter's publish drops this data centre's cached climber map, so the new climbs show at once (D37a).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NOW } from './sets-fixture';
import { owner, setterFixture, type SetterFixture } from './setter-fixture';
import { installCaches } from './cache-stub';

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
  installCaches();
});
afterEach(() => vi.unstubAllGlobals());

const grades = async () =>
  ((await (await f.call('GET', '/api/gyms/sst')).json()).climbs as { wallId: string; grade: string }[]).filter((c) => c.wallId === 'w1').map((c) => c.grade);

describe('publish and the cached map', () => {
  it('the map shows the published climbs at once, though the old set was cached', async () => {
    const pending = await (
      await f.call('POST', '/api/setter/walls/w1/sets', { name: 'Zone reset', setDate: NOW, distribution: [{ colorId: purple, counts: { '3': 2 } }], setNow: false }, cookie)
    ).json();
    expect(await grades()).toEqual(['V4']); // cached now
    expect((await f.call('POST', `/api/setter/sets/${pending.id}/publish`, {}, cookie)).status).toBe(200);
    expect(await grades()).toEqual(['V3', 'V3']);
  });

  it('a new set put up at once (setNow) shows at once too', async () => {
    expect(await grades()).toEqual(['V4']);
    const res = await f.call('POST', '/api/setter/walls/w1/sets', { name: 'Zone reset', setDate: NOW, distribution: [{ colorId: purple, counts: { '5': 1 } }], setNow: true }, cookie);
    expect(res.status).toBe(200);
    expect(await grades()).toEqual(['V5']);
  });

  it('a refused publish leaves the cached map alone', async () => {
    expect(await grades()).toEqual(['V4']);
    f.db.exec(`update climbs set grade_label = 'V6' where id = 'c1'`);
    expect((await f.call('POST', '/api/setter/sets/nope/publish', {}, cookie)).ok).toBe(false);
    expect(await grades()).toEqual(['V4']);
  });
});
