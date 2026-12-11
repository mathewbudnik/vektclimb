// S6: a reset that keeps old problems. A new photo (S1's publish) leaves every problem on the photo it was set on; these routes let
// climbers open that history and staff see what a reset or a removed hold touches. Nothing here writes a row, and nothing is deleted.
//   GET  /api/spray/walls/:id/photos        the wall's published photos, newest first, with their dates and what this viewer can open on each
//   GET  /api/spray/photos/:id/hold-use     staff: published problems per hold, by role (the heatmap)
//   POST /api/spray/photos/:id/hold-check   staff: which problems use a list of holds (what taking them off the wall affects)
// Who reads what: the history is any signed-in player's, through the same wall rule as S1's wall page and the one problem rule
// (`problemVisibleSql`); the other two are the photo's gym staff, and everyone else gets the 404 an unknown id gets. Game-free.
import {
  SPRAY_HOLD_CHECK_MAX_BYTES,
  SPRAY_HOLD_CHECK_SHOWN,
  SPRAY_PHOTO_HISTORY_MAX,
  SprayHoldCheckBodySchema,
  SprayHoldCheckSchema,
  SprayHoldUseSchema,
  SprayPhotoHistorySchema,
} from '@vekt/shared';
import { Hono, type Context } from 'hono';
import { refuseIfSuspended, requirePlayer } from '../auth';
import type { Env } from '../index';
import { staffAt } from '../routes/gymPage';
import { readImageBody } from './body';
import { SPRAY_SEND_LIVE } from './history';
import { HOLD_USE_PROBLEM, REPLACED_AT_SQL } from './photoSql';
import { photoHasVisibleProblem, problemVisibleSql } from './problems';
import { ID_SHAPE, NO_STORE, fail } from './routes';

type C = Context<{ Bindings: Env }>;

/** Hold checks one staff member may make in any rolling hour (the editor makes one per save attempt). */
export const SPRAY_HOLD_CHECKS_PER_HOUR = 120;
const HOUR_MS = 3_600_000;

const begin = (c: C) => {
  // Headers first: the 401 that requirePlayer throws is built from them.
  c.header('Cache-Control', NO_STORE);
  c.header('Vary', 'Cookie');
};

export const sprayResetRoutes = new Hono<{ Bindings: Env }>();

// ---------- a wall's photos ----------

sprayResetRoutes.get('/walls/:id/photos', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const id = c.req.param('id');
  if (!ID_SHAPE.test(id)) return fail('not_found', 404);
  const db = c.env.DB;
  const wall = await db.prepare('SELECT gym_id, status, current_photo_id FROM spray_walls WHERE id = ?').bind(id).first<{ gym_id: string; status: string; current_photo_id: string | null }>();
  if (!wall || wall.status === 'retired') return fail('not_found', 404);
  const staff = (await staffAt(c, wall.gym_id)) !== null;
  // A draft wall is staff's alone, and to anyone else it answers exactly as an unknown id.
  if (wall.status === 'draft' && !staff) return fail('not_found', 404);
  // ?1 wall, ?2 viewer, ?3 staff, ?4 current photo, ?5 limit. The count is what a climber will see: published, not hidden.
  const { results } = await db
    .prepare(
      `SELECT pp.id, pp.version, pp.width, pp.height, pp.published_at, ${REPLACED_AT_SQL('pp')} AS replaced_at, pp.id IS ?4 AS current,
         (SELECT count(*) FROM spray_problems k JOIN spray_walls w ON w.id = k.wall_id JOIN spray_wall_photos p ON p.id = k.photo_id
           WHERE k.photo_id = pp.id AND ${HOLD_USE_PROBLEM('k')} AND ${problemVisibleSql('?2', '?3')}) AS n
       FROM spray_wall_photos pp
       WHERE pp.wall_id = ?1 AND pp.version IS NOT NULL AND pp.discarded_at IS NULL AND (pp.id IS ?4 OR ?3 = 1 OR ${photoHasVisibleProblem('pp', '?2', '?3')})
       ORDER BY pp.version DESC LIMIT ?5`,
    )
    .bind(id, player.id, staff ? 1 : 0, wall.current_photo_id, SPRAY_PHOTO_HISTORY_MAX)
    .all<{ id: string; version: number; width: number; height: number; published_at: number; replaced_at: number | null; current: number; n: number }>();
  return c.json(
    SprayPhotoHistorySchema.parse({
      photos: results.map((r) => ({
        id: r.id,
        version: r.version,
        width: r.width,
        height: r.height,
        publishedAt: r.published_at,
        replacedAt: r.replaced_at,
        current: r.current === 1,
        problemCount: r.n,
      })),
    }),
  );
});

// ---------- staff reads of one photo ----------

/** A published photo of a wall that is not retired, for staff of its gym; or the one 404 every other case gets. */
async function staffPhoto(c: C, photoId: string): Promise<{ photoId: string } | Response> {
  if (!ID_SHAPE.test(photoId)) return fail('not_found', 404);
  const row = await c.env.DB
    .prepare(
      `SELECT p.id, p.gym_id FROM spray_wall_photos p JOIN spray_walls w ON w.id = p.wall_id
       WHERE p.id = ? AND p.version IS NOT NULL AND p.discarded_at IS NULL AND w.status != 'retired'`,
    )
    .bind(photoId)
    .first<{ id: string; gym_id: string }>();
  if (!row || !(await staffAt(c, row.gym_id))) return fail('not_found', 404);
  return { photoId: row.id };
}

