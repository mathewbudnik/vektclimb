// K23: report a missing climb. The only writer of 'missing_climb' reports (the generic /api/reports refuses the
// target, so a note can't skip the word filter through the old door). The report lands on /admin/reports next to
// K3's climb reports, keep-only (Seen). The setter app doesn't show it yet (owner follow-up).
import { MissingClimbReportSchema } from '@vekt/shared';
import { Hono } from 'hono';
import { refuseIfSuspended, requirePlayer } from '../auth';
import type { Env } from '../index';
import { isClean } from '../moderation';

const NO_STORE = 'private, no-store';
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
/** Missing-climb reports a player may file in any rolling hour / 24 hours. Counted apart from the generic report limit. */
export const MISSING_CLIMB_PER_HOUR = 5;
export const MISSING_CLIMB_PER_DAY = 20;

export const missingClimbRoutes = new Hono<{ Bindings: Env }>();

missingClimbRoutes.post('/', async (c) => {
  c.header('Cache-Control', NO_STORE);
  c.header('Vary', 'Cookie');
  const u = await requirePlayer(c);
  const parsed = MissingClimbReportSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: String(parsed.error.issues[0]?.path[0] ?? 'body') }, 400);
  await refuseIfSuspended(c, u.id);
  const { gym, wallId } = parsed.data;
  const db = c.env.DB;

  // The wall must belong to the named gym (not the player's selected one) and not be retired.
  const wall = await db
    .prepare(
      `SELECT g.id AS gym_id, w.id AS wall_id, w.gym_id AS wall_gym,
              (SELECT 1 FROM setter_walls sw WHERE sw.wall_id = w.id AND sw.retired_at IS NOT NULL) AS retired
       FROM gyms g LEFT JOIN walls w ON w.id = ?2
       WHERE g.slug = ?1`,
    )
    .bind(gym, wallId)
    .first<{ gym_id: string; wall_id: string | null; wall_gym: string | null; retired: number | null }>();
  if (!wall) return c.json({ error: 'gym_not_found' }, 404);
  if (!wall.wall_id || wall.wall_gym !== wall.gym_id || wall.retired) return c.json({ error: 'wall_not_found' }, 404);

  const note = parsed.data.note || null;
  if (note && !isClean(note, 'comment')) return c.json({ error: 'note_not_allowed' }, 400);

  const now = Date.now();
  // One row per player per wall. The rate counts and the write are one statement, so parallel reports can't slip past
  // the limits. A repeat replaces the row only once it is a day old or the owner has marked the wall Seen.
  const r = await db
    .prepare(
      `INSERT INTO reports (id, reporter_id, target_type, target_id, reason, note, created_at)
       SELECT ?1, ?2, 'missing_climb', ?3, 'missing_climb', ?4, ?5
       WHERE (SELECT count(*) FROM reports WHERE reporter_id = ?2 AND target_type = 'missing_climb' AND created_at > ?6) < ?7
         AND (SELECT count(*) FROM reports WHERE reporter_id = ?2 AND target_type = 'missing_climb' AND created_at > ?8) < ?9
       ON CONFLICT (reporter_id, target_type, target_id) DO UPDATE SET note = excluded.note,
         created_at = max(excluded.created_at, COALESCE((SELECT reviewed_at FROM moderation_holds WHERE target_type = 'missing_climb' AND target_id = ?3), 0) + 1)
       WHERE reports.created_at <= ?8
          OR reports.created_at <= COALESCE((SELECT reviewed_at FROM moderation_holds WHERE target_type = 'missing_climb' AND target_id = ?3), 0)`,
    )
    .bind(crypto.randomUUID(), u.id, wallId, note, now, now - HOUR_MS, MISSING_CLIMB_PER_HOUR, now - DAY_MS, MISSING_CLIMB_PER_DAY)
    .run();
  if (r.meta.changes > 0) return c.json({ ok: true });

  // Nothing changed: a same-day repeat (thanked, and counts for nothing) or over a limit.
  const prior = await db
    .prepare(
      `SELECT r.created_at, (SELECT reviewed_at FROM moderation_holds WHERE target_type = 'missing_climb' AND target_id = ?3) AS reviewed_at
       FROM reports r WHERE r.reporter_id = ?1 AND r.target_type = 'missing_climb' AND r.target_id = ?2`,
    )
    .bind(u.id, wallId, wallId)
    .first<{ created_at: number; reviewed_at: number | null }>();
  if (prior && prior.created_at > now - DAY_MS && prior.created_at > (prior.reviewed_at ?? 0)) return c.json({ ok: true });
  return c.json({ error: 'rate_limited' }, 429);
});
