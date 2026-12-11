// S1: spray walls. A gym has up to two, each with a fixed angle, a name and a photo staff publish.
//   GET/POST /api/gyms/:slug/spray-walls                 list (climbers see published ones), add (staff)
//   GET/PATCH /api/spray/walls/:id                       one wall, edit (staff)
//   PUT /api/spray/walls/:id/photo                       the raw image as the body (staff), kept as a draft
//   POST /api/spray/walls/:id/publish, .../retire        (staff)
//   GET /api/spray/photos/:id                            the bytes
// Staff are read with K14's `staffAt` (read only; nothing under `setter/` is called). Bytes live in `BLOBS` under `spray/`, written
// once and never overwritten. Game-free: a spray wall is never a `walls` row, so sync, territory, XP and the league never see it.
import {
  SPRAY_PHOTO_HISTORY_MAX,
  SPRAY_PHOTO_MAX_BYTES,
  SPRAY_PHOTO_MIN_SIDE,
  SPRAY_PHOTO_SERVER_MAX_SIDE,
  SPRAY_PHOTO_TYPES,
  SPRAY_WALLS_PER_GYM,
  GymSlugSchema,
  SprayPublishSchema,
  SprayWallCreateSchema,
  SprayWallListSchema,
  SprayWallPageSchema,
  SprayWallPatchSchema,
  sprayPhotoTypeOf,
  type SprayPhoto,
  type SprayWall,
} from '@vekt/shared';
import { Hono, type Context } from 'hono';
import { refuseIfSuspended, requirePlayer } from '../auth';
import type { Env } from '../index';
import { isClean } from '../moderation';
import { gymBySlug } from '../routes/gym';
import { staffAt } from '../routes/gymPage';
import { readImageBody } from './body';
import { inspectImage } from './image';
import { SPRAY_SEND_LIVE } from './history';
import { HOLD_USE_PROBLEM } from './photoSql';
import { photoHasVisibleProblem, problemVisibleSql } from './problems';

export const NO_STORE = 'private, no-store';
const IMMUTABLE = 'private, max-age=31536000, immutable';
const HOUR_MS = 3_600_000;
/** Uploads a gym may make in any rolling hour (discarded drafts count). */
export const SPRAY_UPLOADS_PER_HOUR = 10;

type C = Context<{ Bindings: Env }>;

export const fail = (error: string, status: 400 | 403 | 404 | 409 | 415 | 422 | 429, extra: Record<string, unknown> = {}) =>
  Response.json({ error, ...extra }, { status, headers: { 'Cache-Control': NO_STORE, Vary: 'Cookie' } });
const notStaff = () => fail('not_staff', 403);
const isUnique = (e: unknown) => /UNIQUE/i.test(e instanceof Error ? `${e.message} ${String((e as { cause?: unknown }).cause ?? '')}` : String(e));

type WallRow = {
  id: string;
  gym_id: string;
  gym_slug: string;
  gym_name: string;
  name: string;
  angle_deg: number;
  symmetric: number;
  status: 'draft' | 'published' | 'retired';
  published_at: number | null;
  p_id: string | null;
  p_w: number | null;
  p_h: number | null;
  p_ver: number | null;
};
const WALL_COLUMNS = `w.id, w.name, w.angle_deg, w.symmetric, w.status, p.id AS p_id, p.width AS p_w, p.height AS p_h, p.version AS p_ver`;
const PHOTO_JOIN = `LEFT JOIN spray_wall_photos p ON p.id = w.current_photo_id`;

const toPhoto = (r: Pick<WallRow, 'p_id' | 'p_w' | 'p_h' | 'p_ver'>): SprayPhoto | null =>
  r.p_id ? { id: r.p_id, width: r.p_w ?? 0, height: r.p_h ?? 0, version: r.p_ver } : null;
