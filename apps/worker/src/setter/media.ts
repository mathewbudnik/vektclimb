// Setter photos and video (round 3, track M). Stored in R2 through the optional SETTER_MEDIA binding (the beta bucket,
// a binding of its own so the two features switch on separately). Without the binding the status says off and every
// other route answers 503 media_off. Bytes are served behind short-lived signed URLs to staff who listed them.
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import {
  SETTER_CLIMB_MAX_PHOTOS,
  SETTER_PHOTO_MAX_BYTES,
  SETTER_PHOTO_TYPES,
  SETTER_SET_MAX_PHOTOS,
  SETTER_VIDEO_MAX_BYTES,
  SETTER_VIDEO_MAX_S,
  SETTER_VIDEO_TYPES,
  setterPhotoTypeOf,
  setterVideoTypeOf,
  type SetterMediaItem,
  type SetterMediaKind,
  type SetterMediaList,
  type SetterMediaStatus,
  type SetterMediaSweep,
} from '@vekt/shared';
import type { Env } from '../index';
import { fail, gymOf, requireStaff, type C, type Staff } from './access';
import { requireVektRun } from './sets';
import { staffName } from './staff';

export const mediaRoutes = new Hono<{ Bindings: Env }>();

// ---- signed URLs: beta's approach (HMAC over id and expiry, bucketed to 10 minutes) with a key of its own ----

