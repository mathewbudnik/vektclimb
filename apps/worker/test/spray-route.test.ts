// S1: spray walls. GET/POST /api/gyms/:slug/spray-walls, GET/PATCH /api/spray/walls/:id, PUT .../photo, POST .../publish, .../retire,
// GET /api/spray/photos/:id.
import { beforeEach, describe, expect, it } from 'vitest';
import { SPRAY_PHOTO_MAX_BYTES, SprayWallListSchema, SprayWallPageSchema, SprayWallSchema } from '@vekt/shared';
import { app } from '../src/index';
import { SPRAY_UPLOADS_PER_HOUR } from '../src/spray/routes';
import { DAY, addMemorial } from './sets-fixture';
import { ORIGIN, owner, setterFixture, type SetterFixture } from './setter-fixture';
import { COMMENT_MARK, EXIF_MARK, indexOfBytes, jpeg, png, webp } from './spray-images';

let f: SetterFixture;
let ip = 0;
const SLUR = 'you are a f a g g o t';

type P = { cookie: string; id: string; email: string };
beforeEach(() => {
  f = setterFixture();
  addMemorial(f.db);
});

async function player(name: string): Promise<P> {
  const s = await f.signIn(name);
  expect((await f.call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, s.cookie)).status).toBe(200);
  return s;
}
const staff = async (name: string, gym = 'sst') => {
  const p = await player(name);
  f.addStaff(p.email, 'setter', gym);
  return p;
};
const ownerPlayer = async () => {
  const o = await owner(f);
  expect((await f.call('POST', '/api/me/profile', { displayName: 'Owner', birthYear: 1985 }, o.cookie)).status).toBe(200);
  return o;
};

const list = (p: P | null, slug = 'sst') => f.call('GET', `/api/gyms/${slug}/spray-walls`, undefined, p?.cookie);
const create = (p: P | null, body: unknown, slug = 'sst') => f.call('POST', `/api/gyms/${slug}/spray-walls`, body, p?.cookie);
const wallGet = (p: P | null, id: string) => f.call('GET', `/api/spray/walls/${id}`, undefined, p?.cookie);
const patch = (p: P | null, id: string, body: unknown) => f.call('PATCH', `/api/spray/walls/${id}`, body, p?.cookie);
const publish = (p: P | null, id: string, body: unknown) => f.call('POST', `/api/spray/walls/${id}/publish`, body, p?.cookie);
const retire = (p: P | null, id: string) => f.call('POST', `/api/spray/walls/${id}/retire`, undefined, p?.cookie);
const photoGet = (p: P | null, id: string, headers: Record<string, string> = {}) =>
  app.request(`${ORIGIN}/api/spray/photos/${id}`, { headers: { 'cf-connecting-ip': `10.9.3.${++ip % 250}`, ...(p ? { cookie: p.cookie } : {}), ...headers } }, f.env);

type Up = { res: Response; pulled: () => number; cancelled: () => boolean };
/** PUT a body as a stream that counts how often it is pulled; highWaterMark 0 so nothing is read before the route asks. */
function upload(p: P | null, wallId: string, body: Uint8Array | number | null, o: { type?: string | null; length?: number | null } = {}): Up {
  let pulled = 0;
  let cancelled = false;
  const CHUNK = 64 * 1024;
  const total = typeof body === 'number' ? body : (body?.length ?? 0);
  let sent = 0;
  const stream = new ReadableStream<Uint8Array>(
    {
      pull(ctl) {
        pulled += 1;
        if (sent >= total) return ctl.close();
        const n = Math.min(CHUNK, total - sent);
        ctl.enqueue(typeof body === 'number' || body === null ? new Uint8Array(n) : body.subarray(sent, sent + n));
        sent += n;
      },
      cancel() {
        cancelled = true;
      },
    },
    { highWaterMark: 0 },
  );
  const headers: Record<string, string> = { origin: ORIGIN, 'cf-connecting-ip': `10.9.4.${++ip % 250}` };
  if (o.type !== null) headers['content-type'] = o.type ?? 'image/jpeg';
  if (o.length != null) headers['content-length'] = String(o.length);
  if (p) headers.cookie = p.cookie;
  const resP = app.request(`${ORIGIN}/api/spray/walls/${wallId}/photo`, { method: 'PUT', headers, body: stream, duplex: 'half' } as RequestInit, f.env);
  return { res: resP as unknown as Response, pulled: () => pulled, cancelled: () => cancelled };
}
const put = async (p: P | null, wallId: string, body: Uint8Array | number | null, o: Parameters<typeof upload>[3] = {}) => {
  const u = upload(p, wallId, body, o);
  const res = await u.res;
  return { res, pulled: u.pulled(), cancelled: u.cancelled(), json: async () => res.clone().json() as Promise<Record<string, unknown>> };
};

const good = () => jpeg({ w: 640, h: 480 });
const count = (table: string, where = '') => (f.db.prepare(`select count(*) n from ${table} ${where}`).get() as { n: number }).n;
const kvKeys = () => [...f.bytes.keys(), ...f.kv.keys()].filter((k) => k.startsWith('spray/'));
const mkWall = async (p: P, name = '40° wall', angleDeg = 40, slug = 'sst') => {
  const r = await create(p, { name, angleDeg }, slug);
  expect(r.status).toBe(201);
  return (await r.json()).id as string;
};
const mkPhoto = async (p: P, wallId: string, bytes = good()) => {
  const r = await put(p, wallId, bytes);
  expect(r.res.status).toBe(201);
  return ((await r.json()) as { id: string }).id;
};
/** A published wall with one photo. */
const live = async (p: P, name = '40° wall', angleDeg = 40) => {
  const id = await mkWall(p, name, angleDeg);
  const photoId = await mkPhoto(p, id);
  expect((await publish(p, id, { photoId })).status).toBe(200);
  return { id, photoId };
};
const NO_STORE = 'private, no-store';