sprayResetRoutes.get('/photos/:id/hold-use', async (c) => {
  begin(c);
  await requirePlayer(c);
  const found = await staffPhoto(c, c.req.param('id'));
  if (found instanceof Response) return found;
  // One statement: a row per used hold (removed holds left out), then one row with a null hold carrying the problem count.
  const { results } = await c.env.DB
    .prepare(
      `SELECT ph.hold_id AS hold, sum(ph.role = 'start') AS s, sum(ph.role = 'hand') AS h, sum(ph.role = 'foot') AS f, sum(ph.role = 'finish') AS t
         FROM spray_problems k JOIN spray_problem_holds ph ON ph.problem_id = k.id JOIN spray_holds x ON x.id = ph.hold_id
         WHERE k.photo_id = ?1 AND ${HOLD_USE_PROBLEM('k')} AND x.removed_at IS NULL GROUP BY ph.hold_id
       UNION ALL
       SELECT NULL, count(*), 0, 0, 0 FROM spray_problems k WHERE k.photo_id = ?1 AND ${HOLD_USE_PROBLEM('k')}`,
    )
    .bind(found.photoId)
    .all<{ hold: string | null; s: number; h: number; f: number; t: number }>();
  const total = results.find((r) => r.hold === null);
  return c.json(
    SprayHoldUseSchema.parse({
      photoId: found.photoId,
      problems: total?.s ?? 0,
      holds: results.filter((r) => r.hold !== null).map((r) => [r.hold, r.s, r.h, r.f, r.t]),
    }),
  );
});

type CheckRow = { kind: 'sum' | 'row'; id: string | null; name: string | null; grade: number | null; a: number; b: number; c: number; sends: number; holds: number };

sprayResetRoutes.post('/photos/:id/hold-check', async (c) => {
  begin(c);
  const player = await requirePlayer(c);
  const found = await staffPhoto(c, c.req.param('id'));
  if (found instanceof Response) return found;
  await refuseIfSuspended(c, player.id);
  // Nothing has been read from the body until here.
  const bytes = await readImageBody(c, SPRAY_HOLD_CHECK_MAX_BYTES);
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes));
  } catch {
    return fail('invalid', 400, { reason: 'shape' });
  }
  const body = SprayHoldCheckBodySchema.safeParse(json);
  if (!body.success) return fail('invalid', 400, { reason: 'shape' });

  // The hourly cap: one insert that only lands while this staff member is under it. The check itself writes nothing about the wall.
  const now = Date.now();
  const gate = await c.env.DB
    .prepare(
      `INSERT INTO spray_acts (id, user_id, kind, created_at) SELECT ?1, ?2, 'hold_check', ?3
       WHERE (SELECT count(*) FROM spray_acts WHERE user_id = ?2 AND kind = 'hold_check' AND created_at > ?4) < ?5`,
    )
    .bind(crypto.randomUUID(), player.id, now, now - HOUR_MS, SPRAY_HOLD_CHECKS_PER_HOUR)
    .run();
  if (gate.meta.changes === 0) return fail('rate_limited', 429, { limit: 'hold_check' });

  // One statement: the sent ids are bound once as a JSON list. Every problem on the photo that uses any of them, once, with how many.
  // Three layers, each doing its dearer work only for the rows that survive the one before: `hit` is the cheap facts (published, draft,
  // how many of the holds); `seen` asks the visibility rule (a block hides a problem) only of published rows; `counted` counts sends
  // only of the published rows this staff member can see. Drafts, hidden and blocked rows never reach the sends count.
  // ?1 photo, ?2 the id list, ?3 staff member, ?4 rows to name.
  const { results } = await c.env.DB
    .prepare(
      `WITH hit AS (
         SELECT k.id, k.name, k.grade, count(*) AS holds, (${HOLD_USE_PROBLEM('k')}) AS pub, (k.status = 'draft') AS draft,
                CASE WHEN ${HOLD_USE_PROBLEM('k')} THEN (${problemVisibleSql('?3', '1')}) ELSE 0 END AS vis
         FROM spray_problem_holds ph JOIN spray_problems k ON k.id = ph.problem_id
           JOIN spray_walls w ON w.id = k.wall_id JOIN spray_wall_photos p ON p.id = k.photo_id
         WHERE ph.hold_id IN (SELECT value FROM json_each(?2)) AND k.photo_id = ?1 AND k.deleted_at IS NULL
         GROUP BY k.id),
       counted AS (
         SELECT id, name, grade, holds, pub, draft, vis,
                CASE WHEN pub AND vis THEN (SELECT count(DISTINCT s.user_id) FROM spray_logs s WHERE s.problem_id = hit.id AND ${SPRAY_SEND_LIVE}) ELSE 0 END AS sends
         FROM hit)
       SELECT * FROM (
       SELECT 'sum' AS kind, NULL AS id, NULL AS name, NULL AS grade,
              coalesce(sum(pub AND vis), 0) AS a, coalesce(sum(draft), 0) AS b, coalesce(sum(pub AND NOT vis), 0) AS c, 0 AS sends, 0 AS holds FROM counted
       UNION ALL
       SELECT kind, id, name, grade, 0, 0, 0, sends, holds FROM
         (SELECT 'row' AS kind, id, name, grade, sends, holds FROM counted WHERE pub AND vis ORDER BY sends DESC, name COLLATE NOCASE, id LIMIT ?4))
       ORDER BY kind DESC, sends DESC, name COLLATE NOCASE, id`,
    )
    .bind(found.photoId, JSON.stringify(body.data.holds), player.id, SPRAY_HOLD_CHECK_SHOWN)
    .all<CheckRow>();
  const sum = results.find((r) => r.kind === 'sum');
  return c.json(
    SprayHoldCheckSchema.parse({
      total: sum?.a ?? 0,
      drafts: sum?.b ?? 0,
      others: sum?.c ?? 0,
      problems: results.filter((r) => r.kind === 'row').map((r) => ({ id: r.id, name: r.name, grade: r.grade, sends: r.sends, holds: r.holds })),
    }),
  );
});