const TTL_S = 3600;
const EXP_BUCKET_S = 600;
const enc = new TextEncoder();
const hmacKey = (env: Env) =>
  crypto.subtle.importKey('raw', enc.encode(`setter-media:${env.BETTER_AUTH_SECRET}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
const toBase64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64url = (s: string): Uint8Array | null => {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) return null;
  try {
    return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0));
  } catch {
    return null;
  }
};

/** `exp=…&sig=…` for one media item, good for one hour to one hour ten from `now` (ms). */
export async function signSetterMedia(env: Env, id: string, now: number): Promise<string> {
  const exp = String(Math.ceil((Math.floor(now / 1000) + TTL_S) / EXP_BUCKET_S) * EXP_BUCKET_S);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(env), enc.encode(`${id}.${exp}`)));
  return `exp=${exp}&sig=${toBase64url(sig)}`;
}

export async function verifySetterMedia(env: Env, id: string, exp: string | null, sig: string | null, now: number): Promise<boolean> {
  if (!exp || !sig || !/^\d{1,12}$/.test(exp) || Number(exp) * 1000 <= now) return false;
  const bytes = fromBase64url(sig);
  return bytes != null && crypto.subtle.verify('HMAC', await hmacKey(env), bytes, enc.encode(`${id}.${exp}`));
}

// ---- rows and objects ----

type MediaRow = {
  id: string; gym_id: string; climb_id: string | null; set_id: string | null; kind: SetterMediaKind; key: string; content_type: string;
  width: number | null; height: number | null; duration_s: number | null; created_at: number;
};
const MEDIA_COLS = 'id, gym_id, climb_id, set_id, kind, key, content_type, width, height, duration_s, created_at';

export const mediaKey = (gymId: string, kind: SetterMediaKind, id: string, ext: string) => `setter/${gymId}/${kind}/${id}.${ext}`;

const toItem = async (env: Env, r: MediaRow, now: number): Promise<SetterMediaItem> => ({
  id: r.id,
  kind: r.kind,
  climbId: r.climb_id,
  setId: r.set_id,
  contentType: r.content_type,
  width: r.width,
  height: r.height,
  durationS: r.duration_s,
  createdAt: r.created_at,
  url: `/api/setter/media/${r.id}/file?${await signSetterMedia(env, r.id, now)}`,
});

/** Mark rows deleted, then remove their objects. A no-op without the bucket (the rows stay, so the sweep can report them later). */
async function dropRows(env: Env, rows: { id: string; key: string }[], at: number): Promise<void> {
  const bucket = env.SETTER_MEDIA;
  if (!bucket || rows.length === 0) return;
  const db = env.DB;
  await db.batch(rows.map((r) => db.prepare('UPDATE setter_media SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL').bind(at, r.id)));
  await bucket.delete(rows.map((r) => r.key));
}

/**
 * Remove the media of setter climbs that are deleted: the given climbs, or every deleted climb in a set. Called when a
 * climb is deleted and when publishing only the finished climbs deletes the rest.
 */
export async function dropDeletedClimbMedia(env: Env, where: { climbIds: string[] } | { setId: string }, at: number): Promise<void> {
  if (!env.SETTER_MEDIA) return;
  const sql =
    'climbIds' in where
      ? `SELECT m.id, m.key FROM setter_media m JOIN setter_climbs sc ON sc.id = m.climb_id
         WHERE m.deleted_at IS NULL AND sc.deleted_at IS NOT NULL AND m.climb_id IN (${where.climbIds.map(() => '?').join(',') || "''"})`
      : `SELECT m.id, m.key FROM setter_media m JOIN setter_climbs sc ON sc.id = m.climb_id
         WHERE m.deleted_at IS NULL AND sc.deleted_at IS NOT NULL AND sc.set_id = ?`;
  const params = 'climbIds' in where ? where.climbIds : [where.setId];
  const { results } = await env.DB.prepare(sql).bind(...params).all<{ id: string; key: string }>();
  await dropRows(env, results, at);
}

/**
 * Remove the media whose climb or set row is gone: clearing a plan, dropping a wall from the day and deleting a planned
 * set delete those rows outright, so there is nothing left to join on. Called after each of them.
 */
export async function dropOrphanedMedia(env: Env, gymId: string, at: number): Promise<void> {
  if (!env.SETTER_MEDIA) return;
  const { results } = await env.DB
    .prepare(
      `SELECT m.id, m.key FROM setter_media m LEFT JOIN setter_climbs sc ON sc.id = m.climb_id LEFT JOIN setter_sets ss ON ss.id = m.set_id
       WHERE m.gym_id = ? AND m.deleted_at IS NULL AND ((m.climb_id IS NOT NULL AND sc.id IS NULL) OR (m.set_id IS NOT NULL AND ss.id IS NULL))`,
    )
    .bind(gymId)
    .all<{ id: string; key: string }>();
  await dropRows(env, results, at);
}

// ---- who may change what ----

type ClimbRef = { id: string; set_id: string; gym_id: string; set_status: string; claimed_by: string | null; stripped_at: number | null; deleted_at: number | null };

const climbRef = (db: D1Database, id: string) =>
  db
    .prepare(
      `SELECT sc.id, sc.set_id, ss.gym_id, ss.status AS set_status, sc.claimed_by, sc.stripped_at, sc.deleted_at
       FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id WHERE sc.id = ?`,
    )
    .bind(id)
    .first<ClimbRef>();

const setRef = (db: D1Database, id: string) => db.prepare('SELECT id, gym_id, status FROM setter_sets WHERE id = ?').bind(id).first<{ id: string; gym_id: string; status: string }>();

/** Round 1's edit rule: a planned climb is its holder's (or an admin's); a climb that is up is anyone's on staff; stripped is read only. */
async function mayEditClimb(c: C, climb: ClimbRef, me: Staff): Promise<Response | null> {
  if (climb.stripped_at != null || climb.set_status === 'past') return c.json({ error: 'read_only' }, 409);
  if (climb.set_status === 'pending' && climb.claimed_by && climb.claimed_by !== me.staffId && me.role !== 'admin') {
    return c.json({ error: 'not_yours', holder: await staffName(c.env.DB, climb.claimed_by) }, 403);
  }
  return null;
}

/** The bucket, or a 503 media_off: without the binding nothing is stored, listed or served. */
const bucketOf = (c: C): R2Bucket => {
  if (c.env.SETTER_MEDIA) return c.env.SETTER_MEDIA;
  throw new HTTPException(503, { res: c.json({ error: 'media_off' }, 503) });
};

// ---- upload ----

type Upload = { kind: SetterMediaKind; type: string; ext: string; bytes: number; width: number | null; height: number | null; durationS: number | null };

/** Read and check an upload's headers and query: type, declared length, size limit, video length. A Response is a refusal. */
function checkUpload(c: C, kind: SetterMediaKind): Upload | Response {
  const isVideo = kind === 'climb_video';
  const header = c.req.header('content-type') ?? '';
  const type = isVideo ? setterVideoTypeOf(header) : setterPhotoTypeOf(header);
  if (!type) return c.json({ error: 'unsupported_type' }, 415);
  const length = c.req.header('content-length');
  if (length == null || !/^\d+$/.test(length)) return c.json({ error: 'length_required' }, 411);
  const bytes = Number(length);
  if (bytes === 0) return c.json({ error: 'empty' }, 400);
  if (bytes > (isVideo ? SETTER_VIDEO_MAX_BYTES : SETTER_PHOTO_MAX_BYTES)) return c.json({ error: 'too_large' }, 413);
  const num = (name: string) => {
    const v = Number(c.req.query(name));
    return Number.isFinite(v) && v > 0 ? v : null;
  };
  const durationS = isVideo ? num('durationS') : null;
  if (isVideo && durationS == null) return c.json({ error: 'invalid', field: 'durationS' }, 400);
  if (durationS != null && durationS > SETTER_VIDEO_MAX_S + 0.5) return c.json({ error: 'too_long' }, 413);
  const dim = (name: string) => {
    const v = num(name);
    return v == null ? null : Math.min(20_000, Math.round(v));
  };
  const ext = isVideo ? SETTER_VIDEO_TYPES[type as keyof typeof SETTER_VIDEO_TYPES] : SETTER_PHOTO_TYPES[type as keyof typeof SETTER_PHOTO_TYPES];
  return { kind, type, ext, bytes, width: dim('width'), height: dim('height'), durationS: durationS == null ? null : Math.round(durationS * 10) / 10 };
}

/**
 * Store the body, then its row. A body shorter or longer than declared, a failed write or a failed insert leaves no object
 * and no row. `replace` names rows the new one takes the place of (a climb's one video), dropped once it is stored.
 */
async function store(c: C, bucket: R2Bucket, u: Upload, ref: { gymId: string; climbId: string | null; setId: string }, me: Staff, replace: { id: string; key: string }[] = []) {
  const id = crypto.randomUUID();
  const key = mediaKey(ref.gymId, u.kind, id, u.ext);
  let stored: R2Object | null = null;
  try {
    stored = await bucket.put(key, c.req.raw.body, { httpMetadata: { contentType: u.type } });
  } catch {
    await bucket.delete(key).catch(() => undefined);
    return c.json({ error: 'upload_failed' }, 400);
  }
  if (!stored || stored.size !== u.bytes) {
    await bucket.delete(key);
    return c.json({ error: 'upload_failed' }, 400);
  }
  const at = Date.now();
  try {
    await c.env.DB
      .prepare(
        `INSERT INTO setter_media (id, gym_id, climb_id, set_id, kind, key, content_type, bytes, width, height, duration_s, created_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, ref.gymId, ref.climbId, ref.setId, u.kind, key, u.type, u.bytes, u.width, u.height, u.durationS, me.staffId, at)
      .run();
  } catch (err) {
    await bucket.delete(key); // no row points at it
    throw err;
  }
  await dropRows(c.env, replace, at);
  const row = await c.env.DB.prepare(`SELECT ${MEDIA_COLS} FROM setter_media WHERE id = ?`).bind(id).first<MediaRow>();
  return c.json(await toItem(c.env, row!, at), 201);
}