describe('a plain flow', () => {
  it('staff create, upload and publish; a climber lists, opens and fetches the photo', async () => {
    const s = await staff('Sam');
    const p = await player('Pat');
    const { id, photoId } = await live(s);

    const l = await list(p);
    expect(l.status).toBe(200);
    expect(l.headers.get('cache-control')).toBe(NO_STORE);
    expect(l.headers.get('vary')).toContain('Cookie');
    const lj = SprayWallListSchema.parse(await l.json());
    expect(lj.canEdit).toBe(false);
    expect(lj.canAdd).toBe(false);
    expect(lj.walls).toEqual([{ id, name: '40° wall', angleDeg: 40, symmetric: false, status: 'published', photo: { id: photoId, width: 640, height: 480, version: 1 }, problemCount: 0 }]);

    const w = await wallGet(p, id);
    expect(w.status).toBe(200);
    const wj = SprayWallPageSchema.parse(await w.json());
    expect(wj.gym).toEqual({ slug: 'sst', name: 'SST' });
    expect(wj.canEdit).toBe(false);
    expect(wj.draftPhoto).toBeNull();
    expect(wj.angleLocked).toBe(true);

    const ph = await photoGet(p, photoId);
    expect(ph.status).toBe(200);
    expect(ph.headers.get('content-type')).toBe('image/jpeg');
    expect(new Uint8Array(await ph.arrayBuffer())).toEqual(good());
  });

  it('answers signed out with 401 and an unfinished profile with 403', async () => {
    const s = await staff('Sam');
    const id = await mkWall(s);
    expect((await list(null)).status).toBe(401);
    expect((await wallGet(null, id)).status).toBe(401);
    expect((await photoGet(null, 'x')).status).toBe(401);
    expect((await put(null, id, good())).res.status).toBe(401);
    const raw = await f.signIn('Raw');
    const r = await list(raw);
    expect(r.status).toBe(403);
    expect((await r.json()).error).toBe('profile_incomplete');
  });

  it('answers an unknown or bad slug and a bad wall id', async () => {
    const p = await player('Pat');
    const nope = await list(p, 'nowhere');
    expect(nope.status).toBe(404);
    expect((await nope.json()).error).toBe('gym_not_found');
    const bad = await list(p, 'Bad Slug!');
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toBe('bad_slug');
    for (const id of ['a'.repeat(65), 'a%2Fb', 'a.b']) expect((await wallGet(p, id)).status).toBe(404);
  });
});

