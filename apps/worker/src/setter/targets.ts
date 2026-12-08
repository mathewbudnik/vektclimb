// Target grade spread: the gym's, and a wall's own override (that one is written through the wall's settings in due.ts).
import { Hono } from 'hono';
import { GradeTargetsSchema, GymSettingsSchema, type GradeTargets } from '@vekt/shared';
import { z } from 'zod';
import type { Env } from '../index';
import { body, gymOf, requireStaff } from './access';
import { NOT_RETIRED_SQL, WALL_NAME_SQL } from './admin';
import { DEFAULT_STRETCH } from './due'; // due.ts imports readTargets from here: both are used only inside functions, so the cycle is safe

export const targetRoutes = new Hono<{ Bindings: Env }>();

/** Stored targets back as an object; a value that is missing, not JSON or not a valid spread reads as none. */
export function readTargets(json: string | null | undefined): GradeTargets | null {
  if (!json) return null;
  try {
    const r = GradeTargetsSchema.safeParse(JSON.parse(json));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

export async function gymTargets(db: D1Database, gymId: string): Promise<GradeTargets | null> {
  const r = await db.prepare('SELECT grade_targets_json FROM setter_gyms WHERE gym_id = ?').bind(gymId).first<{ grade_targets_json: string | null }>();
  return readTargets(r?.grade_targets_json);
}

/** A short number that changes when the value does (targets, colours, names...), for the day's rev. */
export function stampOf(value: unknown): string {
  const text = JSON.stringify(value);
  let sum = 0;
  for (let i = 0; i < text.length; i++) sum = (sum + text.charCodeAt(i) * (i + 1)) % 1_000_000_007;
  return `${text.length}.${sum}`;
}

targetRoutes.get('/gyms/:slug/targets', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  const { results } = await c.env.DB
    .prepare(
      `SELECT w.id, ${WALL_NAME_SQL} AS name, sw.grade_targets_json, sw.rotation_weeks, sw.stretch_size
       FROM walls w LEFT JOIN setter_walls sw ON sw.wall_id = w.id WHERE w.gym_id = ? AND ${NOT_RETIRED_SQL} ORDER BY w.display_order, w.name`,
    )
    .bind(gym.id)
    .all<{ id: string; name: string; grade_targets_json: string | null; rotation_weeks: number | null; stretch_size: number | null }>();
  const sg = await c.env.DB.prepare('SELECT stale_weeks FROM setter_gyms WHERE gym_id = ?').bind(gym.id).first<{ stale_weeks: number }>();
  return c.json({
    gym: await gymTargets(c.env.DB, gym.id),
    staleWeeks: sg?.stale_weeks ?? 8,
    walls: results.map((w) => ({ id: w.id, name: w.name, targets: readTargets(w.grade_targets_json), rotationWeeks: w.rotation_weeks, stretchSize: w.stretch_size ?? DEFAULT_STRETCH })),
  });
});

targetRoutes.put('/gyms/:slug/targets', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id, 'admin');
  const { targets } = await body(c, z.object({ targets: GradeTargetsSchema.nullable() }));
  await c.env.DB
    .prepare(`INSERT INTO setter_gyms (gym_id, grade_targets_json) VALUES (?, ?) ON CONFLICT (gym_id) DO UPDATE SET grade_targets_json = excluded.grade_targets_json`)
    .bind(gym.id, targets ? JSON.stringify(targets) : null)
    .run();
  return c.json({ targets });
});

// The rotation a wall without its own uses. Only stale_weeks is written, so a gym already run in VEKT stays so.
targetRoutes.put('/gyms/:slug/settings', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id, 'admin');
  const { staleWeeks } = await body(c, GymSettingsSchema);
  await c.env.DB
    .prepare('INSERT INTO setter_gyms (gym_id, stale_weeks) VALUES (?, ?) ON CONFLICT (gym_id) DO UPDATE SET stale_weeks = excluded.stale_weeks')
    .bind(gym.id, staleWeeks)
    .run();
  return c.json({ staleWeeks });
});
