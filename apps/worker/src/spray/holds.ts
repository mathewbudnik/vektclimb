// S2: spray wall hold sets. One photo's holds are read by anyone who may see the photo and written whole by its gym's staff.
//   GET /api/spray/photos/:id/holds      the set (any signed-in player for a published photo; `editable` tells staff)
//   PUT /api/spray/photos/:id/holds      the whole set, staff only, on the wall's current photo; a hold left out is soft-deleted
// A save is one `db.batch` guarded on its own log row, so a stale base, a new current photo or the hourly limit writes nothing.
// Holds are never hard-deleted. Game-free: no XP, territory or league, and no player id is stored or sent.
import {
  SPRAY_HOLDS_MAX_BYTES,
  parseHoldSet,
  type Pt,
  type SprayHold,
} from '@vekt/shared';
import { Hono, type Context } from 'hono';
import { refuseIfSuspended, requirePlayer } from '../auth';
import type { Env } from '../index';
import { staffAt } from '../routes/gymPage';
import { readImageBody } from './body';
import { ID_SHAPE, NO_STORE, fail } from './routes';

type C = Context<{ Bindings: Env }>;

const HOUR_MS = 3_600_000;
/** Saves a gym may make in any rolling hour. */
export const SPRAY_HOLD_SAVES_PER_HOUR = 60;
const JSON_BUDGET = 64 * 1024;
const HOLDS_PER_CHUNK = 200;

type PhotoRow = {
  id: string;
  wall_id: string;
  gym_id: string;
  width: number;
  height: number;
  published_at: number | null;
  holds_version: number;
  wall_status: string;
  current_photo_id: string | null;
};

/** The photo with its wall's status, or the 404 to send (missing, discarded, wall retired). */
async function photoFor(c: C, id: string): Promise<PhotoRow | Response> {
  if (!ID_SHAPE.test(id)) return fail('not_found', 404);
  const row = await c.env.DB
    .prepare(
      `SELECT p.id, p.wall_id, p.gym_id, p.width, p.height, p.published_at, p.discarded_at, p.holds_version, w.status AS wall_status, w.current_photo_id
       FROM spray_wall_photos p JOIN spray_walls w ON w.id = p.wall_id WHERE p.id = ?`,
    )
    .bind(id)
    .first<PhotoRow & { discarded_at: number | null }>();
  return !row || row.discarded_at !== null || row.wall_status === 'retired' ? fail('not_found', 404) : row;
}

export const sprayHoldRoutes = new Hono<{ Bindings: Env }>();

sprayHoldRoutes.get('/photos/:id/holds', async (c) => {
  // Headers first: the 401 and 403 that requirePlayer throws are built from them.
  c.header('Cache-Control', NO_STORE);
  c.header('Vary', 'Cookie');
  await requirePlayer(c);
  const photo = await photoFor(c, c.req.param('id'));
  if (photo instanceof Response) return photo;
  // A draft photo has no holds, for anyone. An old published photo's holds are readable but never editable.
  if (photo.published_at === null) return fail('not_found', 404);
  const current = photo.current_photo_id === photo.id;
  const staff = current || photo.wall_status === 'draft' ? await staffAt(c, photo.gym_id) : null;
  if (photo.wall_status === 'draft' && !staff) return fail('not_found', 404);
  const rows = await c.env.DB
    .prepare('SELECT id, points FROM spray_holds WHERE photo_id = ? AND removed_at IS NULL ORDER BY created_at, id')
    .bind(photo.id)
    .all<{ id: string; points: string }>();
  const set = {
    photoId: photo.id,
    width: photo.width,
    height: photo.height,
    version: photo.holds_version,
    editable: staff !== null && current,
    holds: rows.results.map((r) => ({ id: r.id, points: JSON.parse(r.points) as Pt[] })),
  };
  return c.json(set);
});

const SAVE_LOG = `INSERT INTO spray_hold_saves (id, photo_id, gym_id, version, hold_count, created_by_staff, created_at)
  SELECT ?1, ?2, ?3, ?4 + 1, ?5, ?6, ?7
  WHERE (SELECT count(*) FROM spray_hold_saves WHERE gym_id = ?3 AND created_at > ?8) < ?9
    AND EXISTS (SELECT 1 FROM spray_wall_photos p JOIN spray_walls w ON w.id = p.wall_id
                WHERE p.id = ?2 AND p.holds_version = ?4 AND w.current_photo_id = p.id AND w.status != 'retired')
    AND NOT EXISTS (SELECT 1 FROM spray_holds WHERE photo_id != ?2 AND id IN (SELECT value FROM json_each(?10)))`;