describe('oversized and hostile uploads', () => {
  let s: P;
  let w: string;
  beforeEach(async () => {
    s = await staff('Sam');
    w = await mkWall(s);
  });
  const nothingStored = () => {
    expect(count('spray_wall_photos')).toBe(0);
    expect(kvKeys()).toEqual([]);
  };

  it('stops a 30 MB stream without a Content-Length at the cap', async () => {
    const r = await put(s, w, 30_000_000);
    expect(r.res.status).toBe(413);
    expect(((await r.json()) as { error: string }).error).toBe('too_large');
    expect(r.pulled * 64 * 1024).toBeLessThanOrEqual(SPRAY_PHOTO_MAX_BYTES + 64 * 1024 * 2);
    expect(r.cancelled).toBe(true);
    nothingStored();
  });

  it('refuses a declared 30 MB before reading anything', async () => {
    const r = await put(s, w, 30_000_000, { length: 30_000_000 });
    expect(r.res.status).toBe(413);
    expect(r.pulled).toBe(0);
    nothingStored();
  });

  it('answers a zero-byte body with 400 empty', async () => {
    const r = await put(s, w, new Uint8Array());
    expect(r.res.status).toBe(400);
    expect(((await r.json()) as { error: string }).error).toBe('empty');
    nothingStored();
  });

  it.each(['text/html', 'image/svg+xml', 'image/gif', 'application/octet-stream'])('refuses %s before reading', async (type) => {
    const r = await put(s, w, good(), { type });
    expect(r.res.status).toBe(415);
    expect(((await r.json()) as { error: string }).error).toBe('unsupported_type');
    expect(r.pulled).toBe(0);
  });

  it('refuses a missing Content-Type', async () => {
    const r = await put(s, w, good(), { type: null });
    expect(r.res.status).toBe(415);
    expect(r.pulled).toBe(0);
  });

  it('refuses a PNG sent as image/jpeg', async () => {
    const r = await put(s, w, png({ w: 640, h: 480 }), { type: 'image/jpeg' });
    expect(r.res.status).toBe(415);
    expect(((await r.json()) as { error: string }).error).toBe('type_mismatch');
    nothingStored();
  });

  it.each([
    ['a JPEG with HTML after the end marker', () => jpeg({ w: 640, h: 480, trailing: '<html>hi</html>' }), 'image/jpeg'],
    ['the same, re-terminated', () => jpeg({ w: 640, h: 480, trailing: new Uint8Array([0x3c, 0x62, 0xff, 0xd9]) }), 'image/jpeg'],
    ['a PNG with bytes after IEND', () => png({ w: 640, h: 480, trailing: 'PK' }), 'image/png'],
    ['a WebP with a wrong RIFF size', () => webp({ w: 640, h: 480, kind: 'VP8', badSize: true }), 'image/webp'],
    ['random bytes', () => Uint8Array.from({ length: 900 }, (_, i) => (i * 31 + 7) & 0xff), 'image/jpeg'],
  ])('refuses %s with 422 not_image', async (_n, make, type) => {
    const r = await put(s, w, make(), { type });
    expect(r.res.status).toBe(422);
    expect(((await r.json()) as { error: string }).error).toBe('not_image');
    nothingStored();
  });

  it('refuses a WebP carrying EXIF with 422 metadata', async () => {
    const r = await put(s, w, webp({ w: 640, h: 480, kind: 'VP8X', exif: true }), { type: 'image/webp' });
    expect(r.res.status).toBe(422);
    expect(((await r.json()) as { error: string }).error).toBe('metadata');
    nothingStored();
  });

  it('strips JPEG EXIF and comments and PNG text and EXIF before storing', async () => {
    const j = await put(s, w, jpeg({ w: 640, h: 480, exif: true, comment: true }));
    expect(j.res.status).toBe(201);
    const jid = ((await j.json()) as { id: string }).id;
    const key = kvKeys()[0]!;
    const stored = f.bytes.get(key)!;
    expect(key).toBe(`spray/sst/${w}/${jid}.jpg`);
    expect(indexOfBytes(stored, EXIF_MARK.slice(0, 6))).toBe(-1);
    expect(indexOfBytes(stored, COMMENT_MARK)).toBe(-1);
    expect([stored[0], stored[1], stored[stored.length - 2], stored[stored.length - 1]]).toEqual([0xff, 0xd8, 0xff, 0xd9]);

    const p = await put(s, w, png({ w: 640, h: 480, text: true, exif: true }), { type: 'image/png' });
    expect(p.res.status).toBe(201);
    const pid = ((await p.json()) as { id: string }).id;
    const pngStored = f.bytes.get(`spray/sst/${w}/${pid}.png`)!;
    expect(indexOfBytes(pngStored, 'tEXt')).toBe(-1);
    expect(indexOfBytes(pngStored, 'eXIf')).toBe(-1);
  });

  it('refuses sides under 320 and over 4096', async () => {
    for (const [a, b] of [[200, 200], [5000, 300], [319, 640], [640, 4097]] as const) {
      const r = await put(s, w, jpeg({ w: a, h: b }));
      expect(r.res.status).toBe(422);
      expect(((await r.json()) as { error: string }).error).toBe('bad_size');
    }
    nothingStored();
  });

  it('stores a JPEG with HTML in a kept segment and serves it with safe headers', async () => {
    const id = await mkPhoto(s, w, jpeg({ w: 640, h: 480, app0Text: '<html><script>alert(1)</script>' }));
    const res = await photoGet(s, id);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
    expect(res.headers.get('content-disposition')).toBe('inline');
  });

  it('answers a retired wall with 404', async () => {
    expect((await retire(s, w)).status).toBe(204);
    expect((await put(s, w, good())).res.status).toBe(404);
  });

  it('keeps the newest draft and discards the older one with its bytes', async () => {
    const a = await mkPhoto(s, w);
    const keyA = kvKeys()[0]!;
    const b = await mkPhoto(s, w, jpeg({ w: 800, h: 600 }));
    const rows = f.db.prepare('select id, discarded_at d from spray_wall_photos order by created_at, id').all() as { id: string; d: number | null }[];
    expect(rows.find((r) => r.id === a)!.d).not.toBeNull();
    expect(rows.find((r) => r.id === b)!.d).toBeNull();
    expect(kvKeys()).toHaveLength(1);
    expect(kvKeys()).not.toContain(keyA);
    const page = SprayWallPageSchema.parse(await (await wallGet(s, w)).json());
    expect(page.draftPhoto).toEqual({ id: b, width: 800, height: 600, version: null });
  });

  it('leaves no KV value behind when the insert batch fails', async () => {
    const real = f.env.DB.batch.bind(f.env.DB);
    f.env.DB.batch = (() => Promise.reject(new Error('boom'))) as typeof f.env.DB.batch;
    const res = await put(s, w, good()).catch(() => null);
    f.env.DB.batch = real;
    expect(res === null || res.res.status >= 500).toBe(true);
    nothingStored();
  });
});

