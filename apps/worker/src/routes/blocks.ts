// /api/blocks: block, unblock and list (C1 safety). A block hides two players' sends and reactions from
// each other and stops reactions and crew joins between them. Walls, boards and podiums never read it.
import { Hono } from 'hono';
import { isCharacterId } from '@vekt/shared';
import * as z from 'zod';
import { takeAct } from '../act';
import { requirePlayer } from '../auth';
import type { Env } from '../index';
import { namesSeenBy } from '../names';

const BlockSchema = z.object({ userId: z.string().min(1).max(64) });

export const blockRoutes = new Hono<{ Bindings: Env }>();

blockRoutes.get('/', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'private, no-store');
  const { results } = await c.env.DB.prepare('SELECT blocked_id FROM blocks WHERE blocker_id = ? ORDER BY created_at, blocked_id')
    .bind(player.id)
    .all<{ blocked_id: string }>();
  // Named as you'd see them anywhere else: a crewmate by name, a private, held or deleted stranger as A climber.
  const names = await namesSeenBy(c.env.DB, player.id, results.map((r) => r.blocked_id));
  return c.json({ blocked: results.map((r) => ({ userId: r.blocked_id, displayName: names.get(r.blocked_id)! })) });
});

blockRoutes.post('/', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'no-store');
  const parsed = BlockSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: 'userId' }, 400);
  const { userId } = parsed.data;
  if (userId === player.id) return c.json({ error: 'self' }, 400);
  if (isCharacterId(userId)) return c.json({ error: 'invalid', field: 'userId' }, 400); // a game character is no one to block
  const db = c.env.DB;
  if (!(await takeAct(db, player.id, 'block', Date.now()))) return c.json({ error: 'rate_limited' }, 429);
  if (!(await db.prepare('SELECT 1 AS x FROM players WHERE id = ?').bind(userId).first())) return c.json({ error: 'not_found' }, 404);
  await db.batch([
    db.prepare('INSERT OR IGNORE INTO blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)').bind(player.id, userId, Date.now()),
    // A block ends any follow, both ways.
    db.prepare('DELETE FROM follows WHERE (follower_id = ?1 AND followee_id = ?2) OR (follower_id = ?2 AND followee_id = ?1)').bind(player.id, userId),
  ]);
  return c.json({ ok: true });
});

blockRoutes.delete('/:userId', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'no-store');
  await c.env.DB.prepare('DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?').bind(player.id, c.req.param('userId')).run();
  return c.json({ ok: true });
});
