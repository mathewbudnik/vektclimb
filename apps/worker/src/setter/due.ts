// What's due: every wall of a gym ordered by how far past its rotation it is, today's setting day, and per-wall settings.
import { Hono } from 'hono';
import { turnoverOf, WallSettingsSchema, type SetterDue, type WallSettings } from '@vekt/shared';
import type { Env } from '../index';
import { body, fail, gymOf, requireStaff } from './access';
import { localDay } from './assignment';
import { daysBetween } from './days';
import { readTargets } from './targets';
import { wallOf } from './wall';
import { placeHeld } from './claims';
import { unreadOf } from './notices';
import { NOT_RETIRED_SQL, WALL_NAME_SQL } from './admin';
import { gymHasRopes, toWallRope, type WallRope, type WallRopeRow } from './ropes';

export const dueRoutes = new Hono<{ Bindings: Env }>();

/** Whole local days from the day a set went up to `today` (both in the gym's zone); null when nothing is up. */
export const ageOf = (setDate: number | null, timeZone: string, today: string): number | null => (setDate == null ? null : daysBetween(localDay(setDate, timeZone), today));

/** The gym's rotation for walls with none of their own (8 when the gym has no row yet). */
export async function gymStaleWeeks(db: D1Database, gymId: string): Promise<number> {
  return (await db.prepare('SELECT stale_weeks FROM setter_gyms WHERE gym_id = ?').bind(gymId).first<{ stale_weeks: number }>())?.stale_weeks ?? 8;
}

/** A wall's stretch size when it has none of its own. */
export const DEFAULT_STRETCH = 4;

type WallRow = { id: string; name: string; set_date: number | null; climbs: number; pending_date: number | null; own_rotation: number | null; stretch_size: number | null; kind: string };

// Same split as gym.ts: before adoption a wall's state is the game's live set, after it is the setter tables'. Built when
// read, not at load: admin.ts (the wall-name SQL) imports this file, so its constants aren't set yet when this one loads.
const PLASTIC_WALLS = () => `
  SELECT w.id, ${WALL_NAME_SQL} AS name, s.started_at AS set_date,
         (SELECT count(*) FROM climbs c WHERE c.set_id = s.id AND c.removed_at IS NULL) AS climbs, NULL AS pending_date,
         sw.rotation_weeks AS own_rotation, sw.stretch_size, coalesce(sw.kind, w.kind) AS kind
  FROM walls w
  LEFT JOIN sets s ON s.id = (SELECT id FROM sets WHERE wall_id = w.id AND status != 'archived' AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1)
  LEFT JOIN setter_walls sw ON sw.wall_id = w.id
  WHERE w.gym_id = ? ORDER BY w.display_order`;
const VEKT_WALLS = () => `
  SELECT w.id, ${WALL_NAME_SQL} AS name, ss.set_date,
         (SELECT count(*) FROM setter_climbs sc WHERE sc.set_id = ss.id AND sc.stripped_at IS NULL AND sc.deleted_at IS NULL) AS climbs,
         (SELECT min(p.set_date) FROM setter_sets p WHERE p.wall_id = w.id AND p.status = 'pending') AS pending_date,
         sw.rotation_weeks AS own_rotation, sw.stretch_size, coalesce(sw.kind, w.kind) AS kind
  FROM walls w
  LEFT JOIN setter_sets ss ON ss.wall_id = w.id AND ss.status = 'current'
  LEFT JOIN setter_walls sw ON sw.wall_id = w.id
  WHERE w.gym_id = ? AND ${NOT_RETIRED_SQL} ORDER BY w.display_order`;

type SettingsRow = { rotation_weeks: number | null; stretch_size: number | null; grade_targets_json: string | null };
const settingsOf = (r: SettingsRow | null | undefined): WallSettings => ({
  rotationWeeks: r?.rotation_weeks ?? null,
  stretchSize: r?.stretch_size ?? DEFAULT_STRETCH,
  gradeTargets: readTargets(r?.grade_targets_json),
});