const liveCount = async (db: D1Database, col: 'climb_id' | 'set_id', id: string, kind: SetterMediaKind) =>
  (await db.prepare(`SELECT count(*) AS n FROM setter_media WHERE ${col} = ? AND kind = ? AND deleted_at IS NULL`).bind(id, kind).first<{ n: number }>())?.n ?? 0;

/** Public: whether setter media is on here at all (the bucket is bound). */
mediaRoutes.get('/media/status', (c) => {
  c.header('Cache-Control', 'no-store'); // never cached: once the binding goes, the controls must go with it
  return c.json({ enabled: Boolean(c.env.SETTER_MEDIA) } satisfies SetterMediaStatus);
});

/** PUT /climbs/:id/media?kind=photo|video&width&height&durationS, the raw file as the body. */
mediaRoutes.put('/climbs/:id/media', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const bucket = bucketOf(c);
  const db = c.env.DB;
  const climb = await climbRef(db, c.req.param('id'));
  if (!climb || climb.deleted_at != null) return fail(c, 404, 'climb_not_found');
  const me = await requireStaff(c, climb.gym_id);
  await requireVektRun(c, climb.gym_id);
  const refused = await mayEditClimb(c, climb, me);
  if (refused) return refused;
  const want = c.req.query('kind');
  if (want !== 'photo' && want !== 'video') return c.json({ error: 'invalid', field: 'kind' }, 400);
  const u = checkUpload(c, want === 'video' ? 'climb_video' : 'climb_photo');
  if (u instanceof Response) return u;
  let replace: { id: string; key: string }[] = [];
  if (u.kind === 'climb_video') {
    ({ results: replace } = await db
      .prepare("SELECT id, key FROM setter_media WHERE climb_id = ? AND kind = 'climb_video' AND deleted_at IS NULL")
      .bind(climb.id)
      .all<{ id: string; key: string }>());
  } else if ((await liveCount(db, 'climb_id', climb.id, 'climb_photo')) >= SETTER_CLIMB_MAX_PHOTOS) {
    return c.json({ error: 'too_many' }, 409);
  }
  return store(c, bucket, u, { gymId: climb.gym_id, climbId: climb.id, setId: climb.set_id }, me, replace);
});

