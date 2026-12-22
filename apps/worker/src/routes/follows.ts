// /api/follows and /api/me/following: follow, unfollow and list (the Feed). Every refusal is the same 404.
import { Hono } from 'hono';
import { takeAct } from '../act';
import { requirePlayer } from '../auth';
import { canFollow } from '../feed/audience';
import { feedPeople, fillGrades, relationsOf } from '../feed/person';
import type { Env } from '../index';

const NOT_FOUND = { error: 'not_found' };

export const followRoutes = new Hono<{ Bindings: Env }>();

followRoutes.post('/:playerId', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'no-store');
  const target = c.req.param('playerId');
  if (!(await takeAct(c.env.DB, player.id, 'follow', Date.now()))) return c.json({ error: 'rate_limited' }, 429);
  if (!(await canFollow(c.env.DB, player.id, target))) return c.json(NOT_FOUND, 404);
  await c.env.DB.prepare('INSERT OR IGNORE INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, ?)').bind(player.id, target, Date.now()).run();
  return c.json({ ok: true });
});

followRoutes.delete('/:playerId', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'no-store');
  await c.env.DB.prepare('DELETE FROM follows WHERE follower_id = ? AND followee_id = ?').bind(player.id, c.req.param('playerId')).run();
  return c.json({ ok: true });
});

export const followingRoutes = new Hono<{ Bindings: Env }>();

followingRoutes.get('/', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'private, no-store');
  const db = c.env.DB;
  const { results } = await db
    .prepare(
      `SELECT f.followee_id AS id FROM follows f JOIN players p ON p.id = f.followee_id
       WHERE f.follower_id = ? AND p.deleted_at IS NULL AND p.is_character = 0 ORDER BY f.created_at, f.followee_id`,
    )
    .bind(player.id)
    .all<{ id: string }>();
  const rel = await relationsOf(db, player.id);
  const ids = results.map((r) => r.id).filter((id) => !rel.blocked.has(id));
  const { people: byId, hidden } = await feedPeople(db, rel, ids);
  const people = ids.map((id) => byId.get(id)!);
  await fillGrades(db, player.id, people, hidden, Date.now());
  return c.json({ people });
});
