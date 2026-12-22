// Setter photos and video: upload, list, serve, delete, the limits, who may, clean-up with climbs, the sweep, and the off state.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SetterMediaItemSchema, SetterMediaListSchema } from '@vekt/shared';
import { app } from '../src/index';
import { NOW } from './sets-fixture';
import { ORIGIN, owner, setterFixture, type SetterFixture } from './setter-fixture';

let f: SetterFixture;
let cookie: string;
let ip = 0;

/** The beta tests' in-memory bucket under the SETTER_MEDIA binding, plus the `list` the sweep needs. */
function bindMedia() {
  const bucket = f.env.BETA as unknown as Record<string, unknown>;
  const list = async ({ prefix }: { prefix: string }) => ({
    objects: [...f.r2.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })),
    truncated: false,
  });
  f.env.SETTER_MEDIA = { ...bucket, list } as unknown as R2Bucket;
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = setterFixture();
  bindMedia();
  cookie = (await owner(f)).cookie;
  f.db.exec(`update walls set polyline_json = '[[0,0],[100,0]]', label_at_json = '[50,0]' where id = 'w1'`);
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW})`);
  f.db.exec(`insert into climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, hold_color2, style_tags_json, is_feature) values
    ('c1', 's1', 'p1', 0, 10, 0, 'V4', 4, '#7f0f7e', '#7f0f7e', '[]', 0),
    ('c2', 's1', 'p2', 1, 30, 0, 'V2', 2, '#389867', '#389867', '[]', 0)`);
  await f.call('POST', '/api/setter/gyms/sst/adopt', {}, cookie);
});
afterEach(() => vi.useRealTimers());

const bytesOf = (n: number) => new Uint8Array(n).map((_, i) => i % 251);

/** A raw-body PUT; `length` overrides the declared Content-Length. */
const put = (path: string, who: string | undefined, o: { type: string; bytes?: Uint8Array; length?: number }) => {
  const bytes = o.bytes ?? bytesOf(10);
  return app.request(
    `${ORIGIN}${path}`,
    {
      method: 'PUT',
      headers: { origin: ORIGIN, 'content-type': o.type, 'content-length': String(o.length ?? bytes.length), 'cf-connecting-ip': `10.8.0.${++ip % 250}`, ...(who ? { cookie: who } : {}) },
      body: bytes,
    },
    f.env,
  );
};

const wall = async () => (await f.call('GET', '/api/setter/walls/w1', undefined, cookie)).json();
const currentClimbs = async (): Promise<{ id: string }[]> => (await wall()).current.climbs;
const liveRows = () => f.db.prepare('select id, kind, key from setter_media where deleted_at is null').all() as { id: string; kind: string; key: string }[];
const photo = async (climbId: string, who = cookie) => {
  const res = await put(`/api/setter/climbs/${climbId}/media?kind=photo&width=2000&height=1500`, who, { type: 'image/jpeg' });
  expect(res.status).toBe(201);
  return SetterMediaItemSchema.parse(await res.json());
};
const listClimb = async (climbId: string) => SetterMediaListSchema.parse(await (await f.call('GET', `/api/setter/climbs/${climbId}/media`, undefined, cookie)).json()).items;

describe('setter media', () => {
  it('status says on with the binding, and is never cached', async () => {
    const res = await f.call('GET', '/api/setter/media/status');
    expect(await res.json()).toEqual({ enabled: true });
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('uploads a climb photo, lists it and serves the bytes behind a signed url', async () => {
    const [c] = await currentClimbs();
    const item = await photo(c!.id);
    expect(item).toMatchObject({ kind: 'climb_photo', climbId: c!.id, contentType: 'image/jpeg', width: 2000, height: 1500 });
    expect([...f.r2.keys()]).toEqual([`setter/sst/climb_photo/${item.id}.jpg`]);
    const items = await listClimb(c!.id);
    expect(items.map((i) => i.id)).toEqual([item.id]);
    const file = await f.call('GET', items[0]!.url);
    expect(file.status).toBe(200);
    expect(file.headers.get('content-type')).toBe('image/jpeg');
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(bytesOf(10));
  });

  it('serves a byte range', async () => {
    const [c] = await currentClimbs();
    const item = await photo(c!.id);
    const res = await app.request(`${ORIGIN}${item.url}`, { headers: { range: 'bytes=2-4' } }, f.env);
    expect(res.status).toBe(206);
    expect(res.headers.get('content-range')).toBe('bytes 2-4/10');
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([2, 3, 4]);
  });

  it('refuses a bad or expired signature', async () => {
    const [c] = await currentClimbs();
    const item = await photo(c!.id);
    expect((await f.call('GET', item.url.replace(/sig=[^&]+/, 'sig=AAAA'))).status).toBe(403);
    vi.setSystemTime(NOW + 4300_000);
    expect((await f.call('GET', item.url)).status).toBe(403);
  });

  it('a set photo and climb media all show in the set list', async () => {
    const w = await wall();
    const c = w.current.climbs[0];
    await photo(c.id);
    const res = await put(`/api/setter/sets/${w.current.id}/media?width=1200&height=800`, cookie, { type: 'image/png' });
    expect(res.status).toBe(201);
    const items = SetterMediaListSchema.parse(await (await f.call('GET', `/api/setter/sets/${w.current.id}/media`, undefined, cookie)).json()).items;
    expect(items.map((i) => [i.kind, i.climbId]).sort()).toEqual([['climb_photo', c.id], ['set_photo', null]]);
  });

  it('a 20-second video uploads; a second one replaces it and removes the first object', async () => {
    const [c] = await currentClimbs();
    const first = await put(`/api/setter/climbs/${c!.id}/media?kind=video&durationS=20`, cookie, { type: 'video/mp4' });
    expect(first.status).toBe(201);
    const a = SetterMediaItemSchema.parse(await first.json());
    expect(a.durationS).toBe(20);
    const second = await put(`/api/setter/climbs/${c!.id}/media?kind=video&durationS=8.4`, cookie, { type: 'video/quicktime' });
    expect(second.status).toBe(201);
    const b = SetterMediaItemSchema.parse(await second.json());
    expect((await listClimb(c!.id)).map((i) => i.id)).toEqual([b.id]);
    expect([...f.r2.keys()]).toEqual([`setter/sst/climb_video/${b.id}.mov`]);
    expect(a.id).not.toBe(b.id);
  });

  describe('refusals write nothing', () => {
    afterEach(() => {
      expect(f.r2.size).toBe(0);
      expect(liveRows()).toEqual([]);
    });

    it('a 13 MB photo', async () => {
      const [c] = await currentClimbs();
      const res = await put(`/api/setter/climbs/${c!.id}/media?kind=photo`, cookie, { type: 'image/jpeg', length: 13_000_000 });
      expect(res.status).toBe(413);
      expect(await res.json()).toEqual({ error: 'too_large' });
    });

    it('a 61-second video', async () => {
      const [c] = await currentClimbs();
      const res = await put(`/api/setter/climbs/${c!.id}/media?kind=video&durationS=61`, cookie, { type: 'video/mp4' });
      expect(res.status).toBe(413);
      expect(await res.json()).toEqual({ error: 'too_long' });
    });

    it('a video with no length', async () => {
      const [c] = await currentClimbs();
      expect((await put(`/api/setter/climbs/${c!.id}/media?kind=video`, cookie, { type: 'video/mp4' })).status).toBe(400);
    });

    it('a 101 MB video', async () => {
      const [c] = await currentClimbs();
      const res = await put(`/api/setter/climbs/${c!.id}/media?kind=video&durationS=30`, cookie, { type: 'video/mp4', length: 101_000_000 });
      expect(res.status).toBe(413);
    });

    it('a wrong type, for a photo and for a video', async () => {
      const [c] = await currentClimbs();
      expect((await put(`/api/setter/climbs/${c!.id}/media?kind=photo`, cookie, { type: 'text/html' })).status).toBe(415);
      expect((await put(`/api/setter/climbs/${c!.id}/media?kind=video&durationS=5`, cookie, { type: 'image/jpeg' })).status).toBe(415);
      expect((await put(`/api/setter/climbs/${c!.id}/media?kind=photo`, cookie, { type: 'video/mp4' })).status).toBe(415);
    });

    it('a body shorter than it said', async () => {
      const [c] = await currentClimbs();
      const res = await put(`/api/setter/climbs/${c!.id}/media?kind=photo`, cookie, { type: 'image/jpeg', bytes: bytesOf(10), length: 20 });
      expect(res.status).toBe(400);
    });

    it('a caller who is not staff, signed out, or staff at another gym', async () => {
      const [c] = await currentClimbs();
      const stranger = await f.signIn('stranger');
      expect((await put(`/api/setter/climbs/${c!.id}/media?kind=photo`, stranger.cookie, { type: 'image/jpeg' })).status).toBe(403);
      expect((await put(`/api/setter/climbs/${c!.id}/media?kind=photo`, undefined, { type: 'image/jpeg' })).status).toBe(401);
      f.db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json) values ('m', 'memorial', 'Memorial', 'America/Chicago', 0, 0, '{}', '{}')`);
      const other = await f.signIn('other');
      f.addStaff(other.email, 'admin', 'm');
      expect((await put(`/api/setter/climbs/${c!.id}/media?kind=photo`, other.cookie, { type: 'image/jpeg' })).status).toBe(403);
      expect((await f.call('GET', `/api/setter/climbs/${c!.id}/media`, undefined, other.cookie)).status).toBe(403);
    });

    it('a planned climb another setter holds, for a setter', async () => {
      const res = await f.call('POST', '/api/setter/walls/w2/sets', { name: 'Reset', setDate: NOW, distribution: [{ colorId: colorIdOf(), counts: { '3': 1 } }], setNow: false }, cookie);
      const planned = (await res.json()).climbs[0];
      const sam = await f.signIn('sam');
      f.addStaff(sam.email, 'setter');
      const alex = await f.signIn('alex');
      f.addStaff(alex.email, 'setter');
      const alexId = (f.db.prepare('select id from setter_staff where email = ?').get(alex.email) as { id: string }).id;
      f.db.prepare('update setter_climbs set claimed_by = ? where id = ?').run(alexId, planned.id);
      const refused = await put(`/api/setter/climbs/${planned.id}/media?kind=photo`, sam.cookie, { type: 'image/jpeg' });
      expect(refused.status).toBe(403);
      expect(((await refused.json()) as { error: string }).error).toBe('not_yours');
    });
  });

  it('the holder and an admin may add to a planned climb', async () => {
    const res = await f.call('POST', '/api/setter/walls/w2/sets', { name: 'Reset', setDate: NOW, distribution: [{ colorId: colorIdOf(), counts: { '3': 1 } }], setNow: false }, cookie);
    const planned = (await res.json()).climbs[0];
    const alex = await f.signIn('alex');
    f.addStaff(alex.email, 'setter');
    const alexId = (f.db.prepare('select id from setter_staff where email = ?').get(alex.email) as { id: string }).id;
    f.db.prepare('update setter_climbs set claimed_by = ? where id = ?').run(alexId, planned.id);
    await photo(planned.id, alex.cookie);
    await photo(planned.id, cookie);
    expect(await listClimb(planned.id)).toHaveLength(2);
  });

  it('stops at six photos on a climb', async () => {
    const [c] = await currentClimbs();
    for (let i = 0; i < 6; i++) await photo(c!.id);
    const res = await put(`/api/setter/climbs/${c!.id}/media?kind=photo`, cookie, { type: 'image/webp' });
    expect(res.status).toBe(409);
    expect(f.r2.size).toBe(6);
  });

  it('delete marks the row and removes the object', async () => {
    const [c] = await currentClimbs();
    const item = await photo(c!.id);
    expect(await (await f.call('DELETE', `/api/setter/media/${item.id}`, undefined, cookie)).json()).toEqual({ ok: true });
    expect(f.r2.size).toBe(0);
    expect(liveRows()).toEqual([]);
    expect(f.db.prepare('select deleted_at from setter_media where id = ?').get(item.id)).toEqual({ deleted_at: NOW });
    expect(await listClimb(c!.id)).toEqual([]);
    expect((await f.call('GET', item.url)).status).toBe(404);
  });

  it('deleting a climb with a photo leaves no live row and no object', async () => {
    const [c, other] = await currentClimbs();
    await photo(c!.id);
    const kept = await photo(other!.id);
    expect((await f.call('DELETE', `/api/setter/climbs/${c!.id}`, undefined, cookie)).status).toBe(200);
    expect(liveRows().map((r) => r.id)).toEqual([kept.id]);
    expect([...f.r2.keys()]).toEqual([`setter/sst/climb_photo/${kept.id}.jpg`]);
  });

  it('publishing only the finished climbs takes the deleted ones’ media', async () => {
    const res = await f.call('POST', '/api/setter/walls/w2/sets', { name: 'Reset', setDate: NOW, distribution: [{ colorId: colorIdOf(), counts: { '3': 2 } }], setNow: false }, cookie);
    const p = await res.json();
    const [done, notDone] = p.climbs;
    f.db.prepare('update setter_climbs set status = 5 where id = ?').run(done.id);
    const keep = await photo(done.id);
    await photo(notDone.id);
    expect((await f.call('POST', `/api/setter/sets/${p.id}/publish`, { finishedOnly: true }, cookie)).status).toBe(200);
    expect(liveRows().map((r) => r.id)).toEqual([keep.id]);
    expect(f.r2.size).toBe(1);
  });

  it('a planned climb or set with media can still be hard-deleted (clearing a day plan does that)', async () => {
    const res = await f.call('POST', '/api/setter/walls/w2/sets', { name: 'Reset', setDate: NOW, distribution: [{ colorId: colorIdOf(), counts: { '3': 1 } }], setNow: false }, cookie);
    const p = await res.json();
    await photo(p.climbs[0].id);
    expect((await put(`/api/setter/sets/${p.id}/media`, cookie, { type: 'image/jpeg' })).status).toBe(201);
    f.db.prepare('delete from setter_climbs where set_id = ?').run(p.id);
    f.db.prepare('delete from setter_sets where id = ?').run(p.id);
    expect(f.db.prepare('select count(*) as n from setter_sets where id = ?').get(p.id)).toEqual({ n: 0 });
    const sweep = await (await f.call('GET', '/api/setter/gyms/sst/media/sweep', undefined, cookie)).json();
    expect(sweep.rowsWithoutParent).toHaveLength(2); // the sweep names them for an admin to clear
  });

  it('deleting a planned set, or dropping its wall from the day, takes its media and its climbs’ media', async () => {
    const plan = async (wallId: string) => {
      const p = await (await f.call('POST', `/api/setter/walls/${wallId}/sets`, { name: 'Reset', setDate: NOW, distribution: [{ colorId: colorIdOf(), counts: { '3': 1 } }], setNow: false }, cookie)).json();
      await photo(p.climbs[0].id);
      expect((await put(`/api/setter/sets/${p.id}/media`, cookie, { type: 'image/jpeg' })).status).toBe(201);
      return p;
    };
    const [c] = await currentClimbs();
    const kept = await photo(c!.id);
    const p = await plan('w2');
    expect((await f.call('POST', `/api/setter/sets/${p.id}/delete`, { confirm: 'delete' }, cookie)).status).toBe(200);
    expect(liveRows().map((r) => r.id)).toEqual([kept.id]);
    expect(f.r2.size).toBe(1);
    await plan('w2');
    const date = new Date(NOW).toISOString().slice(0, 10);
    const { rev } = await (await f.call('GET', `/api/setter/gyms/sst/day/${date}`, undefined, cookie)).json();
    expect((await f.call('PUT', `/api/setter/gyms/sst/day/${date}`, { rev, walls: [] }, cookie)).status).toBe(200);
    expect(f.db.prepare("select count(*) as n from setter_sets where wall_id = 'w2'").get()).toEqual({ n: 0 });
    expect(liveRows().map((r) => r.id)).toEqual([kept.id]);
    expect(f.r2.size).toBe(1);
  });

  it('the sweep lists strays both ways for an admin and deletes nothing', async () => {
    const [c] = await currentClimbs();
    const item = await photo(c!.id);
    const gone = await photo(c!.id);
    f.r2.delete(`setter/sst/climb_photo/${gone.id}.jpg`);
    f.r2.set('setter/sst/set_photo/stray.jpg', { bytes: bytesOf(1), contentType: 'image/jpeg' });
    f.r2.set('beta/clip.mp4', { bytes: bytesOf(1), contentType: 'video/mp4' });
    const res = await f.call('GET', '/api/setter/gyms/sst/media/sweep', undefined, cookie);
    expect(await res.json()).toEqual({ objectsWithoutRow: ['setter/sst/set_photo/stray.jpg'], rowsWithoutObject: [gone.id], rowsWithoutParent: [] });
    expect(f.r2.size).toBe(3);
    expect(liveRows().map((r) => r.id).sort()).toEqual([item.id, gone.id].sort());
    const sam = await f.signIn('sam');
    f.addStaff(sam.email, 'setter');
    expect((await f.call('GET', '/api/setter/gyms/sst/media/sweep', undefined, sam.cookie)).status).toBe(403);
  });
});

