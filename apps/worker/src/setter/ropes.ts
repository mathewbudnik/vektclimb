// Rope walls (setter round 3, track R): a wall's kind and anchors, a route's anchor and lead flag, the blend group, the
// gym's rope rotation and strip by anchor. A rope wall reuses round 2's stretches and claims as they are: its route places
// are numbered left to right across the wall, two to a stretch, and each place sits on an anchor (setterRopes.ts).
import { Hono } from 'hono';
import {
  anchorLayout,
  anchorOfPlace,
  gymInfo,
  isGymSlug,
  RopeRotationSchema,
  RouteFieldsSchema,
  StripAnchorsSchema,
  WallRopeBodySchema,
  type AnchorLayout,
  type SetterRopes,
  type WallKind,
  turnoverOf,
} from '@vekt/shared';
import type { Env } from '../index';
import { body, fail, gymOf, requireStaff } from './access';
import { climbWithGym } from './climbs';
import { DEFAULT_STRETCH } from './due';
import { requireVektRun } from './sets';
import { staffName } from './staff';
import { takeDown, TARGET_COLS, type Target } from './strip';
import { wallOf } from './wall';

export const ropeRoutes = new Hono<{ Bindings: Env }>();

/** A rope wall's stretch: a setter sets two routes (owner 2026-12-07). */
export const ROPE_STRETCH = 2;

export type WallRope = { id: string; kind: WallKind; layout: AnchorLayout | null; stretchSize: number; anchorStart: number | null; anchorEnd: number | null; places: number[] | null };
export type WallRopeRow = { id: string; kind: string | null; anchor_start: number | null; anchor_end: number | null; anchor_places_json: string | null; stretch_size: number | null };

/** Whether a gym has rope walls at all (gyms.ts disciplines). Silver Street and Memorial are boulder only. */
export const gymHasRopes = (slug: string): boolean => isGymSlug(slug) && gymInfo(slug).disciplines.includes('rope');

/** A wall's kind and anchors. At a gym without ropes every wall is a boulder wall, whatever an old row says. */
export const toWallRope = (r: WallRopeRow, hasRopes: boolean): WallRope => {
  const places = r.anchor_places_json ? (JSON.parse(r.anchor_places_json) as number[]) : null;
  const kind: WallKind = hasRopes && r.kind === 'rope' ? 'rope' : 'boulder';
  return { id: r.id, kind, layout: kind === 'rope' ? anchorLayout(r.anchor_start, r.anchor_end, places) : null, stretchSize: r.stretch_size ?? DEFAULT_STRETCH, anchorStart: r.anchor_start, anchorEnd: r.anchor_end, places };
};
const WALL_ROPE_SQL = `SELECT w.id, coalesce(sw.kind, w.kind) AS kind, sw.anchor_start, sw.anchor_end, sw.anchor_places_json, sw.stretch_size, g.slug
  FROM walls w JOIN gyms g ON g.id = w.gym_id LEFT JOIN setter_walls sw ON sw.wall_id = w.id`;

/** Every wall of a gym with its kind and anchors, by id. */
export async function gymWallRopes(db: D1Database, gymId: string): Promise<Map<string, WallRope>> {
  const { results } = await db.prepare(`${WALL_ROPE_SQL} WHERE w.gym_id = ?`).bind(gymId).all<WallRopeRow & { slug: string }>();
  return new Map(results.map((r) => [r.id, toWallRope(r, gymHasRopes(r.slug))]));
}

/** One wall's kind and anchors. */
export async function wallRope(db: D1Database, wallId: string): Promise<WallRope | null> {
  const r = await db.prepare(`${WALL_ROPE_SQL} WHERE w.id = ?`).bind(wallId).first<WallRopeRow & { slug: string }>();
  return r ? toWallRope(r, gymHasRopes(r.slug)) : null;
}

/**
 * The gym's blend groups (colour ids). A gym whose colours were made after migration 0044 gets its 'blend' group seeded
 * here the same way, from the colours named red, pink and orange, once.
 */
export async function blendGroups(db: D1Database, gymId: string): Promise<string[][]> {
  await db
    .prepare(
      `INSERT OR IGNORE INTO setter_color_groups (gym_id, name, color_id)
       SELECT gym_id, 'blend', id FROM setter_colors
       WHERE gym_id = ? AND retired_at IS NULL AND (lower(name) LIKE '%red%' OR lower(name) LIKE '%pink%' OR lower(name) LIKE '%orange%')
         AND NOT EXISTS (SELECT 1 FROM setter_color_groups WHERE gym_id = ? AND name = 'blend')`,
    )
    .bind(gymId, gymId)
    .run();
  const { results } = await db
    .prepare('SELECT g.name, g.color_id FROM setter_color_groups g JOIN setter_colors c ON c.id = g.color_id WHERE g.gym_id = ? AND c.retired_at IS NULL ORDER BY g.name, g.color_id')
    .bind(gymId)
    .all<{ name: string; color_id: string }>();
  const groups = new Map<string, string[]>();
  for (const r of results) groups.set(r.name, [...(groups.get(r.name) ?? []), r.color_id]);
  return [...groups.values()].filter((g) => g.length > 1);
}

