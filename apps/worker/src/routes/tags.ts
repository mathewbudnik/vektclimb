// PUT /api/climbs/:id/tag and GET /api/me/tags: a climber tags a climb they sent with a terrain, hold and
// movement skill. Whole-row writes, last one wins, no XP.
import { DNA_SKILLS, MAX_TAG_CLIMBS, NoteBodySchema, TagBodySchema, skillOf, type ClimbTag, type MyTags, type SkillsByStrand, type StyleId } from '@vekt/shared';
import { Hono } from 'hono';
import { refuseIfSuspended, requirePlayer } from '../auth';
import type { Env } from '../index';
import { NOT_VOID } from '../voids';

const SLOTS = [
  ['terrain', 'terrain'],
  ['hold', 'holds'],
  ['movement', 'movement'],
] as const;

type TagRow = { user_id: string; climb_id: string; terrain: string | null; hold: string | null; movement: string | null };

const empty = (): SkillsByStrand => ({ terrain: [], hold: [], movement: [] });

/** Skills ordered by how often they appear, ties broken by the order first seen. */
const byCount = (skills: string[]): StyleId[] => {
  const counts = new Map<string, number>();
  for (const s of skills) counts.set(s, (counts.get(s) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s as StyleId);
};

export const tagRoutes = new Hono<{ Bindings: Env }>();

tagRoutes.put('/:id/tag', async (c) => {
  const player = await requirePlayer(c);
  await refuseIfSuspended(c, player.id);
  const parsed = TagBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: String(parsed.error.issues[0]?.path.join('.') || 'body') }, 400);
  const tag: ClimbTag = parsed.data;
  const db = c.env.DB;
  c.header('Cache-Control', 'no-store');

  const climbId = c.req.param('id');
  const climb = await db.prepare('SELECT id FROM climbs WHERE id = ?').bind(climbId).first();
  if (!climb) return c.json({ error: 'climb_not_found' }, 404);
  const send = await db.prepare(`SELECT 1 AS x FROM ascents a WHERE a.user_id = ? AND a.climb_id = ? AND ${NOT_VOID} LIMIT 1`).bind(player.id, climbId).first();
  if (!send) return c.json({ error: 'no_send' }, 403);

  await db
    .prepare(
      `INSERT INTO climb_tags (user_id, climb_id, terrain, hold, movement, "at") VALUES (?1, ?2, ?3, ?4, ?5, ?6)
       ON CONFLICT (user_id, climb_id) DO UPDATE SET terrain = ?3, hold = ?4, movement = ?5, "at" = ?6`,
    )
    .bind(player.id, climbId, tag.terrain, tag.hold, tag.movement, Date.now())
    .run();
  return c.json({ ok: true });
});

export const tagsRoutes = new Hono<{ Bindings: Env }>();

// PUT /api/me/sends/:clientId/note: the climber's private note on one of their own sends. Empty clears it.
tagsRoutes.put('/sends/:clientId/note', async (c) => {
  const player = await requirePlayer(c);
  await refuseIfSuspended(c, player.id);
  const parsed = NoteBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: 'note' }, 400);
  c.header('Cache-Control', 'no-store');
  const r = await c.env.DB
    .prepare(
      `UPDATE ascents SET note = ? WHERE client_id = ? AND user_id = ?
       AND NOT EXISTS (SELECT 1 FROM ascent_voids v WHERE v.ascent_id = ascents.id)`,
    )
    .bind(parsed.data.note || null, c.req.param('clientId'), player.id)
    .run();
  if (r.meta.changes === 0) {
    // A deleted send keeps no note, and says so quietly: the climber's device may still hold a queued edit of it.
    const row = await c.env.DB.prepare('SELECT 1 AS x FROM ascents WHERE client_id = ? AND user_id = ?').bind(c.req.param('clientId'), player.id).first();
    if (!row) return c.json({ error: 'no_send' }, 404);
  }
  return c.json({ ok: true });
});

tagsRoutes.get('/tags', async (c) => {
  const player = await requirePlayer(c);
  const ids = [...new Set((c.req.query('climbs') ?? '').split(',').filter(Boolean))];
  if (ids.length > MAX_TAG_CLIMBS) return c.json({ error: 'invalid', field: 'climbs' }, 400);
  const db = c.env.DB;
  c.header('Cache-Control', 'no-store');

  const marks = ids.map(() => '?').join(',');
  const [others, locked, own] = await Promise.all([
    ids.length === 0
      ? { results: [] as TagRow[] }
      : db
          // A deleted player's tags no longer count, though their rows wait for the purge.
          .prepare(
            `SELECT t.user_id, t.climb_id, t.terrain, t.hold, t.movement FROM climb_tags t JOIN players p ON p.id = t.user_id
             WHERE t.user_id != ? AND p.deleted_at IS NULL AND t.climb_id IN (${marks})`,
          )
          .bind(player.id, ...ids)
          .all<TagRow>(),
    ids.length === 0
      ? { results: [] as { id: string; consensus_styles_json: string | null }[] }
      : db
          .prepare(`SELECT id, consensus_styles_json FROM climbs WHERE scout_locked_at IS NOT NULL AND id IN (${marks})`)
          .bind(...ids)
          .all<{ id: string; consensus_styles_json: string | null }>(),
    db.prepare('SELECT user_id, climb_id, terrain, hold, movement FROM climb_tags WHERE user_id = ?').bind(player.id).all<TagRow>(),
  ]);

  const climbs: MyTags['climbs'] = {};
  for (const id of ids) climbs[id] = { own: null, common: empty() };
  for (const r of own.results) {
    const entry = climbs[r.climb_id];
    if (entry) entry.own = { terrain: r.terrain as ClimbTag['terrain'], hold: r.hold as ClimbTag['hold'], movement: r.movement as ClimbTag['movement'] };
  }

  for (const id of ids) {
    const rows = others.results.filter((r) => r.climb_id === id);
    let consensus: string[] = [];
    try {
      const parsed: unknown = JSON.parse(locked.results.find((l) => l.id === id)?.consensus_styles_json ?? '[]');
      if (Array.isArray(parsed)) consensus = parsed.filter((x): x is string => typeof x === 'string');
    } catch {
      /* unreadable consensus counts as none */
    }
    const mapped = consensus.map(skillOf);
    for (const [slot, strand] of SLOTS) {
      const picked = byCount(rows.map((r) => r[slot]).filter((s): s is string => s !== null));
      const fromCrowd = mapped.filter((s): s is StyleId => s !== null && DNA_SKILLS[strand].includes(s));
      climbs[id]!.common[slot] = [...new Set([...picked, ...fromCrowd])];
    }
  }

  const usual = empty();
  for (const [slot] of SLOTS) usual[slot] = byCount(own.results.map((r) => r[slot]).filter((s): s is string => s !== null));
  const body: MyTags = { climbs, usual };
  return c.json(body);
});
