// K11: custom lists. /api/me/lists (your lists), /api/lists (one list: read, write, its climbs).
// Who may read a list is decided in one place, `openList`. Every refusal is the same 404, so nobody can tell a private list from an unknown id.
import {
  gradeLabelOf, isGymSlug, ListPatchSchema, LIST_ITEMS_MAX, LIST_NAME_MAX, LISTS_MAX, NewListSchema, pieceName,
  type ListItem, type ListPage, type MyList, type WallKind,
} from '@vekt/shared';
import { Hono, type Context } from 'hono';
import { refuseIfSuspended, requirePlayer } from '../auth';
import { accountOpenSql } from '../feed/audience';
import { inChunks, HIDDEN_NAME, marks, namesSeenBy } from '../names';
import { isClean, mixesScripts } from '../moderation';
import { WALL_NAME_SQL } from '../setter/admin';
import { hiddenGradeSets } from '../setter/climberView';
import type { Env } from '../index';
import { REAL_SEND } from './climb';

const HOUR_MS = 3_600_000;
/** Lists one climber may create in any rolling hour (deleted ones count). */
export const LIST_CREATES_PER_HOUR = 10;

const NO_STORE = 'private, no-store';
const notFound = () => Response.json({ error: 'not_found' }, { status: 404, headers: { 'Cache-Control': NO_STORE } });

type C = Context<{ Bindings: Env }>;
type Opened = { id: string; ownerId: string; name: string; isPublic: boolean; updatedAt: number; own: boolean };

/**
 * The list when the viewer may read it, else null. The owner always may; anyone else only when it is public and nothing refuses
 * them. A private account's lists open to its crew and people who followed it before only.
 */
export async function openList(db: D1Database, viewerId: string, listId: string, now: number): Promise<Opened | null> {
  const r = await db
    .prepare(
      `SELECT l.id, l.owner_id, l.name, l.is_public, l.updated_at
       FROM lists l JOIN players p ON p.id = l.owner_id
       WHERE l.id = ?1 AND l.deleted_at IS NULL AND (
         l.owner_id = ?2 OR (
           l.is_public = 1 AND p.deleted_at IS NULL AND p.is_character = 0
           AND (p.suspended_until IS NULL OR p.suspended_until <= ?3) AND ${accountOpenSql('p', '?2')}
           AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id = ?2 AND b.blocked_id = l.owner_id) OR (b.blocker_id = l.owner_id AND b.blocked_id = ?2))
           AND NOT EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'list' AND h.target_id = l.id AND h.resolved_at IS NULL)
           AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = ?2 AND r.target_type = 'list' AND r.target_id = l.id)))`,
    )
    .bind(listId, viewerId, now)
    .first<{ id: string; owner_id: string; name: string; is_public: number; updated_at: number }>();
  if (!r) return null;
  return { id: r.id, ownerId: r.owner_id, name: r.name, isPublic: r.is_public === 1, updatedAt: r.updated_at, own: r.owner_id === viewerId };
}

/** Writes call this first: a list that is not yours, or not there, is the 404 before anything else is checked. */
async function ownedList(db: D1Database, viewerId: string, listId: string): Promise<boolean> {
  const r = await db.prepare('SELECT id FROM lists WHERE id = ? AND owner_id = ? AND deleted_at IS NULL').bind(listId, viewerId).first();
  return r != null;
}

/** 400 naming the first failing field (`name` or `public`). */
const invalid = (c: C, e: { issues: { path: PropertyKey[] }[] }) =>
  c.json({ error: 'invalid', field: e.issues[0]?.path[0] === 'public' ? 'public' : 'name', max: LIST_NAME_MAX }, 400);

const countOf = async (db: D1Database, listId: string) =>
  (await db.prepare('SELECT count(*) AS n FROM list_items WHERE list_id = ?').bind(listId).first<{ n: number }>())?.n ?? 0;

/** Create and rename: the word filter, in comment mode, plus the homoglyph check. The refusal names no word. */
const nameRefused = (c: C, name: string) => (!isClean(name, 'comment') || mixesScripts(name) ? c.json({ error: 'name_not_allowed' }, 400) : null);

type MineRow = { id: string; name: string; is_public: number; updated_at: number; n: number; has?: number };

export const myListRoutes = new Hono<{ Bindings: Env }>();

myListRoutes.get('/', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', NO_STORE);
  const climb = c.req.query('climb');
  const { results } = await c.env.DB
    .prepare(
      `SELECT l.id, l.name, l.is_public, l.updated_at, (SELECT count(*) FROM list_items i WHERE i.list_id = l.id) AS n
              ${climb ? ', EXISTS (SELECT 1 FROM list_items i WHERE i.list_id = l.id AND i.climb_id = ?2) AS has' : ''}
       FROM lists l WHERE l.owner_id = ?1 AND l.deleted_at IS NULL ORDER BY l.updated_at DESC, l.id`,
    )
    .bind(player.id, ...(climb ? [climb] : []))
    .all<MineRow>();
  const lists: MyList[] = results.map((r) => ({
    id: r.id, name: r.name, public: r.is_public === 1, count: r.n, updatedAt: r.updated_at, ...(climb ? { has: r.has === 1 } : {}),
  }));
  return c.json({ lists });
});