describe('who may write', () => {
  let s: P;
  let w: string;
  beforeEach(async () => {
    s = await staff('Sam');
    w = await mkWall(s);
  });

  it('keeps a non-staff player and another gym staff out, without reading the body', async () => {
    const p = await player('Pat');
    const m = await staff('Mia', 'memorial');
    for (const who of [p, m]) {
      const up = await put(who, w, good());
      expect(up.res.status).toBe(403);
      expect(((await up.json()) as { error: string }).error).toBe('not_staff');
      expect(up.pulled).toBe(0);
      const answers = [];
      for (const body of [{ name: 'Fine', angleDeg: 20 }, {}, { name: SLUR, angleDeg: 20 }]) {
        const r = await create(who, body);
        answers.push([r.status, await r.text()]);
      }
      expect(new Set(answers.map((a) => JSON.stringify(a))).size).toBe(1);
      expect(answers[0]![0]).toBe(403);
      for (const body of [{ name: 'New' }, {}, { name: SLUR }]) expect((await patch(who, w, body)).status).toBe(403);
      for (const body of [{}, { photoId: crypto.randomUUID() }]) expect((await publish(who, w, body)).status).toBe(403);
      expect((await retire(who, w)).status).toBe(403);
    }
    expect(count('spray_walls')).toBe(1);
  });

  it('refuses a removed staff row and a suspended staff member', async () => {
    const r = await staff('Rem');
    f.db.prepare('update setter_staff set removed_at = 1 where email = ?').run(r.email.toLowerCase());
    expect((await create(r, { name: 'Z', angleDeg: 10 })).status).toBe(403);
    const up = await put(r, w, good());
    expect(up.res.status).toBe(403);
    expect(up.pulled).toBe(0);

    const sus = await staff('Sus');
    f.db.prepare('update players set suspended_until = ? where id = ?').run(Date.now() + DAY, sus.id);
    const c = await create(sus, { name: 'Z', angleDeg: 10 });
    expect(c.status).toBe(403);
    expect((await c.json()).error).toBe('suspended');
    const up2 = await put(sus, w, good());
    expect(up2.res.status).toBe(403);
    expect(up2.pulled).toBe(0);
    expect(((await up2.json()) as { error: string }).error).toBe('suspended');
    // taking a wall down is always allowed
    expect((await retire(sus, w)).status).toBe(204);
  });

  it('lets an owner with no staff row create and upload, and records no staff id; setter_staff is unchanged', async () => {
    const o = await ownerPlayer();
    const before = f.db.prepare('select * from setter_staff order by id').all();
    const c = await create(o, { name: 'Owner wall', angleDeg: 30 });
    expect(c.status).toBe(201);
    const id = (await c.json()).id as string;
    const photo = await put(o, id, good());
    expect(photo.res.status).toBe(201);
    expect(f.db.prepare('select created_by_staff c from spray_walls where id = ?').get(id)).toEqual({ c: null });
    expect(f.db.prepare('select created_by_staff c from spray_wall_photos').get()).toEqual({ c: null });
    expect(f.db.prepare('select * from setter_staff order by id').all()).toEqual(before);
  });

  it('records the staff row id for staff', async () => {
    const row = f.db.prepare('select id from setter_staff where email = ?').get((await f.signIn('Sam')).email.toLowerCase()) as { id: string };
    expect(f.db.prepare('select created_by_staff c from spray_walls where id = ?').get(w)).toEqual({ c: row.id });
  });

  it('refuses the 11th upload in an hour with 429 and reads nothing, discarded drafts included', async () => {
    const now = Date.now();
    for (let i = 0; i < SPRAY_UPLOADS_PER_HOUR; i++) {
      f.db
        .prepare(`insert into spray_wall_photos (id, wall_id, gym_id, blob_key, content_type, bytes, width, height, created_at, discarded_at)
                  values (?, ?, 'sst', ?, 'image/jpeg', 10, 640, 480, ?, ?)`)
        .run(`old${i}`, w, `spray/sst/${w}/old${i}.jpg`, now - 60_000, now - 30_000);
    }
    const r = await put(s, w, good());
    expect(r.res.status).toBe(429);
    expect(((await r.json()) as { error: string }).error).toBe('rate_limited');
    expect(r.pulled).toBe(0);
    expect(kvKeys()).toEqual([]);
  });

  it('counts the limit per gym, not per wall, and lets an hour pass', async () => {
    const old = Date.now() - 2 * 3_600_000;
    for (let i = 0; i < SPRAY_UPLOADS_PER_HOUR; i++) {
      f.db.prepare(`insert into spray_wall_photos (id, wall_id, gym_id, blob_key, content_type, bytes, width, height, created_at) values (?, ?, 'sst', 'k', 'image/jpeg', 1, 640, 480, ?)`).run(`o${i}`, w, old);
    }
    expect((await put(s, w, good())).res.status).toBe(201);
  });
});

describe('publishing', () => {
  let s: P;
  let p: P;
  let w: string;
  beforeEach(async () => {
    s = await staff('Sam');
    p = await player('Pat');
    w = await mkWall(s);
  });

  it('asks for a photo id, and refuses one that is not a live draft of this wall', async () => {
    expect((await publish(s, w, {})).status).toBe(400);
    expect(((await (await publish(s, w, {})).json()) as { error: string }).error).toBe('invalid');
    const none = await publish(s, w, { photoId: crypto.randomUUID() });
    expect(none.status).toBe(409);
    expect((await none.json()).error).toBe('no_photo');
    expect(f.db.prepare('select status from spray_walls where id = ?').get(w)).toEqual({ status: 'draft' });
    expect((await list(p)).status).toBe(200);
    expect((await (await list(p)).json()).walls).toEqual([]);

    // another wall's photo, same gym
    const other = await mkWall(s, '30° wall', 30);
    const otherPhoto = await mkPhoto(s, other);
    expect((await publish(s, w, { photoId: otherPhoto })).status).toBe(409);
    expect(f.db.prepare('select status, current_photo_id c from spray_walls where id in (?, ?) order by id').all(w, other)).toEqual(
      expect.arrayContaining([{ status: 'draft', c: null }]),
    );
    expect(count('spray_walls', "where status = 'published'")).toBe(0);
  });

  it('refuses an already-published and a discarded photo id', async () => {
    const first = await mkPhoto(s, w);
    const second = await mkPhoto(s, w); // discards first
    expect((await publish(s, w, { photoId: first })).status).toBe(409);
    expect((await publish(s, w, { photoId: second })).status).toBe(200);
    expect((await publish(s, w, { photoId: second })).status).toBe(409);
  });

  it('gives version 1, then 2, keeps photo 1 readable, and only the live draft publishes in parallel', async () => {
    const a = await mkPhoto(s, w);
    const pub = await publish(s, w, { photoId: a });
    expect(pub.status).toBe(200);
    const wall = SprayWallSchema.parse(await pub.json());
    expect(wall.status).toBe('published');
    expect(wall.photo).toEqual({ id: a, width: 640, height: 480, version: 1 });
    const keyA = kvKeys()[0]!;

    const b = await mkPhoto(s, w, jpeg({ w: 800, h: 600 }));
    const c = await mkPhoto(s, w, jpeg({ w: 900, h: 700 })); // discards b
    const [rb, rc] = await Promise.all([publish(s, w, { photoId: b }), publish(s, w, { photoId: c })]);
    expect([rb.status, rc.status]).toEqual([409, 200]);
    expect(SprayWallSchema.parse(await rc.json()).photo).toEqual({ id: c, width: 900, height: 700, version: 2 });
    expect(f.db.prepare('select current_photo_id c from spray_walls where id = ?').get(w)).toEqual({ c });
    expect(f.bytes.has(keyA)).toBe(true);
    expect((await photoGet(p, a)).status).toBe(200);
    expect((await photoGet(p, c)).status).toBe(200);
  });

  it('works for a staff view of a retired wall as 404, and leaves a published wall published', async () => {
    const a = await mkPhoto(s, w);
    expect((await publish(s, w, { photoId: a })).status).toBe(200);
    const b = await mkPhoto(s, w);
    await publish(s, w, { photoId: b });
    expect(f.db.prepare('select status from spray_walls where id = ?').get(w)).toEqual({ status: 'published' });
    expect((await retire(s, w)).status).toBe(204);
    expect((await publish(s, w, { photoId: crypto.randomUUID() })).status).toBe(404);
  });
});