const toWall = (r: Pick<WallRow, 'id' | 'name' | 'angle_deg' | 'symmetric' | 'status' | 'p_id' | 'p_w' | 'p_h' | 'p_ver'>): SprayWall => ({
  id: r.id,
  name: r.name,
  angleDeg: r.angle_deg,
  symmetric: r.symmetric === 1,
  status: r.status,
  photo: toPhoto(r),
});

export const ID_SHAPE = /^[\w-]{1,64}$/;

/** A non-retired wall (drafts included) with its gym and current photo, or the 404 to send. A draft is the caller's to hide from non-staff. */
async function wallFor(c: C, id: string): Promise<WallRow | Response> {
  if (!ID_SHAPE.test(id)) return fail('not_found', 404);
  const row = await c.env.DB
    .prepare(
      `SELECT ${WALL_COLUMNS}, w.gym_id, w.published_at, g.slug AS gym_slug, g.name AS gym_name
       FROM spray_walls w JOIN gyms g ON g.id = w.gym_id ${PHOTO_JOIN} WHERE w.id = ?`,
    )
    .bind(id)
    .first<WallRow>();
  return !row || row.status === 'retired' ? fail('not_found', 404) : row;
}

/** The wall, once the caller is known to be staff at its gym: `wall` or the 404/403 to send. */
async function wallForStaff(c: C): Promise<{ wall: WallRow; staffId: string | null } | Response> {
  const wall = await wallFor(c, c.req.param('id') ?? '');
  if (wall instanceof Response) return wall;
  const staff = await staffAt(c, wall.gym_id);
  return staff ? { wall, staffId: staff.staffId } : notStaff();
}

// ---------- the gym's list and add ----------

export const sprayGymRoutes = new Hono<{ Bindings: Env }>();

async function gymFor(c: C): Promise<{ id: string } | Response> {
  const slug = GymSlugSchema.safeParse(c.req.param('slug'));
  if (!slug.success) return fail('bad_slug', 400);
  const gym = await gymBySlug(c.env.DB, slug.data);
  return gym ? { id: gym.id } : fail('gym_not_found', 404);
}

sprayGymRoutes.get('/:slug/spray-walls', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', NO_STORE);
  c.header('Vary', 'Cookie');
  const gym = await gymFor(c);
  if (gym instanceof Response) return gym;
  const canEdit = (await staffAt(c, gym.id)) !== null;
  const rows = await c.env.DB
    .prepare(
      `SELECT ${WALL_COLUMNS},
         -- Hidden problems are not counted, even for staff and the setter: the count is what a climber will see.
         (SELECT count(*) FROM spray_problems k JOIN spray_wall_photos p ON p.id = k.photo_id
           WHERE k.wall_id = w.id AND k.photo_id = w.current_photo_id AND k.status = 'published' AND k.deleted_at IS NULL AND k.hidden_at IS NULL
             AND ${problemVisibleSql('?3', '?2')}) AS problem_count
       FROM spray_walls w ${PHOTO_JOIN}
       WHERE w.gym_id = ?1 AND w.status != 'retired' AND (?2 = 1 OR w.status = 'published')
       ORDER BY w.angle_deg DESC, lower(w.name), w.id`,
    )
    .bind(gym.id, canEdit ? 1 : 0, player.id)
    .all<WallRow & { problem_count: number }>();
  const walls = rows.results.map((r) => ({ ...toWall(r), problemCount: r.problem_count }));
  return c.json(SprayWallListSchema.parse({ canEdit, canAdd: canEdit && walls.length < SPRAY_WALLS_PER_GYM, walls }));
});