/** What checkDay needs for a gym's rope walls, from its walls' kinds and anchors (`gymWallRopes`). */
export async function ropeChecks(db: D1Database, gymId: string, walls: Map<string, WallRope>): Promise<{ kinds: Record<string, WallKind>; layouts: Record<string, AnchorLayout>; blends: string[][] }> {
  const layouts: Record<string, AnchorLayout> = {};
  for (const w of walls.values()) if (w.layout) layouts[w.id] = w.layout;
  return { kinds: Object.fromEntries([...walls.values()].map((w) => [w.id, w.kind])), layouts, blends: await blendGroups(db, gymId) };
}

/** A route's anchor: its own when set, else the one its place on the board sits on; null for a boulder or an unplaced route. */
export const anchorOf = (wall: WallRope | null | undefined, c: { anchor: number | null; stretch: number | null; pos: number | null }): number | null => {
  if (!wall || wall.kind !== 'rope') return null;
  if (c.anchor != null) return c.anchor;
  if (!wall.layout || c.stretch == null || c.pos == null) return null;
  return anchorOfPlace(wall.layout, c.stretch * wall.stretchSize + c.pos);
};

export type RopeTurnover = { staleWeeksRope: number | null; limitWeeksRope: number | null };

/** The gym's stored rope aim and limit (null = the defaults, 12 and 16 weeks; turnoverOf resolves them). */
export async function gymRopeTurnover(db: D1Database, gymId: string): Promise<RopeTurnover> {
  const r = await db.prepare('SELECT stale_weeks_rope, limit_weeks_rope FROM setter_gyms WHERE gym_id = ?').bind(gymId).first<{ stale_weeks_rope: number | null; limit_weeks_rope: number | null }>();
  return { staleWeeksRope: r?.stale_weeks_rope ?? null, limitWeeksRope: r?.limit_weeks_rope ?? null };
}

/** A wall's rotation and (rope walls) limit: its own, else the gym's for its kind. */
export const rotationOf = (own: number | null, kind: WallKind | undefined, staleWeeks: number, rope: RopeTurnover) =>
  turnoverOf(own, kind, staleWeeks, rope.staleWeeksRope, rope.limitWeeksRope);

ropeRoutes.get('/gyms/:slug/ropes', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  const db = c.env.DB;
  const walls = await gymWallRopes(db, gym.id);
  const rope = [...walls.values()].filter((w) => w.kind === 'rope');
  const climbs: SetterRopes['climbs'] = {};
  if (rope.length) {
    const { results } = await db
      .prepare(
        `SELECT sc.id, sc.wall_id, sc.anchor, sc.lead_only, sc.stretch, sc.pos FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id
         WHERE ss.gym_id = ? AND ss.status IN ('pending', 'current') AND sc.deleted_at IS NULL
           AND sc.wall_id IN (${rope.map(() => '?').join(',')})`,
      )
      .bind(gym.id, ...rope.map((w) => w.id))
      .all<{ id: string; wall_id: string; anchor: number | null; lead_only: number; stretch: number | null; pos: number | null }>();
    for (const r of results) climbs[r.id] = { anchor: anchorOf(walls.get(r.wall_id), r), leadOnly: r.lead_only === 1 };
  }
  const out: SetterRopes = {
    ...(await gymRopeTurnover(db, gym.id)),
    walls: [...walls.values()].map((w) => ({ id: w.id, kind: w.kind, anchorStart: w.anchorStart, anchorEnd: w.anchorEnd, places: w.places, stretchSize: w.stretchSize })),
    blends: await blendGroups(db, gym.id),
    climbs,
  };
  return c.json(out);
});

