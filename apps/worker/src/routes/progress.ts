// GET /api/me/progress: grade pyramid, personal bests and the week run, derived from the player's ascents at read time.
import { DEFAULT_GYM, isGymSlug, type GymSlug, type Progress } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import type { Env } from '../index';
import { progressOf, type ProgressRow } from '../progress';
import { sprayProgressRows } from '../spray/history';
import { NOT_VOID, REPEAT_LIVE } from '../voids';

const FALLBACK_TZ = 'America/Chicago';

type Row = { id: string; at: number; climb_id: string; flash: number; repeat: number; grade: number | null; slug: string; tz: string; wall: string };

export const progressRoutes = new Hono<{ Bindings: Env }>();

progressRoutes.get('/', async (c) => {
  const player = await requirePlayer(c);
  const db = c.env.DB;
  const now = Date.now();
  c.header('Cache-Control', 'private, no-store');

  const home = await db.prepare('SELECT timezone FROM gyms WHERE slug = ?').bind(DEFAULT_GYM).first<{ timezone: string }>();
  const { results } = await db
    .prepare(
      `SELECT a.id, a.effective_at AS at, a.climb_id, a.is_flash AS flash, CASE WHEN ${REPEAT_LIVE} THEN 0 ELSE a.is_repeat END AS repeat, c.grade_numeric AS grade, g.slug AS slug, g.timezone AS tz, w.name AS wall
       FROM ascents a JOIN climbs c ON c.id = a.climb_id JOIN walls w ON w.id = a.wall_id JOIN gyms g ON g.id = a.gym_id
       WHERE a.user_id = ? AND ${NOT_VOID} AND a.effective_at <= ?
       ORDER BY a.effective_at, a.id`,
    )
    .bind(player.id, now)
    .all<Row>();

  const rows: ProgressRow[] = [];
  // Every wall the player has sent on, once each, from the same rows as the all-time numbers (spray walls are not named structures and stay out).
  const walls = new Map<string, { gym: GymSlug; wall: string }>();
  for (const r of results) {
    if (!isGymSlug(r.slug)) continue;
    walls.set(`${r.slug}\u0000${r.wall}`, { gym: r.slug, wall: r.wall });
    rows.push({ id: r.id, at: r.at, climbId: r.climb_id, flash: r.flash === 1, repeat: r.repeat === 1, grade: r.grade, slug: r.slug, tz: r.tz });
  }
  // S5: spray sends, one per problem in the pyramid, merged in time order.
  rows.push(...(await sprayProgressRows(db, player.id, now)));
  rows.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  // K24: climbs imported from a CSV feed the pyramid and nothing else.
  const { results: imported } = await db
    .prepare('SELECT at, grade_numeric AS grade, flash FROM imported_sends WHERE user_id = ? AND at <= ?')
    .bind(player.id, now)
    .all<{ at: number; grade: number; flash: number }>();
  const progress = progressOf(rows, now, home?.timezone ?? FALLBACK_TZ, imported.map((r) => ({ at: r.at, grade: r.grade, flash: r.flash === 1 })));
  return c.json({ ...progress, wallsSent: [...walls.values()] } satisfies Progress);
});