sprayGymRoutes.post('/:slug/spray-walls', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', NO_STORE);
  const gym = await gymFor(c);
  if (gym instanceof Response) return gym;
  const staff = await staffAt(c, gym.id);
  if (!staff) return notStaff();
  const parsed = SprayWallCreateSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return fail('invalid', 400);
  await refuseIfSuspended(c, player.id);
  const { name, angleDeg, symmetric } = parsed.data;
  if (!isClean(name, 'comment')) return fail('name_not_allowed', 400);

  // The cap and the insert are one statement, so parallel creates can't pass it.
  const id = crypto.randomUUID();
  const now = Date.now();
  try {
    const r = await c.env.DB
      .prepare(
        `INSERT INTO spray_walls (id, gym_id, name, angle_deg, symmetric, status, created_by_staff, created_at, updated_at)
         SELECT ?1, ?2, ?3, ?4, ?5, 'draft', ?6, ?7, ?7
         WHERE (SELECT count(*) FROM spray_walls WHERE gym_id = ?2 AND status != 'retired') < ?8`,
      )
      .bind(id, gym.id, name, angleDeg, symmetric ? 1 : 0, staff.staffId, now, SPRAY_WALLS_PER_GYM)
      .run();
    if (r.meta.changes === 0) return fail('wall_limit', 409);
  } catch (e) {
    if (isUnique(e)) return fail('name_taken', 409);
    throw e;
  }
  return c.json(toWall({ id, name, angle_deg: angleDeg, symmetric: symmetric ? 1 : 0, status: 'draft', p_id: null, p_w: null, p_h: null, p_ver: null }), 201);
});

// ---------- one wall ----------

export const sprayRoutes = new Hono<{ Bindings: Env }>();

sprayRoutes.get('/walls/:id', async (c) => {
  // Headers first: the 401 and 403 that requirePlayer throws are built from them.
  c.header('Cache-Control', NO_STORE);
  c.header('Vary', 'Cookie');
  const player = await requirePlayer(c);
  const wall = await wallFor(c, c.req.param('id'));
  if (wall instanceof Response) return wall;
  const canEdit = (await staffAt(c, wall.gym_id)) !== null;
  // A draft is staff's alone, and to anyone else it answers exactly as an unknown id.
  if (wall.status === 'draft' && !canEdit) return fail('not_found', 404);
  const draft = canEdit
    ? await c.env.DB
        .prepare(
          `SELECT id AS p_id, width AS p_w, height AS p_h, version AS p_ver FROM spray_wall_photos
           WHERE wall_id = ? AND published_at IS NULL AND discarded_at IS NULL ORDER BY created_at DESC, id DESC LIMIT 1`,
        )
        .bind(wall.id)
        .first<Pick<WallRow, 'p_id' | 'p_w' | 'p_h' | 'p_ver'>>()
    : null;
  // S6, one statement: the old versions this viewer can open, and (only for staff with a draft over a current photo) what publishing would
  // move to Past versions. ?1 wall, ?2 viewer, ?3 staff, ?4 current photo, ?5 the reset counts are wanted.
  const resetWanted = canEdit && draft !== null && wall.p_id !== null;
  const past = await c.env.DB
    .prepare(
      `SELECT
         (SELECT count(*) FROM (SELECT 1 FROM spray_wall_photos pp
           WHERE pp.wall_id = ?1 AND pp.version IS NOT NULL AND pp.discarded_at IS NULL AND pp.id IS NOT ?4
             AND (?3 = 1 OR ${photoHasVisibleProblem('pp', '?2', '?3')})
           ORDER BY pp.version DESC LIMIT ${SPRAY_PHOTO_HISTORY_MAX - 1})) AS past,
         CASE WHEN ?5 = 1 THEN (SELECT count(*) FROM spray_problems k WHERE k.photo_id = ?4 AND ${HOLD_USE_PROBLEM('k')}) END AS problems,
         CASE WHEN ?5 = 1 THEN (SELECT count(*) FROM spray_logs s JOIN spray_problems k ON k.id = s.problem_id
                                 WHERE k.photo_id = ?4 AND ${HOLD_USE_PROBLEM('k')} AND ${SPRAY_SEND_LIVE}) END AS sends,
         CASE WHEN ?5 = 1 THEN (SELECT count(*) FROM spray_problems k WHERE k.photo_id = ?4 AND k.status = 'draft' AND k.deleted_at IS NULL) END AS drafts`,
    )
    .bind(wall.id, player.id, canEdit ? 1 : 0, wall.p_id, resetWanted ? 1 : 0)
    .first<{ past: number; problems: number | null; sends: number | null; drafts: number | null }>();
  return c.json(
    SprayWallPageSchema.parse({
      gym: { slug: wall.gym_slug, name: wall.gym_name },
      wall: toWall(wall),
      canEdit,
      draftPhoto: draft ? toPhoto(draft) : null,
      angleLocked: wall.published_at !== null,
      pastCount: past?.past ?? 0,
      reset: resetWanted ? { problems: past?.problems ?? 0, sends: past?.sends ?? 0, drafts: past?.drafts ?? 0 } : null,
    }),
  );
});