describe('races', () => {
  let s: P;
  let w: string;
  beforeEach(async () => {
    s = await staff('Sam');
    w = await mkWall(s);
  });
  /** Runs `before` just before the next batch (or prepare of a matching statement) reaches the database. */
  const beforeBatch = (before: () => void) => {
    const real = f.env.DB.batch.bind(f.env.DB);
    f.env.DB.batch = (async (stmts: Parameters<typeof real>[0]) => {
      f.env.DB.batch = real;
      before();
      return real(stmts);
    }) as typeof f.env.DB.batch;
  };
  const retireInDb = () => f.db.prepare("update spray_walls set status = 'retired', retired_at = 1 where id = ?").run(w);

  it('does not publish a photo on a wall retired meanwhile: 404, the photo stays a draft', async () => {
    const photoId = await mkPhoto(s, w);
    beforeBatch(retireInDb);
    const r = await publish(s, w, { photoId });
    expect(r.status).toBe(404);
    expect(f.db.prepare('select published_at p, version v from spray_wall_photos where id = ?').get(photoId)).toEqual({ p: null, v: null });
    expect(f.db.prepare('select status, current_photo_id c from spray_walls where id = ?').get(w)).toEqual({ status: 'retired', c: null });
  });

  it('answers an upload to a wall retired meanwhile with 404, and leaves no row or KV value', async () => {
    beforeBatch(retireInDb);
    const r = await put(s, w, good());
    expect(r.res.status).toBe(404);
    expect(count('spray_wall_photos')).toBe(0);
    expect(kvKeys()).toEqual([]);
  });

  it('answers an upload that loses the hourly count in the insert with 429 and no KV value', async () => {
    beforeBatch(() => {
      for (let i = 0; i < SPRAY_UPLOADS_PER_HOUR; i++) {
        f.db.prepare(`insert into spray_wall_photos (id, wall_id, gym_id, blob_key, content_type, bytes, width, height, created_at, discarded_at) values (?, ?, 'sst', 'k', 'image/jpeg', 1, 640, 480, ?, 1)`).run(`r${i}`, w, Date.now());
      }
    });
    const r = await put(s, w, good());
    expect(r.res.status).toBe(429);
    expect(kvKeys()).toEqual([]);
  });

  it('keeps one live draft when a slow upload finishes after a later one: the last insert wins', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((res) => (release = res));
    const img = good();
    // A sends its first bytes, then waits; B starts and finishes; then A finishes.
    let sent = false;
    const slow = new ReadableStream<Uint8Array>(
      {
        async pull(ctl) {
          if (!sent) {
            sent = true;
            ctl.enqueue(img.subarray(0, 40));
            await gate;
            return;
          }
          ctl.enqueue(img.subarray(40));
          ctl.close();
        },
      },
      { highWaterMark: 0 },
    );
    const a = app.request(`${ORIGIN}/api/spray/walls/${w}/photo`, { method: 'PUT', headers: { origin: ORIGIN, 'content-type': 'image/jpeg', cookie: s.cookie, 'cf-connecting-ip': '10.9.5.1' }, body: slow, duplex: 'half' } as RequestInit, f.env);
    await new Promise((r) => setTimeout(r, 20));
    const b = await put(s, w, jpeg({ w: 800, h: 600 }));
    expect(b.res.status).toBe(201);
    release();
    const ra = await a;
    expect(ra.status).toBe(201);
    const live = f.db.prepare('select id from spray_wall_photos where published_at is null and discarded_at is null').all();
    expect(live).toHaveLength(1);
    expect(live[0]).toEqual({ id: ((await ra.json()) as { id: string }).id });
    expect(kvKeys()).toHaveLength(1);
  });

  it('answers a PATCH of the angle on a wall retired or published meanwhile with 404 or 409', async () => {
    const real = f.env.DB.prepare.bind(f.env.DB);
    const hook = (sql: string) => {
      if (sql.startsWith('UPDATE spray_walls SET name = coalesce')) retireInDb();
      return real(sql);
    };
    f.env.DB.prepare = hook as typeof f.env.DB.prepare;
    const gone = await patch(s, w, { angleDeg: 35 });
    f.env.DB.prepare = real as typeof f.env.DB.prepare;
    expect(gone.status).toBe(404);

    const w2 = await mkWall(s, 'Second', 30);
    f.env.DB.prepare = ((sql: string) => {
      if (sql.startsWith('UPDATE spray_walls SET name = coalesce')) f.db.prepare('update spray_walls set published_at = 5 where id = ?').run(w2);
      return real(sql);
    }) as typeof f.env.DB.prepare;
    const locked = await patch(s, w2, { angleDeg: 35 });
    f.env.DB.prepare = real as typeof f.env.DB.prepare;
    expect(locked.status).toBe(409);
    expect((await locked.json()).error).toBe('angle_fixed');
  });
});

