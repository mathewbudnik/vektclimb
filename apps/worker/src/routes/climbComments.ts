// K8: comments on a climb. GET /api/climbs/:id/comments (newest first, keyset paging, the viewer's filters applied in SQL),
// POST /api/climbs/:id/comments, DELETE /api/climb-comments/:id (a soft delete by the author).
// Top-level comments only: `parent_id` is reserved for replies and nothing here reads or writes it.
import { CLIMB_COMMENTS_PAGE, COMMENT_MAX, CommentBodySchema, textProblem, type ClimbComment } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import { guardCommentPost } from '../comments';
import { feedContext } from '../feed/visible';
import { feedPeople, fillGrades, quietFor } from '../feed/person';
import type { Env } from '../index';

const HOUR_MS = 3_600_000;
/** Climb comments one climber may post in any rolling hour (deleted ones count). */
export const CLIMB_COMMENTS_PER_HOUR = 20;

const NO_STORE = 'private, no-store';
const notFound = (error: string) => Response.json({ error }, { status: 404, headers: { 'Cache-Control': NO_STORE } });

/** The comments the viewer may see on a climb: ?1 climb, ?2 viewer. Blocks both ways, gone authors, holds and the viewer's own reports are all out here, so pages stay full. */
const VISIBLE = `FROM climb_comments k JOIN players p ON p.id = k.author_id
  WHERE k.climb_id = ?1 AND k.parent_id IS NULL AND k.deleted_at IS NULL
    AND p.deleted_at IS NULL AND p.is_character = 0
    AND k.author_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?2 UNION SELECT blocker_id FROM blocks WHERE blocked_id = ?2)
    AND (k.author_id = ?2 OR NOT EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'climb_comment' AND h.target_id = k.id AND h.resolved_at IS NULL))
    AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = ?2 AND r.target_type = 'climb_comment' AND r.target_id = k.id)`;

type Row = { id: string; author_id: string; body: string; created_at: number };

/** "<created_at>:<id>", or null when it is not that. */
function parseCursor(raw: string): { at: number; id: string } | null {
  const m = /^(\d{1,16}):(.+)$/.exec(raw);
  return m ? { at: Number(m[1]), id: m[2]! } : null;
}

export const climbCommentRoutes = new Hono<{ Bindings: Env }>();

climbCommentRoutes.get('/:id/comments', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', NO_STORE);
  c.header('Vary', 'Cookie');
  const db = c.env.DB;
  const climbId = c.req.param('id');
  const raw = c.req.query('cursor');
  const cursor = raw === undefined ? null : parseCursor(raw);
  if (raw !== undefined && !cursor) return c.json({ error: 'invalid' }, 400);
  if (!(await db.prepare('SELECT 1 AS x FROM climbs WHERE id = ?').bind(climbId).first())) return c.json({ error: 'climb_not_found' }, 404);

  const [{ results }, count] = await Promise.all([
    db
      .prepare(
        `SELECT k.id, k.author_id, k.body, k.created_at ${VISIBLE}
         ${cursor ? 'AND (k.created_at < ?3 OR (k.created_at = ?3 AND k.id < ?4))' : ''}
         ORDER BY k.created_at DESC, k.id DESC LIMIT ${CLIMB_COMMENTS_PAGE + 1}`,
      )
      .bind(climbId, player.id, ...(cursor ? [cursor.at, cursor.id] : []))
      .all<Row>(),
    db.prepare(`SELECT count(*) AS n ${VISIBLE}`).bind(climbId, player.id).first<{ n: number }>(),
  ]);
  const more = results.length > CLIMB_COMMENTS_PAGE;
  const rows = more ? results.slice(0, CLIMB_COMMENTS_PAGE) : results;
  const last = rows[rows.length - 1];

  const items: ClimbComment[] = [];
  if (rows.length > 0) {
    const now = Date.now();
    const ctx = await feedContext(db, player.id, 'following');
    const { people, hidden, closed } = await feedPeople(db, ctx, rows.map((r) => r.author_id));
    await fillGrades(db, player.id, [...new Map(rows.map((r) => [r.author_id, people.get(r.author_id)!])).values()], quietFor(ctx, hidden, closed), now);
    for (const r of rows) items.push({ id: r.id, author: people.get(r.author_id)!, body: r.body, at: r.created_at, own: r.author_id === player.id });
  }
  return c.json({ items, total: count?.n ?? 0, nextCursor: more && last ? `${last.created_at}:${last.id}` : null });
});