sprayRoutes.patch('/walls/:id', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', NO_STORE);
  const found = await wallForStaff(c);
  if (found instanceof Response) return found;
  const { wall } = found;
  const parsed = SprayWallPatchSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return fail('invalid', 400);
  await refuseIfSuspended(c, player.id);
  const p = parsed.data;
  if (p.name !== undefined && !isClean(p.name, 'comment')) return fail('name_not_allowed', 400);
  if (p.angleDeg !== undefined && wall.published_at !== null) return fail('angle_fixed', 409);
  try {
    const r = await c.env.DB
      .prepare(
        `UPDATE spray_walls SET name = coalesce(?1, name), angle_deg = coalesce(?2, angle_deg), symmetric = coalesce(?3, symmetric), updated_at = ?4
         WHERE id = ?5 AND status != 'retired' AND (?2 IS NULL OR published_at IS NULL)`,
      )
      .bind(p.name ?? null, p.angleDeg ?? null, p.symmetric === undefined ? null : p.symmetric ? 1 : 0, Date.now(), wall.id)
      .run();
    if (r.meta.changes === 0) {
      // Lost a race: the wall was retired (404), or published so the angle is now fixed (409).
      const now = await c.env.DB.prepare('SELECT status, published_at FROM spray_walls WHERE id = ?').bind(wall.id).first<{ status: string; published_at: number | null }>();
      if (!now || now.status === 'retired') return fail('not_found', 404);
      return p.angleDeg !== undefined && now.published_at !== null ? fail('angle_fixed', 409) : fail('not_found', 404);
    }
  } catch (e) {
    if (isUnique(e)) return fail('name_taken', 409);
    throw e;
  }
  return c.json(
    toWall({
      ...wall,
      name: p.name ?? wall.name,
      angle_deg: p.angleDeg ?? wall.angle_deg,
      symmetric: p.symmetric === undefined ? wall.symmetric : p.symmetric ? 1 : 0,
    }),
  );
});

