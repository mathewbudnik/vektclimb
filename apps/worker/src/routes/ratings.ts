// PUT /api/climbs/:id/rating: a climber's own stars and grade feel for a climb they sent. Whole-row write, last one
// wins; both parts null removes the row. Answers the same block the climb page carries.
import { RatingBodySchema } from '@vekt/shared';
import { Hono } from 'hono';
import { refuseIfSuspended, requirePlayer } from '../auth';
import type { Env } from '../index';
import { climbGradeHidden, ratingFor } from '../ratings';
import { NOT_VOID } from '../voids';

const HOUR_MS = 3_600_000;
/** Rows a player may write per rolling hour, not counting the climb being re-saved. */
const WRITES_PER_HOUR = 60;

export const ratingRoutes = new Hono<{ Bindings: Env }>();

ratingRoutes.put('/:id/rating', async (c) => {
  const player = await requirePlayer(c);
  await refuseIfSuspended(c, player.id);
  const parsed = RatingBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: String(parsed.error.issues[0]?.path.join('.') || 'body') }, 400);
  const { stars, gradeVote } = parsed.data;
  const db = c.env.DB;
  c.header('Cache-Control', 'no-store');

  const climbId = c.req.param('id');
  const now = Date.now();
  const gradeHidden = await climbGradeHidden(db, climbId, now);
  if (gradeHidden === null) return c.json({ error: 'climb_not_found' }, 404);
  const hasSend = async () =>
    (await db.prepare(`SELECT 1 AS x FROM ascents a WHERE a.user_id = ? AND a.climb_id = ? AND ${NOT_VOID} LIMIT 1`).bind(player.id, climbId).first()) != null;
  if (!(await hasSend())) return c.json({ error: 'no_send' }, 403);
  if (gradeVote !== null && gradeHidden) return c.json({ error: 'grade_hidden' }, 409);

  if (stars === null && gradeVote === null) {
    await db.prepare('DELETE FROM climb_ratings WHERE user_id = ? AND climb_id = ?').bind(player.id, climbId).run();
  } else {
    // The hour's count and the write are one statement, so parallel writes can't slip past the limit.
    const r = await db
      .prepare(
        `INSERT INTO climb_ratings (user_id, climb_id, stars, grade_vote, created_at, updated_at)
         SELECT ?1, ?2, ?3, ?4, ?5, ?5
         WHERE (SELECT count(*) FROM climb_ratings WHERE user_id = ?1 AND updated_at > ?6 AND climb_id != ?2) < ?7
           AND EXISTS (SELECT 1 FROM ascents a WHERE a.user_id = ?1 AND a.climb_id = ?2 AND ${NOT_VOID})
         ON CONFLICT (user_id, climb_id) DO UPDATE SET stars = excluded.stars, grade_vote = excluded.grade_vote, updated_at = excluded.updated_at`,
      )
      .bind(player.id, climbId, stars, gradeVote, now, now - HOUR_MS, WRITES_PER_HOUR)
      .run();
    if (r.meta.changes === 0) {
      if (!(await hasSend())) return c.json({ error: 'no_send' }, 403); // the send was deleted between the check and the write
      return c.json({ error: 'rate_limited' }, 429);
    }
  }
  return c.json(await ratingFor(db, { climbId, viewerId: player.id, gradeHidden }));
});