ropeRoutes.put('/walls/:id/rope', async (c) => {
  const db = c.env.DB;
  const wall = await wallOf(db, c.req.param('id'));
  if (!wall) return fail(c, 404, 'wall_not_found');
  await requireStaff(c, wall.gym_id, 'admin');
  const b = await body(c, WallRopeBodySchema);
  // Only the web hid the switch; a gym without ropes (Silver Street) once got a rope wall this way.
  if (b.kind === 'rope' && !gymHasRopes(wall.slug)) return fail(c, 409, 'no_ropes');
  // The stored kind, not the read one: an old rope row at a gym without ropes reads as boulder but still has a rope stretch.
  const was = await db.prepare(`${WALL_ROPE_SQL} WHERE w.id = ?`).bind(wall.id).first<WallRopeRow>();
  // A rope wall's hand is always two routes, even when the wall was a rope wall before its anchors were set. Going back
  // to boulders gives round 2's four; a boulder wall keeps the stretch size it has.
  const stretch = b.kind === 'rope' ? ROPE_STRETCH : was && was.kind !== 'rope' ? (was.stretch_size ?? DEFAULT_STRETCH) : DEFAULT_STRETCH;
  await db
    .prepare(
      `INSERT INTO setter_walls (wall_id, stretch_size, kind, anchor_start, anchor_end, anchor_places_json) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(wall_id) DO UPDATE SET stretch_size = excluded.stretch_size, kind = excluded.kind, anchor_start = excluded.anchor_start,
         anchor_end = excluded.anchor_end, anchor_places_json = excluded.anchor_places_json`,
    )
    .bind(wall.id, stretch, b.kind, b.anchorStart, b.anchorEnd, b.places ? JSON.stringify(b.places) : null)
    .run();
  return c.json(await wallRope(db, wall.id));
});

ropeRoutes.put('/gyms/:slug/rope-rotation', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id, 'admin');
  const { staleWeeksRope, limitWeeksRope } = await body(c, RopeRotationSchema);
  await c.env.DB
    .prepare(
      `INSERT INTO setter_gyms (gym_id, stale_weeks_rope, limit_weeks_rope) VALUES (?, ?, ?)
       ON CONFLICT(gym_id) DO UPDATE SET stale_weeks_rope = excluded.stale_weeks_rope, limit_weeks_rope = excluded.limit_weeks_rope`,
    )
    .bind(gym.id, staleWeeksRope, limitWeeksRope)
    .run();
  return c.json({ staleWeeksRope, limitWeeksRope });
});

ropeRoutes.put('/climbs/:id/route', async (c) => {
  const db = c.env.DB;
  const row = await climbWithGym(db, c.req.param('id'));
  if (!row) return fail(c, 404, 'climb_not_found');
  const me = await requireStaff(c, row.gym_id);
  // The same rule as editing a climb: in a pending set a taken slot is its holder's (an admin may step in).
  if (row.set_status === 'pending' && row.claimed_by && row.claimed_by !== me.staffId && me.role !== 'admin') {
    return c.json({ error: 'not_yours', holder: await staffName(db, row.claimed_by) }, 403);
  }
  const wall = await wallRope(db, row.wall_id);
  if (wall?.kind !== 'rope') return fail(c, 409, 'not_a_rope_wall');
  const b = await body(c, RouteFieldsSchema);
  await db
    .prepare('UPDATE setter_climbs SET anchor = ?, lead_only = ?, version = version + 1, updated_at = ? WHERE id = ?')
    .bind(b.anchor, b.leadOnly ? 1 : 0, Date.now(), row.id)
    .run();
  return c.json(b);
});

/** Strip every route on the given anchors from a set (Plastic's stripByAnchors), under strip by colour's guard rules. */
ropeRoutes.post('/sets/:id/strip-anchors', async (c) => {
  const db = c.env.DB;
  const set = await db.prepare('SELECT id, gym_id, wall_id FROM setter_sets WHERE id = ?').bind(c.req.param('id')).first<{ id: string; gym_id: string; wall_id: string }>();
  if (!set) return fail(c, 404, 'set_not_found');
  const me = await requireStaff(c, set.gym_id);
  await requireVektRun(c, set.gym_id);
  const { anchors } = await body(c, StripAnchorsSchema);
  const wall = await wallRope(db, set.wall_id);
  if (wall?.kind !== 'rope') return fail(c, 409, 'not_a_rope_wall');
  const { results } = await db
    .prepare(
      `SELECT ${TARGET_COLS}, sc.anchor, sc.stretch, sc.pos FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id
       WHERE sc.set_id = ? AND sc.stripped_at IS NULL AND sc.deleted_at IS NULL`,
    )
    .bind(set.id)
    .all<Target & { anchor: number | null; stretch: number | null; pos: number | null }>();
  const rows = results.filter((r) => {
    const a = anchorOf(wall, r);
    return a != null && anchors.includes(a);
  });
  if (rows.length === 0) return c.json({ stripped: 0, wallStripped: false });
  if (rows.some((r) => r.set_status === 'past')) return fail(c, 409, 'not_editable');
  const another = rows.find((r) => r.set_status === 'pending' && r.claimed_by && r.claimed_by !== me.staffId && me.role !== 'admin');
  if (another) return c.json({ error: 'not_yours', holder: await staffName(db, another.claimed_by) }, 403);
  const { changed, bare } = await takeDown(c.env, rows, 'stripped_at', Date.now(), me);
  return c.json({ stripped: changed, wallStripped: bare.length > 0 });
});