climbCommentRoutes.post('/:id/comments', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', NO_STORE);
  const parsed = CommentBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success || textProblem('comment', parsed.data.body) !== null) return c.json({ error: 'invalid', field: 'body', max: COMMENT_MAX }, 400);
  const refused = await guardCommentPost(c, player.id, parsed.data.body);
  if (refused) return refused;
  const db = c.env.DB;
  const climbId = c.req.param('id');
  const body = parsed.data.body;
  // A retry whose answer was lost: the stored comment again, before the climb or the hourly count is looked at.
  const replayOf = async (r: { author_id: string; climb_id: string; body: string; created_at: number; deleted_at: number | null }) => {
    if (r.author_id !== player.id || r.climb_id !== climbId || r.body !== body || r.deleted_at !== null) return c.json({ error: 'duplicate_id' }, 409);
    const { people, hidden } = await feedPeople(db, await feedContext(db, player.id, 'following'), [player.id]);
    const author = people.get(player.id)!;
    await fillGrades(db, player.id, [author], hidden, Date.now());
    return c.json({ id: parsed.data.id!, author, body, at: r.created_at, own: true } satisfies ClimbComment, 200);
  };
  const byId = () =>
    db.prepare('SELECT author_id, climb_id, body, created_at, deleted_at FROM climb_comments WHERE id = ?').bind(parsed.data.id).first<{ author_id: string; climb_id: string; body: string; created_at: number; deleted_at: number | null }>();
  if (parsed.data.id) {
    const had = await byId();
    if (had) return replayOf(had);
  }
  const climb = await db
    .prepare("SELECT (s.status != 'archived' AND c.removed_at IS NULL) AS live FROM climbs c JOIN sets s ON s.id = c.set_id WHERE c.id = ?")
    .bind(climbId)
    .first<{ live: number }>();
  if (!climb) return c.json({ error: 'climb_not_found' }, 404);
  if (climb.live !== 1) return c.json({ error: 'climb_retired' }, 409);

  // The hourly count and the insert are one statement, so parallel posts can't slip past the limit.
  const id = parsed.data.id ?? crypto.randomUUID();
  const now = Date.now();
  let r: D1Result;
  try {
    r = await db
      .prepare(
        `INSERT INTO climb_comments (id, climb_id, author_id, parent_id, body, created_at)
         SELECT ?1, ?2, ?3, NULL, ?4, ?5
         WHERE (SELECT count(*) FROM climb_comments WHERE author_id = ?3 AND created_at > ?6) < ?7`,
      )
      .bind(id, climbId, player.id, parsed.data.body, now, now - HOUR_MS, CLIMB_COMMENTS_PER_HOUR)
      .run();
  } catch (e) {
    // the same id landed in between (two retries at once)
    const won = parsed.data.id && /UNIQUE/i.test(`${String(e)} ${String((e as { cause?: unknown }).cause ?? '')}`) ? await byId() : null;
    if (won) return replayOf(won);
    throw e;
  }
  if (r.meta.changes === 0) return c.json({ error: 'rate_limited' }, 429);

  const ctx = await feedContext(db, player.id, 'following');
  const { people, hidden } = await feedPeople(db, ctx, [player.id]);
  const author = people.get(player.id)!;
  await fillGrades(db, player.id, [author], hidden, now);
  const comment: ClimbComment = { id, author, body: parsed.data.body, at: now, own: true };
  return c.json(comment, 201);
});

export const climbCommentDeleteRoutes = new Hono<{ Bindings: Env }>();

climbCommentDeleteRoutes.delete('/:id', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', NO_STORE);
  // Wipe the body so nothing is left to export or leak; the row stays for the hourly count. To anyone but the author it does not exist.
  const r = await c.env.DB
    .prepare("UPDATE climb_comments SET deleted_at = ?, body = '' WHERE id = ? AND author_id = ? AND deleted_at IS NULL")
    .bind(Date.now(), c.req.param('id'), player.id)
    .run();
  if (r.meta.changes === 0) return notFound('not_found');
  return c.body(null, 204);
});