/** PUT /sets/:id/media?width&height, a photo of the finished wall. Any staff. */
mediaRoutes.put('/sets/:id/media', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const bucket = bucketOf(c);
  const set = await setRef(c.env.DB, c.req.param('id'));
  if (!set) return fail(c, 404, 'set_not_found');
  const me = await requireStaff(c, set.gym_id);
  await requireVektRun(c, set.gym_id);
  const u = checkUpload(c, 'set_photo');
  if (u instanceof Response) return u;
  if ((await liveCount(c.env.DB, 'set_id', set.id, 'set_photo')) >= SETTER_SET_MAX_PHOTOS) return c.json({ error: 'too_many' }, 409);
  return store(c, bucket, u, { gymId: set.gym_id, climbId: null, setId: set.id }, me);
});

// ---- lists ----

const list = async (c: C, sql: string, id: string) => {
  const { results } = await c.env.DB.prepare(sql).bind(id).all<MediaRow>();
  const now = Date.now();
  return c.json({ items: await Promise.all(results.map((r) => toItem(c.env, r, now))) } satisfies SetterMediaList);
};

/** A climb's photos (oldest first) and its video. */
mediaRoutes.get('/climbs/:id/media', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  bucketOf(c);
  const climb = await climbRef(c.env.DB, c.req.param('id'));
  if (!climb) return fail(c, 404, 'climb_not_found');
  await requireStaff(c, climb.gym_id);
  return list(c, `SELECT ${MEDIA_COLS} FROM setter_media WHERE climb_id = ? AND deleted_at IS NULL ORDER BY created_at, id`, climb.id);
});

/** Everything on a set: its own photos and its climbs' photos and videos (the wall list's thumbnails read this once). */
mediaRoutes.get('/sets/:id/media', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  bucketOf(c);
  const set = await setRef(c.env.DB, c.req.param('id'));
  if (!set) return fail(c, 404, 'set_not_found');
  await requireStaff(c, set.gym_id);
  return list(c, `SELECT ${MEDIA_COLS} FROM setter_media WHERE set_id = ? AND deleted_at IS NULL ORDER BY created_at, id`, set.id);
});

// ---- delete ----

mediaRoutes.delete('/media/:id', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  bucketOf(c); // deleting the row without the bucket would orphan its object
  const db = c.env.DB;
  const row = await db.prepare(`SELECT ${MEDIA_COLS} FROM setter_media WHERE id = ? AND deleted_at IS NULL`).bind(c.req.param('id')).first<MediaRow>();
  if (!row) return fail(c, 404, 'media_not_found');
  const me = await requireStaff(c, row.gym_id);
  await requireVektRun(c, row.gym_id);
  if (row.climb_id) {
    const climb = await climbRef(db, row.climb_id);
    const refused = climb && (await mayEditClimb(c, climb, me));
    if (refused) return refused;
  }
  await dropRows(c.env, [row], Date.now());
  return c.json({ ok: true });
});