const BUMP_VERSION = `UPDATE spray_wall_photos SET holds_version = holds_version + 1 WHERE id = ?2 AND EXISTS (SELECT 1 FROM spray_hold_saves WHERE id = ?1)`;
const UPSERT_CHUNK = `INSERT INTO spray_holds (id, photo_id, wall_id, points, created_at, updated_at)
  SELECT json_extract(j.value, '$.id'), ?1, ?2, json_extract(j.value, '$.p'), ?4, ?4 FROM json_each(?3) j
  WHERE EXISTS (SELECT 1 FROM spray_hold_saves WHERE id = ?5)
  ON CONFLICT (id) DO UPDATE SET points = excluded.points, updated_at = excluded.updated_at, removed_at = NULL
  WHERE spray_holds.photo_id = excluded.photo_id AND (spray_holds.points != excluded.points OR spray_holds.removed_at IS NOT NULL)`;
const SOFT_DELETE = `UPDATE spray_holds SET removed_at = ?2, updated_at = ?2
  WHERE photo_id = ?1 AND removed_at IS NULL AND id NOT IN (SELECT value FROM json_each(?3))
    AND EXISTS (SELECT 1 FROM spray_hold_saves WHERE id = ?4)`;

/** The set as `json_each` chunks of at most 200 holds and 64 KB, each item `{"id":…,"p":"<points json text>"}`. */
function chunksOf(holds: SprayHold[]): string[] {
  const out: string[] = [];
  let part: string[] = [];
  let bytes = 2;
  const flush = () => {
    if (part.length > 0) out.push(`[${part.join(',')}]`);
    part = [];
    bytes = 2;
  };
  for (const h of holds) {
    const item = JSON.stringify({ id: h.id, p: JSON.stringify(h.points) });
    const size = item.length + 1; // ASCII: ids are uuids and points are numbers (the schema refuses anything else), so length is bytes
    if (part.length > 0 && (part.length >= HOLDS_PER_CHUNK || bytes + size > JSON_BUDGET)) flush();
    part.push(item);
    bytes += size;
  }
  flush();
  return out;
}

const invalid = (reason: string, index = -1) => fail('invalid', 400, { index, reason });

sprayHoldRoutes.put('/photos/:id/holds', async (c) => {
  c.header('Cache-Control', NO_STORE);
  c.header('Vary', 'Cookie');
  const player = await requirePlayer(c);
  // Who is sending is settled before a byte of the body is read.
  const photo = await photoFor(c, c.req.param('id'));
  if (photo instanceof Response) return photo;
  const staff = await staffAt(c, photo.gym_id);
  if (!staff) return fail('not_staff', 403);
  await refuseIfSuspended(c, player.id);
  if (photo.published_at === null) return fail('not_published', 409);
  if (photo.current_photo_id !== photo.id) return fail('not_current', 409);

  const bytes = await readImageBody(c, SPRAY_HOLDS_MAX_BYTES);
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes));
  } catch {
    return invalid('shape');
  }
  const parsed = parseHoldSet(raw, photo);
  if (!parsed.ok) return fail('invalid', 400, { ...parsed.problem });
  const { baseVersion, holds } = parsed;

  const db = c.env.DB;
  const ids = JSON.stringify(holds.map((h) => h.id));

  const token = crypto.randomUUID();
  const now = Date.now();
  const results = await db.batch([
    db.prepare(SAVE_LOG).bind(token, photo.id, photo.gym_id, baseVersion, holds.length, staff.staffId, now, now - HOUR_MS, SPRAY_HOLD_SAVES_PER_HOUR, ids),
    db.prepare(BUMP_VERSION).bind(token, photo.id),
    ...chunksOf(holds).map((chunk) => db.prepare(UPSERT_CHUNK).bind(photo.id, photo.wall_id, chunk, now, token)),
    db.prepare(SOFT_DELETE).bind(photo.id, now, ids, token),
  ]);
  if (results[0]!.meta.changes === 0) {
    const live = await photoFor(c, photo.id);
    if (live instanceof Response) return live;
    if (live.current_photo_id !== live.id) return fail('not_current', 409);
    if (live.holds_version !== baseVersion) return fail('holds_changed', 409, { version: live.holds_version });
    // An id that belongs to another photo (checked inside the batch, so a race cannot slip one in): nothing was written.
    const foreign = await db
      .prepare('SELECT id FROM spray_holds WHERE id IN (SELECT value FROM json_each(?1)) AND photo_id != ?2 LIMIT 1')
      .bind(ids, photo.id)
      .first<{ id: string }>();
    if (foreign) return invalid('foreign_id');
    return fail('rate_limited', 429);
  }
  const set = { photoId: photo.id, width: photo.width, height: photo.height, version: baseVersion + 1, editable: true, holds };
  return c.json(set);
});