describe('without the binding', () => {
  it('status says off, every route answers 503 media_off, and nothing is written', async () => {
    const [c] = await currentClimbs();
    const set = (await wall()).current.id;
    delete (f.env as { SETTER_MEDIA?: unknown }).SETTER_MEDIA;
    expect(await (await f.call('GET', '/api/setter/media/status')).json()).toEqual({ enabled: false });
    const answers = [
      await put(`/api/setter/climbs/${c!.id}/media?kind=photo`, cookie, { type: 'image/jpeg' }),
      await put(`/api/setter/sets/${set}/media`, cookie, { type: 'image/jpeg' }),
      await f.call('GET', `/api/setter/climbs/${c!.id}/media`, undefined, cookie),
      await f.call('GET', `/api/setter/sets/${set}/media`, undefined, cookie),
      await f.call('DELETE', '/api/setter/media/x', undefined, cookie),
      await f.call('GET', '/api/setter/gyms/sst/media/sweep', undefined, cookie),
    ];
    for (const r of answers) {
      expect(r.status).toBe(503);
      expect(await r.json()).toEqual({ error: 'media_off' });
    }
    expect(f.r2.size).toBe(0);
    // deleting a climb still works and touches no media
    expect((await f.call('DELETE', `/api/setter/climbs/${c!.id}`, undefined, cookie)).status).toBe(200);
  });
});

function colorIdOf() {
  return (f.db.prepare('select id from setter_colors').get() as { id: string }).id;
}