/** A wall's own settings; rotation null means "use the gym's", gradeTargets null means no spread of its own. */
export async function wallSettings(db: D1Database, wallId: string): Promise<WallSettings> {
  return settingsOf(await db.prepare('SELECT rotation_weeks, stretch_size, grade_targets_json FROM setter_walls WHERE wall_id = ?').bind(wallId).first<SettingsRow>());
}

/** Every wall's own settings at a gym, in one read; a wall with no row of its own has the defaults. */
export async function gymWallSettings(db: D1Database, gymId: string): Promise<Map<string, WallSettings>> {
  return (await gymWallSettingsAndRopes(db, gymId)).settings;
}

/** The same one read, with each wall's kind and anchors too (round 3, ropes). */
export async function gymWallSettingsAndRopes(db: D1Database, gymId: string): Promise<{ settings: Map<string, WallSettings>; ropes: Map<string, WallRope> }> {
  const [{ results }, slug] = await Promise.all([
    db
      .prepare(
        `SELECT w.id, sw.rotation_weeks, sw.stretch_size, sw.grade_targets_json, coalesce(sw.kind, w.kind) AS kind, sw.anchor_start, sw.anchor_end, sw.anchor_places_json
         FROM walls w LEFT JOIN setter_walls sw ON sw.wall_id = w.id WHERE w.gym_id = ?`,
      )
      .bind(gymId)
      .all<SettingsRow & WallRopeRow>(),
    db.prepare('SELECT slug FROM gyms WHERE id = ?').bind(gymId).first<string>('slug'),
  ]);
  const hasRopes = slug != null && gymHasRopes(slug);
  return { settings: new Map(results.map((r) => [r.id, settingsOf(r)])), ropes: new Map(results.map((r) => [r.id, toWallRope(r, hasRopes)])) };
}


/** Every wall in wall order with its current set (the game's before adoption, the setter tables' after) and its rotation resolved: its own, else the gym's. */
export async function wallsWithRotation(db: D1Database, gymId: string): Promise<(WallRow & { rotationWeeks: number; limitWeeks?: number })[]> {
  const sg = await db
    .prepare('SELECT run_by_vekt, stale_weeks, stale_weeks_rope, limit_weeks_rope FROM setter_gyms WHERE gym_id = ?')
    .bind(gymId)
    .first<{ run_by_vekt: number; stale_weeks: number; stale_weeks_rope: number | null; limit_weeks_rope: number | null }>();
  const { results } = await db.prepare(sg?.run_by_vekt === 1 ? VEKT_WALLS() : PLASTIC_WALLS()).bind(gymId).all<WallRow>();
  // A rope wall without its own rotation aims for the gym's rope weeks (12) and has a limit (16) (round 3, ropes).
  return results.map((w) => ({
    ...w,
    ...turnoverOf(w.own_rotation, w.kind === 'rope' ? 'rope' : 'boulder', sg?.stale_weeks ?? 8, sg?.stale_weeks_rope ?? null, sg?.limit_weeks_rope ?? null),
  }));
}

dueRoutes.get('/gyms/:slug/due', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id);
  const db = c.env.DB;
  const results = await wallsWithRotation(db, gym.id);
  const today = localDay(Date.now(), gym.timezone);

  const walls = results.map((w) => {
    const { rotationWeeks, limitWeeks } = w;
    const ageDays = ageOf(w.set_date, gym.timezone, today);
    return {
      id: w.id,
      name: w.name,
      setDate: w.set_date,
      ageDays,
      rotationWeeks,
      ...(limitWeeks === undefined ? {} : { limitWeeks }),
      ownRotation: w.own_rotation,
      stretchSize: w.stretch_size ?? DEFAULT_STRETCH,
      daysLeft: ageDays == null || rotationWeeks === 0 ? null : rotationWeeks * 7 - ageDays,
      climbs: w.climbs,
      pendingDate: w.pending_date,
    };
  });
  // Nothing up first (wall order), then least days left, then walls with no rotation (wall order).
  const rank = (w: (typeof walls)[number]) => (w.setDate == null ? 0 : w.daysLeft == null ? 2 : 1);
  const ordered = walls
    .map((w, i) => ({ w, i }))
    .sort((a, b) => rank(a.w) - rank(b.w) || (rank(a.w) === 1 ? a.w.daysLeft! - b.w.daysLeft! : 0) || a.i - b.i)
    .map(({ w }) => w);

  const payload: SetterDue = {
    today,
    over: walls.filter((w) => w.daysLeft != null && w.daysLeft < 0).length,
    day: await settingDay(db, gym.id, gym.timezone, today),
    walls: ordered,
    unread: await unreadOf(db, me.staffId), // the setter bell's count
  };
  return c.json(payload);
});