describe('two walls per gym, names and angles', () => {
  let s: P;
  beforeEach(async () => {
    s = await staff('Sam');
  });

  it('stops at two, and a retired wall frees a place', async () => {
    const a = await mkWall(s, '40° wall', 40);
    await mkWall(s, '30° wall', 30);
    const third = await create(s, { name: 'Third', angleDeg: 20 });
    expect(third.status).toBe(409);
    expect((await third.json()).error).toBe('wall_limit');
    expect((await retire(s, a)).status).toBe(204);
    expect((await create(s, { name: 'Third', angleDeg: 20 })).status).toBe(201);
  });

  it('keeps names unique among live walls, ignoring case and outer spaces', async () => {
    const a = await mkWall(s, '40° wall', 40);
    const dup = await create(s, { name: ' 40° WALL ', angleDeg: 30 });
    expect(dup.status).toBe(409);
    expect((await dup.json()).error).toBe('name_taken');
    expect((await retire(s, a)).status).toBe(204);
    expect((await create(s, { name: ' 40° WALL ', angleDeg: 30 })).status).toBe(201);
  });

  it('allows the same angle twice, and the same name at another gym', async () => {
    await mkWall(s, 'A', 40);
    expect((await create(s, { name: 'B', angleDeg: 40 })).status).toBe(201);
    const m = await staff('Mia', 'memorial');
    expect((await create(m, { name: 'A', angleDeg: 40 }, 'memorial')).status).toBe(201);
  });

  it.each([
    ['angle -1', { name: 'A', angleDeg: -1 }],
    ['angle 71', { name: 'A', angleDeg: 71 }],
    ['angle 40.5', { name: 'A', angleDeg: 40.5 }],
    ['angle "40"', { name: 'A', angleDeg: '40' }],
    ['41 characters', { name: 'x'.repeat(41), angleDeg: 40 }],
    ['an empty name', { name: '', angleDeg: 40 }],
    ['a zero-width space', { name: 'a​b', angleDeg: 40 }],
    ['no body fields', {}],
  ])('refuses %s with 400 invalid', async (_n, body) => {
    const r = await create(s, body);
    expect(r.status).toBe(400);
    expect((await r.json()).error).toBe('invalid');
  });

  it('filters a bad word without echoing it', async () => {
    const r = await create(s, { name: SLUR, angleDeg: 40 });
    expect(r.status).toBe(400);
    const text = await r.text();
    expect(JSON.parse(text).error).toBe('name_not_allowed');
    expect(text).not.toContain('f a g');
  });

  it('lets the angle change only before the first publish; name and symmetric always', async () => {
    const id = await mkWall(s, 'A', 40);
    const ok = await patch(s, id, { angleDeg: 35 });
    expect(ok.status).toBe(200);
    expect(SprayWallSchema.parse(await ok.json()).angleDeg).toBe(35);
    const photoId = await mkPhoto(s, id);
    await publish(s, id, { photoId });
    const locked = await patch(s, id, { angleDeg: 36 });
    expect(locked.status).toBe(409);
    expect((await locked.json()).error).toBe('angle_fixed');
    const renamed = await patch(s, id, { name: 'Renamed', symmetric: true });
    expect(renamed.status).toBe(200);
    expect(SprayWallSchema.parse(await renamed.json())).toMatchObject({ name: 'Renamed', symmetric: true, angleDeg: 35 });
    expect((await patch(s, id, {})).status).toBe(400);
  });

  it('answers a rename onto a taken name with 409 and a filtered rename with 400', async () => {
    await mkWall(s, 'A', 40);
    const b = await mkWall(s, 'B', 30);
    expect((await patch(s, b, { name: 'a' })).status).toBe(409);
    const bad = await patch(s, b, { name: SLUR });
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toBe('name_not_allowed');
  });

  it('leaves exactly two walls after ten parallel creates', async () => {
    const rs = await Promise.all(Array.from({ length: 10 }, (_, i) => create(s, { name: `Wall ${i}`, angleDeg: 10 + i })));
    expect(rs.filter((r) => r.status === 201)).toHaveLength(2);
    expect(count('spray_walls')).toBe(2);
  });
});