// ---- serving ----

/** A single `bytes=` range against `size` (as beta serves video): the range, 'unsatisfiable', or null for the whole body. */
function parseRange(header: string | undefined, size: number): { start: number; end: number } | 'unsatisfiable' | null {
  const m = header?.trim().match(/^bytes=(\d*)-(\d*)$/);
  if (!m || (m[1] === '' && m[2] === '')) return null;
  if (m[1] === '') {
    const suffix = Number(m[2]);
    if (suffix === 0 || size === 0) return 'unsatisfiable';
    return { start: Math.max(0, size - suffix), end: size - 1 };
  }
  const start = Number(m[1]);
  const end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  if (start >= size || end < start) return 'unsatisfiable';
  return { start, end };
}

mediaRoutes.get('/media/:id/file', async (c) => {
  c.header('Cache-Control', 'private, no-store'); // for the JSON errors; the file sets its own
  const id = c.req.param('id');
  if (!(await verifySetterMedia(c.env, id, c.req.query('exp') ?? null, c.req.query('sig') ?? null, Date.now()))) return c.json({ error: 'forbidden' }, 403);
  const bucket = bucketOf(c);
  const row = await c.env.DB.prepare('SELECT key, content_type FROM setter_media WHERE id = ? AND deleted_at IS NULL').bind(id).first<{ key: string; content_type: string }>();
  if (!row) return fail(c, 404, 'media_not_found');
  const head = await bucket.head(row.key);
  if (!head) return fail(c, 404, 'media_not_found');
  const headers = new Headers({
    'Content-Type': row.content_type,
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': 'sandbox',
    'Cache-Control': 'private, max-age=3600',
    'Accept-Ranges': 'bytes',
  });
  const range = parseRange(c.req.header('range'), head.size);
  if (range === 'unsatisfiable') {
    headers.set('Content-Range', `bytes */${head.size}`);
    return new Response(null, { status: 416, headers });
  }
  const object = await bucket.get(row.key, range ? { range: { offset: range.start, length: range.end - range.start + 1 } } : undefined);
  if (!object) return fail(c, 404, 'media_not_found');
  if (!range) {
    headers.set('Content-Length', String(object.size));
    return new Response(object.body, { status: 200, headers });
  }
  headers.set('Content-Range', `bytes ${range.start}-${range.end}/${object.size}`);
  headers.set('Content-Length', String(range.end - range.start + 1));
  return new Response(object.body, { status: 206, headers });
});

// ---- sweep (report only) ----

/** An admin's check of one gym: objects with no live row, live rows whose object is missing, and live rows whose climb or set is gone. Deletes nothing. */
mediaRoutes.get('/gyms/:slug/media/sweep', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const bucket = bucketOf(c);
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id, 'admin');
  const keys = new Set<string>();
  let cursor: string | undefined;
  do {
    const page = await bucket.list({ prefix: `setter/${gym.id}/`, cursor });
    for (const o of page.objects) keys.add(o.key);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  const { results } = await c.env.DB.prepare('SELECT id, key FROM setter_media WHERE gym_id = ? AND deleted_at IS NULL').bind(gym.id).all<{ id: string; key: string }>();
  const rowKeys = new Set(results.map((r) => r.key));
  const { results: orphans } = await c.env.DB
    .prepare(
      `SELECT m.id FROM setter_media m
       LEFT JOIN setter_climbs sc ON sc.id = m.climb_id
       LEFT JOIN setter_sets ss ON ss.id = m.set_id
       WHERE m.gym_id = ? AND m.deleted_at IS NULL
         AND ((m.climb_id IS NOT NULL AND (sc.id IS NULL OR sc.deleted_at IS NOT NULL)) OR (m.set_id IS NOT NULL AND ss.id IS NULL))
       ORDER BY m.id`,
    )
    .bind(gym.id)
    .all<{ id: string }>();
  return c.json({
    objectsWithoutRow: [...keys].filter((k) => !rowKeys.has(k)).sort(),
    rowsWithoutObject: results.filter((r) => !keys.has(r.key)).map((r) => r.id).sort(),
    rowsWithoutParent: orphans.map((r) => r.id),
  } satisfies SetterMediaSweep);
});