sprayRoutes.put('/walls/:id/photo', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', NO_STORE);
  // Who is sending is settled before a byte of the body is read.
  const found = await wallForStaff(c);
  if (found instanceof Response) return found;
  const { wall, staffId } = found;
  await refuseIfSuspended(c, player.id);
  const headerType = sprayPhotoTypeOf(c.req.header('content-type') ?? '');
  if (!headerType) return fail('unsupported_type', 415);

  const db = c.env.DB;
  const recent = await db.prepare('SELECT count(*) AS n FROM spray_wall_photos WHERE gym_id = ? AND created_at > ?').bind(wall.gym_id, Date.now() - HOUR_MS).first<{ n: number }>();
  if ((recent?.n ?? 0) >= SPRAY_UPLOADS_PER_HOUR) return fail('rate_limited', 429);

  const body = await readImageBody(c, SPRAY_PHOTO_MAX_BYTES);
  const seen = inspectImage(body);
  if (!seen.ok) return fail(seen.error, 422);
  if (seen.type !== headerType) return fail('type_mismatch', 415);
  const small = Math.min(seen.width, seen.height) < SPRAY_PHOTO_MIN_SIDE;
  const big = Math.max(seen.width, seen.height) > SPRAY_PHOTO_SERVER_MAX_SIDE;
  if (small || big) return fail('bad_size', 422);

  const id = crypto.randomUUID();
  const key = `spray/${wall.gym_id}/${wall.id}/${id}.${SPRAY_PHOTO_TYPES[seen.type]}`;
  await c.env.BLOBS.put(key, seen.bytes);
  // The body took a while to arrive, so the time is taken now, at insert. The insert gets a created_at strictly after every photo of
  // this wall (not just the clock), and then discards every other live draft: when two uploads overlap, the one that inserts last
  // is the one live draft, and a slow earlier upload can never discard a draft that landed after it began.
  const now = Date.now();
  const since = now - HOUR_MS;
  const dropKey = () => c.env.BLOBS.delete(key).catch(() => undefined);
  let results;
  try {
    // The hourly count and the wall still being live are repeated inside the insert, so parallel uploads and a retire can't slip past.
    results = await db.batch([
      db
        .prepare(
          `INSERT INTO spray_wall_photos (id, wall_id, gym_id, blob_key, content_type, bytes, width, height, created_by_staff, created_at)
           SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9,
                  max(?10, (SELECT coalesce(max(created_at), 0) + 1 FROM spray_wall_photos WHERE wall_id = ?2))
           WHERE (SELECT count(*) FROM spray_wall_photos WHERE gym_id = ?3 AND created_at > ?11) < ?12
             AND EXISTS (SELECT 1 FROM spray_walls WHERE id = ?2 AND status != 'retired')`,
        )
        .bind(id, wall.id, wall.gym_id, key, seen.type, seen.bytes.length, seen.width, seen.height, staffId, now, since, SPRAY_UPLOADS_PER_HOUR),
      db
        .prepare(
          `UPDATE spray_wall_photos SET discarded_at = ?1
           WHERE wall_id = ?2 AND published_at IS NULL AND discarded_at IS NULL AND id != ?3
             AND EXISTS (SELECT 1 FROM spray_wall_photos WHERE id = ?3) RETURNING blob_key`,
        )
        .bind(now, wall.id, id),
    ]);
  } catch (e) {
    await dropKey(); // no KV value without a row
    throw e;
  }
  if (results[0]!.meta.changes === 0) {
    await dropKey();
    const live = await db.prepare('SELECT status FROM spray_walls WHERE id = ?').bind(wall.id).first<{ status: string }>();
    return !live || live.status === 'retired' ? fail('not_found', 404) : fail('rate_limited', 429);
  }
  for (const old of (results[1]!.results ?? []) as { blob_key: string }[]) await c.env.BLOBS.delete(old.blob_key).catch(() => undefined);
  const photo: SprayPhoto = { id, width: seen.width, height: seen.height, version: null };
  return c.json(photo, 201);
});

