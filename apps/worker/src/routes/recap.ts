// The player's own recap cards (spec §4.4, §5.7). Cards are SVGs in the BLOBS KV namespace.
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import type { Env } from '../index';

export const recapRoutes = new Hono<{ Bindings: Env }>();

/** The banked sets this player has a card for, newest first. */
recapRoutes.get('/', async (c) => {
  const player = await requirePlayer(c);
  const { results } = await c.env.DB
    .prepare(
      `SELECT DISTINCT s.id AS set_id, s.wall_id, s.ended_at FROM banners b JOIN sets s ON s.id = b.set_id
       WHERE b.user_id = ? ORDER BY s.ended_at DESC`,
    )
    .bind(player.id)
    .all<{ set_id: string; wall_id: string; ended_at: number }>();
  c.header('Cache-Control', 'private, no-store');
  return c.json({ recaps: results.map((r) => ({ setId: r.set_id, wallId: r.wall_id, endedAt: r.ended_at })) });
});

recapRoutes.get('/:setId', async (c) => {
  const player = await requirePlayer(c);
  const setId = c.req.param('setId');
  if (!/^[\w-]{1,64}$/.test(setId)) return c.json({ error: 'not_found' }, 404);
  const svg = await c.env.BLOBS.get(`recap/${setId}/${player.id}.svg`);
  if (svg === null) return c.json({ error: 'not_found' }, 404);
  return new Response(svg, {
    headers: { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'private, max-age=3600' },
  });
});