async function settingDay(db: D1Database, gymId: string, timeZone: string, today: string): Promise<SetterDue['day']> {
  const { results: sets } = await db
    .prepare(
      `SELECT s.id, s.set_date, w.id AS wall_id, ${WALL_NAME_SQL} AS name FROM setter_sets s JOIN walls w ON w.id = s.wall_id
       WHERE s.gym_id = ? AND s.status IN ('pending', 'current') ORDER BY w.display_order`,
    )
    .bind(gymId)
    .all<{ id: string; set_date: number; wall_id: string; name: string }>();
  const todays = sets.filter((s) => localDay(s.set_date, timeZone) === today);
  if (todays.length === 0) return null;
  const { results: staff } = await db.prepare('SELECT id, name FROM setter_staff WHERE gym_id = ?').bind(gymId).all<{ id: string; name: string }>();
  const nameOf = new Map(staff.map((p) => [p.id, p.name]));
  const { results: slots } = await db
    .prepare(`SELECT set_id, status, setter_ids_json FROM setter_climbs WHERE set_id IN (${todays.map(() => '?').join(',')}) AND stripped_at IS NULL AND deleted_at IS NULL`)
    .bind(...todays.map((s) => s.id))
    .all<{ set_id: string; status: number; setter_ids_json: string }>();
  const walls = todays.map((s) => {
    const climbs = slots.filter((cl) => cl.set_id === s.id);
    const names = new Set<string>();
    for (const cl of climbs) for (const id of JSON.parse(cl.setter_ids_json) as string[]) if (nameOf.has(id)) names.add(nameOf.get(id)!);
    return { id: s.wall_id, name: s.name, slots: climbs.length, done: climbs.filter((cl) => cl.status >= 5).length, setters: [...names] };
  });
  return { date: today, walls };
}

dueRoutes.put('/walls/:id/settings', async (c) => {
  const wall = await wallOf(c.env.DB, c.req.param('id'));
  if (!wall) return fail(c, 404, 'wall_not_found');
  await requireStaff(c, wall.gym_id, 'admin');
  const s = await body(c, WallSettingsSchema);
  await c.env.DB
    .prepare(
      `INSERT INTO setter_walls (wall_id, rotation_weeks, stretch_size, grade_targets_json) VALUES (?, ?, ?, ?)
       ON CONFLICT(wall_id) DO UPDATE SET rotation_weeks = excluded.rotation_weeks, stretch_size = excluded.stretch_size,
         grade_targets_json = CASE WHEN ? = 1 THEN excluded.grade_targets_json ELSE setter_walls.grade_targets_json END`,
    )
    .bind(wall.id, s.rotationWeeks, s.stretchSize, s.gradeTargets ? JSON.stringify(s.gradeTargets) : null, s.gradeTargets === undefined ? 0 : 1)
    .run();
  // A new stretch size cuts the wall differently: climbs held in its pending set get their spots for it now.
  const pending = await c.env.DB.prepare("SELECT id FROM setter_sets WHERE wall_id = ? AND status = 'pending'").bind(wall.id).first<{ id: string }>();
  if (pending) await placeHeld(c.env.DB, pending.id, wall.id);
  return c.json(s);
});