export const listRoutes = new Hono<{ Bindings: Env }>();

listRoutes.post('/', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', NO_STORE);
  await refuseIfSuspended(c, player.id);
  const parsed = NewListSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return invalid(c, parsed.error);
  const refused = nameRefused(c, parsed.data.name);
  if (refused) return refused;
  const db = c.env.DB;
  const id = crypto.randomUUID();
  const now = Date.now();
  // Both caps and the insert are one statement, so parallel creates can't slip past them.
  const r = await db
    .prepare(
      `INSERT INTO lists (id, owner_id, name, is_public, created_at, updated_at)
       SELECT ?1, ?2, ?3, ?4, ?5, ?5
       WHERE (SELECT count(*) FROM lists WHERE owner_id = ?2 AND deleted_at IS NULL) < ?6
         AND (SELECT count(*) FROM lists WHERE owner_id = ?2 AND created_at > ?7) < ?8`,
    )
    .bind(id, player.id, parsed.data.name, parsed.data.public ? 1 : 0, now, LISTS_MAX, now - HOUR_MS, LIST_CREATES_PER_HOUR)
    .run();
  if (r.meta.changes === 0) {
    const live = await db.prepare('SELECT count(*) AS n FROM lists WHERE owner_id = ? AND deleted_at IS NULL').bind(player.id).first<{ n: number }>();
    if ((live?.n ?? 0) >= LISTS_MAX) return c.json({ error: 'lists_full', max: LISTS_MAX }, 409);
    return c.json({ error: 'rate_limited' }, 429);
  }
  const made: MyList = { id, name: parsed.data.name, public: parsed.data.public, count: 0, updatedAt: now };
  return c.json(made, 201);
});

type ItemRow = {
  climb_id: string; added_at: number; grade_label: string; hold_color: string; hold_color2: string | null; set_started_at: number;
  live: number; wall_id: string; wall_name: string; wall_kind: string | null; gym_id: string; gym_slug: string;
};

listRoutes.get('/:id', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', NO_STORE);
  const db = c.env.DB;
  const now = Date.now();
  const list = await openList(db, player.id, c.req.param('id'), now);
  if (!list) return notFound();

  const shown = (await namesSeenBy(db, player.id, [list.ownerId])).get(list.ownerId) ?? HIDDEN_NAME;
  const owner = { id: !list.own && shown === HIDDEN_NAME ? null : list.ownerId, name: shown };

  const { results: rows } = await db
    .prepare(
      `SELECT i.climb_id, i.added_at, c.grade_label, c.hold_color, c.hold_color2, s.started_at AS set_started_at,
              (s.status != 'archived' AND c.removed_at IS NULL) AS live, w.id AS wall_id, ${WALL_NAME_SQL} AS wall_name,
              coalesce(sw.kind, w.kind) AS wall_kind, g.id AS gym_id, g.slug AS gym_slug
       FROM list_items i JOIN climbs c ON c.id = i.climb_id JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
       JOIN gyms g ON g.id = w.gym_id LEFT JOIN setter_walls sw ON sw.wall_id = w.id
       WHERE i.list_id = ? ORDER BY i.added_at, i.climb_id`,
    )
    .bind(list.id)
    .all<ItemRow>();

  const gyms = [...new Set(rows.map((r) => r.gym_id))];
  const hiders = new Map(await Promise.all(gyms.map(async (g) => [g, await hiddenGradeSets(db, g, now)] as const)));
  // The viewer's own sends. REAL_SEND carries NOT_VOID and REPEAT_LIVE, so a deleted or held send is not one.
  const sentRows = await inChunks(rows.map((r) => r.climb_id), async (chunk) => {
    const { results } = await db
      .prepare(`SELECT DISTINCT a.climb_id FROM ascents a WHERE a.user_id = ? AND a.climb_id IN (${marks(chunk.length)}) AND ${REAL_SEND}`)
      .bind(player.id, ...chunk, now)
      .all<{ climb_id: string }>();
    return results;
  });
  const sent = new Set(sentRows.map((r) => r.climb_id));

  const items: ListItem[] = rows.map((r) => {
    const kind: WallKind = r.wall_kind === 'rope' ? 'rope' : 'boulder';
    const hidden = hiders.get(r.gym_id)?.(r.set_started_at, kind) ?? false;
    return {
      climbId: r.climb_id, gymSlug: r.gym_slug, wallId: r.wall_id,
      wallName: isGymSlug(r.gym_slug) ? pieceName(r.gym_slug, r.wall_name) : r.wall_name,
      grade: hidden ? gradeLabelOf(null, kind) : r.grade_label, kind, holdColor: r.hold_color, holdColor2: r.hold_color2,
      live: r.live === 1, youSent: sent.has(r.climb_id), addedAt: r.added_at,
    };
  });
  const page: ListPage = { id: list.id, name: list.name, public: list.isPublic, own: list.own, owner, items, updatedAt: list.updatedAt };
  return c.json(page);
});

