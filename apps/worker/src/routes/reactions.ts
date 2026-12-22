// POST /api/reactions: a one-tap reaction on a crewmate's send, Set Banner or a named FA (spec §4.4).
// Toggles: the same call twice puts it back. Reactions count toward nothing.
import { ReactionSchema } from '@vekt/shared';
import { Hono } from 'hono';
import { takeAct } from '../act';
import { requirePlayer } from '../auth';
import { blockedWith } from '../blocks';
import type { Env } from '../index';

export const reactionRoutes = new Hono<{ Bindings: Env }>();

const OWNER_SQL = {
  ascent: 'SELECT user_id FROM ascents WHERE id = ? AND NOT EXISTS (SELECT 1 FROM ascent_voids v WHERE v.ascent_id = ascents.id)',
  banner: 'SELECT user_id FROM banners WHERE id = ?',
  // An FA name is public once it is given.
  fa: 'SELECT fa_user_id AS user_id FROM climbs WHERE id = ? AND fa_name IS NOT NULL AND fa_user_id IS NOT NULL',
} as const;

reactionRoutes.post('/', async (c) => {
  const player = await requirePlayer(c);
  const parsed = ReactionSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: String(parsed.error.issues[0]?.path.join('.') || 'body') }, 400);
  const { targetType, targetId, kind } = parsed.data;
  const db = c.env.DB;
  c.header('Cache-Control', 'no-store');
  if (!(await takeAct(db, player.id, 'reaction', Date.now()))) return c.json({ error: 'rate_limited' }, 429);

  const owner = await db.prepare(OWNER_SQL[targetType]).bind(targetId).first<{ user_id: string }>();
  if (!owner) return c.json({ error: 'target_not_found' }, 404);
  if (owner.user_id === player.id) return c.json({ error: 'own_target' }, 400);
  if (targetType !== 'fa') {
    // Sends and banners are for the crew: anyone else gets the same 404 as a missing target.
    const mate = await db
      .prepare('SELECT 1 AS ok FROM crew_members a JOIN crew_members b ON a.crew_id = b.crew_id WHERE a.user_id = ? AND b.user_id = ?')
      .bind(player.id, owner.user_id)
      .first();
    if (!mate) return c.json({ error: 'target_not_found' }, 404);
  }
  // A block is never told: it reads exactly like a missing target.
  if ((await blockedWith(db, player.id)).has(owner.user_id)) return c.json({ error: 'target_not_found' }, 404);

  const removed = await db
    .prepare('DELETE FROM reactions WHERE user_id = ? AND target_type = ? AND target_id = ? AND kind = ?')
    .bind(player.id, targetType, targetId, kind)
    .run();
  if (removed.meta.changes > 0) return c.json({ on: false });
  await db
    .prepare('INSERT OR IGNORE INTO reactions (id, user_id, target_type, target_id, kind, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), player.id, targetType, targetId, kind, Date.now())
    .run();
  return c.json({ on: true });
});
