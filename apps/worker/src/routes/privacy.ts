// POST /api/me/privacy: private mode. With showName off, strangers see "A climber"; the player and their crew still see the name.
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import type { Env } from '../index';
import { forgetEverywhere } from '../names';

export const privacyRoutes = new Hono<{ Bindings: Env }>();

privacyRoutes.post('/privacy', async (c) => {
  const u = await requirePlayer(c);
  const body = (await c.req.json().catch(() => null)) as { showName?: unknown } | null;
  if (typeof body?.showName !== 'boolean') return c.json({ error: 'invalid', field: 'showName' }, 400);
  await c.env.DB.prepare('UPDATE players SET show_name = ? WHERE id = ?').bind(body.showName ? 1 : 0, u.id).run();
  await forgetEverywhere(c.env, [u.id]);
  return c.json({ ok: true });
});