listRoutes.patch('/:id', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', NO_STORE);
  const db = c.env.DB;
  const id = c.req.param('id');
  if (!(await ownedList(db, player.id, id))) return notFound();
  await refuseIfSuspended(c, player.id);
  const parsed = ListPatchSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return invalid(c, parsed.error);
  const { name, public: isPublic } = parsed.data;
  if (name !== undefined) {
    const refused = nameRefused(c, name);
    if (refused) return refused;
  }
  const now = Date.now();
  const upd = await db
    .prepare('UPDATE lists SET name = coalesce(?, name), is_public = coalesce(?, is_public), updated_at = ? WHERE id = ? AND owner_id = ? AND deleted_at IS NULL')
    .bind(name ?? null, isPublic === undefined ? null : isPublic ? 1 : 0, now, id, player.id)
    .run();
  if (upd.meta.changes === 0) return notFound(); // deleted between the ownership check and the write
  const [row, count] = await Promise.all([
    db.prepare('SELECT name, is_public FROM lists WHERE id = ?').bind(id).first<{ name: string; is_public: number }>(),
    countOf(db, id),
  ]);
  const out: MyList = { id, name: row?.name ?? '', public: row?.is_public === 1, count, updatedAt: now };
  return c.json(out);
});

listRoutes.delete('/:id', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', NO_STORE);
  const db = c.env.DB;
  const id = c.req.param('id');
  if (!(await ownedList(db, player.id, id))) return notFound();
  const now = Date.now();
  // The row stays (name wiped) for the hourly create count; its climbs go.
  await db.batch([
    db.prepare('DELETE FROM list_items WHERE list_id = ?').bind(id),
    db
      .prepare("UPDATE lists SET deleted_at = ?, name = '', is_public = 0, updated_at = ? WHERE id = ? AND owner_id = ? AND deleted_at IS NULL")
      .bind(now, now, id, player.id),
  ]);
  return c.body(null, 204);
});

listRoutes.put('/:id/climbs/:climbId', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', NO_STORE);
  const db = c.env.DB;
  const id = c.req.param('id');
  const climbId = c.req.param('climbId');
  if (!(await ownedList(db, player.id, id))) return notFound();
  const has = () => db.prepare('SELECT 1 AS x FROM list_items WHERE list_id = ? AND climb_id = ?').bind(id, climbId).first();
  if (await has()) return c.json({ added: false, count: await countOf(db, id) });

  const climb = await db
    .prepare("SELECT (s.status != 'archived' AND c.removed_at IS NULL) AS live FROM climbs c JOIN sets s ON s.id = c.set_id WHERE c.id = ?")
    .bind(climbId)
    .first<{ live: number }>();
  if (!climb) return c.json({ error: 'climb_not_found' }, 404);
  if (climb.live !== 1) return c.json({ error: 'climb_retired' }, 409);

  const now = Date.now();
  const r = await db
    .prepare(
      `INSERT INTO list_items (list_id, climb_id, added_at) SELECT ?1, ?2, ?3
       WHERE (SELECT count(*) FROM list_items WHERE list_id = ?1) < ?4
         AND EXISTS (SELECT 1 FROM lists WHERE id = ?1 AND deleted_at IS NULL) ON CONFLICT DO NOTHING`,
    )
    .bind(id, climbId, now, LIST_ITEMS_MAX)
    .run();
  if (r.meta.changes === 0) {
    // A parallel add of the same climb won, or the list is full.
    if (await has()) return c.json({ added: false, count: await countOf(db, id) });
    if (!(await ownedList(db, player.id, id))) return notFound(); // deleted since the check
    return c.json({ error: 'list_full', max: LIST_ITEMS_MAX }, 409);
  }
  await db.prepare('UPDATE lists SET updated_at = ? WHERE id = ? AND deleted_at IS NULL').bind(now, id).run();
  return c.json({ added: true, count: await countOf(db, id) });
});

listRoutes.delete('/:id/climbs/:climbId', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', NO_STORE);
  const db = c.env.DB;
  const id = c.req.param('id');
  if (!(await ownedList(db, player.id, id))) return notFound();
  const r = await db.prepare('DELETE FROM list_items WHERE list_id = ? AND climb_id = ?').bind(id, c.req.param('climbId')).run();
  if (r.meta.changes > 0) await db.prepare('UPDATE lists SET updated_at = ? WHERE id = ? AND deleted_at IS NULL').bind(Date.now(), id).run();
  return c.body(null, 204);
});