sprayRoutes.post('/walls/:id/publish', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', NO_STORE);
  const found = await wallForStaff(c);
  if (found instanceof Response) return found;
  const { wall } = found;
  const parsed = SprayPublishSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return fail('invalid', 400);
  await refuseIfSuspended(c, player.id);

  // The photo and the wall change together; a photo that is not this wall's live draft changes nothing, and the wall stays as it was.
  const db = c.env.DB;
  const now = Date.now();
  const [photo] = await db.batch([
    db
      .prepare(
        `UPDATE spray_wall_photos SET published_at = ?1,
           version = (SELECT coalesce(max(version), 0) + 1 FROM spray_wall_photos WHERE wall_id = ?2)
         WHERE id = ?3 AND wall_id = ?2 AND published_at IS NULL AND discarded_at IS NULL
           AND EXISTS (SELECT 1 FROM spray_walls WHERE id = ?2 AND status != 'retired')`,
      )
      .bind(now, wall.id, parsed.data.photoId),
    db
      .prepare(
        `UPDATE spray_walls SET current_photo_id = ?3, status = CASE status WHEN 'draft' THEN 'published' ELSE status END,
           published_at = coalesce(published_at, ?1), updated_at = ?1
         WHERE id = ?2 AND status != 'retired'
           AND EXISTS (SELECT 1 FROM spray_wall_photos WHERE id = ?3 AND wall_id = ?2 AND published_at = ?1)`,
      )
      .bind(now, wall.id, parsed.data.photoId),
  ]);
  if (photo!.meta.changes === 0) {
    // Nothing changed: the wall was retired meanwhile (404), or the photo is not this wall's live draft (409).
    const live = await db.prepare('SELECT status FROM spray_walls WHERE id = ?').bind(wall.id).first<{ status: string }>();
    return !live || live.status === 'retired' ? fail('not_found', 404) : fail('no_photo', 409);
  }
  const row = await db
    .prepare('SELECT id AS p_id, width AS p_w, height AS p_h, version AS p_ver FROM spray_wall_photos WHERE id = ?')
    .bind(parsed.data.photoId)
    .first<Pick<WallRow, 'p_id' | 'p_w' | 'p_h' | 'p_ver'>>();
  return c.json(toWall({ ...wall, status: 'published', ...(row ?? { p_id: null, p_w: null, p_h: null, p_ver: null }) }));
});

sprayRoutes.post('/walls/:id/retire', async (c) => {
  await requirePlayer(c);
  c.header('Cache-Control', NO_STORE);
  const found = await wallForStaff(c);
  if (found instanceof Response) return found;
  // No suspension check: taking a wall down is always allowed. Every row and KV value stays.
  const now = Date.now();
  await c.env.DB.prepare(`UPDATE spray_walls SET status = 'retired', retired_at = ?1, updated_at = ?1 WHERE id = ?2 AND status != 'retired'`).bind(now, found.wall.id).run();
  return c.body(null, 204);
});

// ---------- the photo bytes ----------

type PhotoRow = {
  blob_key: string;
  content_type: string;
  published_at: number | null;
  discarded_at: number | null;
  gym_id: string;
  wall_status: string;
};

sprayRoutes.get('/photos/:id', async (c) => {
  await requirePlayer(c);
  const id = c.req.param('id');
  if (!ID_SHAPE.test(id)) return fail('not_found', 404);
  const row = await c.env.DB
    .prepare(
      `SELECT p.blob_key, p.content_type, p.published_at, p.discarded_at, p.gym_id, w.status AS wall_status
       FROM spray_wall_photos p JOIN spray_walls w ON w.id = p.wall_id WHERE p.id = ?`,
    )
    .bind(id)
    .first<PhotoRow>();
  if (!row || row.discarded_at !== null || row.wall_status === 'retired') return fail('not_found', 404);
  // A published photo of a published wall is every signed-in climber's. Anything else is staff's, and costs a staff lookup.
  const published = row.published_at !== null && row.wall_status === 'published';
  if (!published && !(await staffAt(c, row.gym_id))) return fail('not_found', 404);

  const cache: Record<string, string> = published ? { 'Cache-Control': IMMUTABLE, ETag: `"${id}"` } : { 'Cache-Control': NO_STORE };
  if (published && c.req.header('if-none-match') === `"${id}"`) return new Response(null, { status: 304, headers: cache });
  const bytes = await c.env.BLOBS.get(row.blob_key, 'arrayBuffer');
  if (!bytes) return fail('not_found', 404);
  return new Response(bytes, {
    headers: {
      ...cache,
      'Content-Type': row.content_type,
      'Content-Length': String(bytes.byteLength),
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Content-Disposition': 'inline',
    },
  });
});
