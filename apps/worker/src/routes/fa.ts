// POST /api/fa-name: the first ascent of a Feature earns the right to name it (spec §5.6).
import { FaNameSchema } from '@vekt/shared';
import { Hono } from 'hono';
import { refuseIfSuspended, requirePlayer } from '../auth';
import type { Env } from '../index';
import { isClean } from '../moderation';
import { forgetGymMap } from '../gymMapCache';

export const faRoutes = new Hono<{ Bindings: Env }>();

faRoutes.post('/', async (c) => {
  const player = await requirePlayer(c);
  const parsed = FaNameSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: String(parsed.error.issues[0]?.path.join('.') || 'body') }, 400);
  const { climbId, name } = parsed.data;
  const db = c.env.DB;
  await refuseIfSuspended(c, player.id);

  // Only a Feature of a live set can be named; the name lasts until NEW SET.
  const climb = await db
    .prepare(
      `SELECT c.id, c.is_feature, g.slug AS gym_slug FROM climbs c JOIN sets s ON s.id = c.set_id
       JOIN walls w ON w.id = s.wall_id JOIN gyms g ON g.id = w.gym_id
       WHERE c.id = ? AND s.status != 'archived' AND s.ended_at IS NULL`,
    )
    .bind(climbId)
    .first<{ id: string; is_feature: number; gym_slug: string }>();
  if (!climb) return c.json({ error: 'climb_not_found' }, 404);

  // FA rights: the first counting VEKT send of the climb (Kaya imports carry no time or location).
  const first = await db
    .prepare(
      `SELECT user_id, effective_at FROM ascents
       WHERE climb_id = ? AND source = 'vekt' AND counts_for_territory = 1
       ORDER BY effective_at, logged_at, id LIMIT 1`,
    )
    .bind(climbId)
    .first<{ user_id: string; effective_at: number }>();
  if (climb.is_feature !== 1 || !first || first.user_id !== player.id) return c.json({ error: 'not_fa_holder' }, 403);

  // Never say which word matched.
  if (!isClean(name)) return c.json({ error: 'name_not_allowed' }, 400);

  await db
    .prepare('UPDATE climbs SET fa_user_id = ?, fa_name = ?, fa_at = ? WHERE id = ?')
    .bind(player.id, name, first.effective_at, climbId)
    .run();
  await forgetGymMap(c.env, climb.gym_slug); // the namer's map shows it at once
  return c.json({ climbId, name });
});