describe('drafts, retired walls and caching', () => {
  let s: P;
  let p: P;
  beforeEach(async () => {
    s = await staff('Sam');
    p = await player('Pat');
  });

  it('lists published walls to a climber, drafts too to staff, never retired ones, ordered by angle', async () => {
    const pub = await live(s, '30° wall', 30);
    const draft = await mkWall(s, '40° wall', 40);
    const pl = SprayWallListSchema.parse(await (await list(p)).json());
    expect(pl.walls.map((w) => w.id)).toEqual([pub.id]);
    expect(pl.canEdit).toBe(false);
    const sl = SprayWallListSchema.parse(await (await list(s)).json());
    expect(sl.walls.map((w) => w.id)).toEqual([draft, pub.id]);
    expect([sl.canEdit, sl.canAdd]).toEqual([true, false]);
    expect((await retire(s, pub.id)).status).toBe(204);
    const after = SprayWallListSchema.parse(await (await list(s)).json());
    expect(after.walls.map((w) => w.id)).toEqual([draft]);
    expect(after.canAdd).toBe(true);
  });

  it('answers a draft or retired wall to a climber exactly as an unknown id', async () => {
    const draft = await mkWall(s, 'D', 20);
    const gone = (await live(s, 'G', 40)).id;
    await retire(s, gone);
    const unknown = await wallGet(p, crypto.randomUUID());
    const ref = await unknown.text();
    expect(unknown.status).toBe(404);
    expect(unknown.headers.get('cache-control')).toBe(NO_STORE);
    for (const id of [draft, gone]) {
      const r = await wallGet(p, id);
      expect(r.status).toBe(404);
      expect(await r.text()).toBe(ref);
    }
    expect((await wallGet(s, draft)).status).toBe(200);
    expect((await wallGet(s, gone)).status).toBe(404);
  });

  it('shows staff the draft photo and a climber never', async () => {
    const id = await mkWall(s);
    const photoId = await mkPhoto(s, id);
    expect(SprayWallPageSchema.parse(await (await wallGet(s, id)).json()).draftPhoto).toMatchObject({ id: photoId, version: null });
    await publish(s, id, { photoId });
    const next = await mkPhoto(s, id, jpeg({ w: 700, h: 500 }));
    const staffView = SprayWallPageSchema.parse(await (await wallGet(s, id)).json());
    expect(staffView.draftPhoto?.id).toBe(next);
    expect(staffView.wall.photo?.id).toBe(photoId);
    expect(staffView.canEdit).toBe(true);
    expect(SprayWallPageSchema.parse(await (await wallGet(p, id)).json()).draftPhoto).toBeNull();
  });

  it('serves a published photo immutable with an ETag, and 304 to a match', async () => {
    const { photoId } = await live(s);
    const r = await photoGet(p, photoId);
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('private, max-age=31536000, immutable');
    expect(r.headers.get('etag')).toBe(`"${photoId}"`);
    expect(r.headers.get('content-length')).toBe(String(good().length));
    const again = await photoGet(p, photoId, { 'if-none-match': `"${photoId}"` });
    expect(again.status).toBe(304);
    expect(await again.text()).toBe('');
    expect(again.headers.get('cache-control')).toBe('private, max-age=31536000, immutable');
  });

  it('hides a draft photo from a climber, byte-equal to an unknown id, and gives staff no-store without an ETag', async () => {
    const id = await mkWall(s);
    const draftPhoto = await mkPhoto(s, id);
    const unknown = await photoGet(p, crypto.randomUUID());
    const ref = await unknown.text();
    expect(unknown.status).toBe(404);
    expect(unknown.headers.get('cache-control')).toBe(NO_STORE);
    const hidden = await photoGet(p, draftPhoto);
    expect(hidden.status).toBe(404);
    expect(hidden.headers.get('cache-control')).toBe(NO_STORE);
    expect(await hidden.text()).toBe(ref);
    const mine = await photoGet(s, draftPhoto);
    expect(mine.status).toBe(200);
    expect(mine.headers.get('cache-control')).toBe(NO_STORE);
    expect(mine.headers.get('etag')).toBeNull();
    // a draft photo on an already published wall stays staff-only
    const live2 = await live(s, 'Live', 30);
    const nextDraft = await mkPhoto(s, live2.id);
    expect((await photoGet(p, nextDraft)).status).toBe(404);
    expect((await photoGet(s, nextDraft)).status).toBe(200);
  });

  it('stops serving a photo once its wall is retired, and answers a missing KV value with 404 no-store', async () => {
    const a = await live(s, 'A', 40);
    const b = await live(s, 'B', 30);
    f.bytes.delete(kvKeys().find((k) => k.includes(b.photoId))!);
    const missing = await photoGet(p, b.photoId);
    expect(missing.status).toBe(404);
    expect(missing.headers.get('cache-control')).toBe(NO_STORE);
    expect((await photoGet(p, a.photoId)).status).toBe(200);
    await retire(s, a.id);
    expect((await photoGet(p, a.photoId)).status).toBe(404);
  });

  it('answers a bad photo id shape with 404', async () => {
    for (const id of ['a'.repeat(65), 'a.b']) expect((await photoGet(p, id)).status).toBe(404);
  });

  it('puts no-store on every JSON answer and no ids or emails in any body', async () => {
    const { id, photoId } = await live(s);
    const staffRow = f.db.prepare('select id from setter_staff').get() as { id: string };
    const bodies: string[] = [];
    for (const r of [await list(p), await list(s), await wallGet(p, id), await wallGet(s, id), await create(s, { name: 'X', angleDeg: 5 }), await patch(s, id, { name: 'Y' }), await publish(s, id, { photoId: crypto.randomUUID() })]) {
      expect(r.headers.get('cache-control')).toBe(NO_STORE);
      bodies.push(await r.text());
    }
    const up = await put(s, id, good());
    expect(up.res.headers.get('cache-control')).toBe(NO_STORE);
    bodies.push(await up.res.text());
    const text = bodies.join('\n');
    for (const secret of [p.id, s.id, s.email, p.email, staffRow.id]) expect(text).not.toContain(secret);
  });
});

describe('game-free', () => {
  it('answers the same with the game off and on, and names nothing from the game', async () => {
    const s = await staff('Sam');
    const p = await player('Pat');
    const { id } = await live(s);
    const walls = count('walls');
    const sets = count('sets');
    const climbs = count('climbs');
    const read = async () => [await (await list(p)).text(), await (await wallGet(p, id)).text()];
    f.env.GAME_OFF_GYMS = '*';
    const off = await read();
    f.env.GAME_OFF_GYMS = '';
    const on = await read();
    expect(off).toEqual(on);
    const keys = (v: unknown): string[] => (v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => [k, ...keys(x)]) : []);
    for (const body of on) for (const k of keys(JSON.parse(body))) expect(k).not.toMatch(/^(xp|level|division|tier|ink|territory|crown|scout|bounty)/i);
    expect([count('walls'), count('sets'), count('climbs')]).toEqual([walls, sets, climbs]);
  });
});

