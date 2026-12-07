// The climb editor: PUT /api/setter/climbs/:id. Every edit names the version it was made from, so two setters
// saving the same climb can't silently overwrite each other (Plastic's worst bug, per the owner): the second gets 409.
import { Hono } from 'hono';
import { ClimbEditSchema } from '@vekt/shared';
import type { Env } from '../index';
import { body, fail, requireStaff } from './access';
import { CLIMB_COLS, toClimb, type ClimbRow } from './dto';
import { mirrorStatement } from './mirror';

export const climbRoutes = new Hono<{ Bindings: Env }>();

export async function climbWithGym(db: D1Database, id: string): Promise<(ClimbRow & { gym_id: string; set_status: string }) | null> {
  return db
    .prepare(
      `SELECT ${CLIMB_COLS.split(',').map((col) => `sc.${col.trim()}`).join(', ')}, ss.gym_id, ss.status AS set_status
       FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id WHERE sc.id = ? AND sc.deleted_at IS NULL`,
    )
    .bind(id)
    .first<ClimbRow & { gym_id: string; set_status: string }>();
}

climbRoutes.get('/climbs/:id', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const row = await climbWithGym(c.env.DB, c.req.param('id'));
  if (!row) return fail(c, 404, 'climb_not_found');
  await requireStaff(c, row.gym_id);
  return c.json(toClimb(row));
});

climbRoutes.put('/climbs/:id', async (c) => {
  const db = c.env.DB;
  const id = c.req.param('id');
  const row = await climbWithGym(db, id);
  if (!row) return fail(c, 404, 'climb_not_found');
  const me = await requireStaff(c, row.gym_id);
  const e = await body(c, ClimbEditSchema);
  // In a pending set the day's plan owns colour and grade, and a taken slot belongs to its holder (an admin may step in).
  // The holder always stays among the setters. A current set keeps round 1's rules.
  const pending = row.set_status === 'pending';
  if (pending && row.claimed_by && row.claimed_by !== me.staffId && me.role !== 'admin') return fail(c, 403, 'not_yours');
  if (pending && (e.colorId !== row.color_id || e.grade !== row.grade)) return fail(c, 409, 'planned_in_day');
  const setterIds = pending && row.claimed_by && !e.setterIds.includes(row.claimed_by) ? [row.claimed_by, ...e.setterIds] : e.setterIds;
  if (e.colorId) {
    const ok = await db.prepare('SELECT 1 AS x FROM setter_colors WHERE id = ? AND gym_id = ?').bind(e.colorId, row.gym_id).first();
    if (!ok) return fail(c, 400, 'color_not_found');
  }
  const next = {
    live_climb_id: row.stripped_at == null ? row.live_climb_id : null,
    color_id: e.colorId,
    grade: e.grade,
    pin_x: e.pin?.[0] ?? null,
    pin_y: e.pin?.[1] ?? null,
    tags_json: JSON.stringify(e.tags),
  };
  const update = db
    .prepare(
      `UPDATE setter_climbs SET color_id = ?, grade = ?, status = ?, setter_ids_json = ?, tags_json = ?, risk = ?, intensity = ?,
         complexity = ?, notes = ?, name = ?, gem = ?, benchmark = ?, points = ?, pin_x = ?, pin_y = ?, date_set = ?,
         version = version + 1, updated_at = ?
       WHERE id = ? AND version = ?`,
    )
    .bind(
      e.colorId, e.grade, e.status, JSON.stringify(setterIds), next.tags_json, e.risk, e.intensity, e.complexity, e.notes, e.name,
      e.gem ? 1 : 0, e.benchmark ? 1 : 0, e.points, next.pin_x, next.pin_y, e.dateSet, Date.now(), id, e.version,
    );
  const res = await update.run();
  if (res.meta.changes === 0) return fail(c, 409, 'stale');
  // Only a save that went through reaches the live climb, and only while it is still the newest save: if another
  // setter saved again meanwhile, their own write carries their values.
  const mirror = await mirrorStatement(db, next, { id, version: e.version + 1 });
  if (mirror) await mirror.run();
  return c.json(toClimb((await climbWithGym(db, id))!));
});
