// GET /api/me/sent?gym=<slug>: the ids of the climbs still on that gym's walls that the player has sent at least
// once, and which of those they flashed. The map takes them off its "left to send" chips. Derived at read time; nothing stored.
import { DEFAULT_GYM, isGymSlug, type Sent } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import type { Env } from '../index';
import { NOT_VOID } from '../voids';

export const sentRoutes = new Hono<{ Bindings: Env }>();

sentRoutes.get('/', async (c) => {
  const player = await requirePlayer(c);
  const slug = c.req.query('gym') ?? DEFAULT_GYM;
  if (!isGymSlug(slug)) return c.json({ error: 'gym_not_found' }, 404);
  c.header('Cache-Control', 'private, no-store');
  // The same climbs the gym payload lists: on a set that is not archived, and not taken down.
  const { results } = await c.env.DB.prepare(
    `SELECT a.climb_id AS id, max(a.is_flash) AS flash
     FROM ascents a JOIN climbs c ON c.id = a.climb_id JOIN sets s ON s.id = c.set_id JOIN gyms g ON g.id = a.gym_id
     WHERE a.user_id = ? AND g.slug = ? AND ${NOT_VOID} AND s.status != 'archived' AND c.removed_at IS NULL
     GROUP BY a.climb_id ORDER BY a.climb_id`,
  )
    .bind(player.id, slug)
    .all<{ id: string; flash: number }>();
  return c.json({ climbIds: results.map((r) => r.id), flashedIds: results.filter((r) => r.flash === 1).map((r) => r.id) } satisfies Sent);
});