describe('statements per request', () => {
  it('stays near the plan (list 6, wall 6, upload 8, each plus 2; a batch is one round trip)', async () => {
    const s = await staff('Sam');
    const { id } = await live(s);
    const real = f.env.DB.prepare.bind(f.env.DB);
    let n = 0;
    f.env.DB.prepare = ((sql: string) => (n++, real(sql))) as typeof f.env.DB.prepare;
    const measure = async (fn: () => Promise<unknown>) => {
      n = 0;
      await fn();
      return n;
    };
    const counts = {
      list: await measure(() => list(s)),
      wall: await measure(() => wallGet(s, id)),
      upload: await measure(() => put(s, id, good())),
    };
    f.env.DB.prepare = real as typeof f.env.DB.prepare;
    console.info('spray statement counts', JSON.stringify(counts));
    expect(counts.list).toBeLessThanOrEqual(8);
    expect(counts.wall).toBeLessThanOrEqual(9); // S6: one more statement, the past-versions and reset counts
    // 11 prepared statements = 10 round trips: the insert-and-discard batch is one.
    expect(counts.upload).toBeLessThanOrEqual(11);
  });
});

describe('problem counts on the gym list (S4)', () => {
  const uuid = () => crypto.randomUUID();
  const seed = (o: { setter: string; photo: string; wall: string; status?: string; hidden?: boolean; deleted?: boolean }) =>
    f.db
      .prepare(
        `insert into spray_problems (id, wall_id, gym_id, photo_id, setter_id, name, grade, foot_rule, tags, status, version, created_at, updated_at, published_at, deleted_at, hidden_at)
         values (?, ?, 'sst', ?, ?, 'Seeded', 3, 'marked', '[]', ?, 0, 1, 1, 1, ?, ?)`,
      )
      .run(uuid(), o.wall, o.photo, o.setter, o.status ?? 'published', o.deleted ? 1 : null, o.hidden ? 1 : null);
  const counts = async (p: P | null) => {
    const r = await list(p);
    expect(r.status).toBe(200);
    return SprayWallListSchema.parse(await r.json()).walls.map((w) => ({ id: w.id, n: w.problemCount }));
  };

  it('counts the current photo\'s published, visible problems per viewer', async () => {
    const s = await staff('Sam');
    const pat = await player('Pat');
    const q = await player('Quin');
    const { id, photoId } = await live(s, 'Spray A');
    const { id: other } = await live(s, 'Spray B', 20);
    expect(await counts(q)).toEqual([{ id, n: 0 }, { id: other, n: 0 }]);
    // An older published photo's problems and the current one's.
    const old = photoId;
    const next = await mkPhoto(s, id);
    expect((await publish(s, id, { photoId: next })).status).toBe(200);
    seed({ setter: pat.id, photo: old, wall: id });
    for (let i = 0; i < 3; i++) seed({ setter: pat.id, photo: next, wall: id });
    seed({ setter: q.id, photo: next, wall: id });
    seed({ setter: pat.id, photo: next, wall: id, status: 'draft' });
    seed({ setter: pat.id, photo: next, wall: id, deleted: true });
    seed({ setter: pat.id, photo: next, wall: id, hidden: true });
    expect(await counts(q)).toEqual([{ id, n: 4 }, { id: other, n: 0 }]);
    // The same number the climber's list reports as its total.
    const total = ((await (await f.call('GET', `/api/spray/photos/${next}/problems`, undefined, q.cookie)).json()) as { total: number }).total;
    expect(total).toBe(4);
    // Hidden is left out of the count (it is what a climber sees), though staff and the setter see it in the list.
    // Staff do not count the hidden one either; the setter's own draft is not published.
    expect(await counts(s)).toEqual([{ id, n: 4 }, { id: other, n: 0 }]);
    expect(await counts(pat)).toEqual([{ id, n: 4 }, { id: other, n: 0 }]);
    // Q blocks Pat: Pat's three go.
    expect((await f.call('POST', '/api/blocks', { userId: pat.id }, q.cookie)).status).toBeLessThan(300);
    expect(await counts(q)).toEqual([{ id, n: 1 }, { id: other, n: 0 }]);
    expect(await counts(pat)).toEqual([{ id, n: 3 }, { id: other, n: 0 }]);
  });

  it('counts 0 on a draft wall, and keeps the list at the same statement count', async () => {
    const s = await staff('Sam');
    const draft = await mkWall(s, 'Not yet', 30);
    expect(await counts(s)).toEqual([{ id: draft, n: 0 }]);
    const real = f.env.DB.prepare.bind(f.env.DB);
    let n = 0;
    f.env.DB.prepare = ((sql: string) => (n++, real(sql))) as typeof f.env.DB.prepare;
    await list(s);
    f.env.DB.prepare = real as typeof f.env.DB.prepare;
    expect(n).toBeLessThanOrEqual(8);
    console.info('walls list statements with counts', n);
  });
});

describe('the wall page (S6 fields)', () => {
  it('carries pastCount 0 and no reset on a fresh wall, for staff and for a climber', async () => {
    const s = await staff('Sam');
    const q = await player('Quin');
    const { id } = await live(s);
    for (const who of [s, q]) expect(SprayWallPageSchema.parse(await (await wallGet(who, id)).json())).toMatchObject({ pastCount: 0, reset: null });
  });
  it('counts a second published photo as one past version for staff', async () => {
    const s = await staff('Sam');
    const { id } = await live(s);
    const next = await mkPhoto(s, id);
    expect((await publish(s, id, { photoId: next })).status).toBe(200);
    expect(SprayWallPageSchema.parse(await (await wallGet(s, id)).json())).toMatchObject({ pastCount: 1, reset: null });
    const q = await player('Quin');
    expect(SprayWallPageSchema.parse(await (await wallGet(q, id)).json())).toMatchObject({ pastCount: 0 });
  });
});
