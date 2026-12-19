// Reset plan: dropping a wall's planned set and, when the wall was stripped with nothing published since, putting its old
// climbs back (owner 2026-12-18: "I need a better way to reset plans").
import { z } from 'zod';

/** GET /gyms/:slug/plans/reset: one wall with a planned set, or with no climbs up that can have its old ones back. */
export const ResetWallSchema = z.object({
  wallId: z.string(),
  name: z.string(),
  /** The planned set and its day (YYYY-MM-DD); null on a bare wall whose plan is already gone. */
  setId: z.string().nullable(),
  date: z.string().nullable(),
  /** The plan's boulders somebody has taken, and its sections somebody holds. */
  boulders: z.number().int(),
  sections: z.number().int(),
  /** Who else holds any of them, by name. */
  holders: z.array(z.string()),
  /** Climbs on the climber map now. */
  up: z.number().int(),
  /** The set that came down with nothing published since, and how many climbs come back with it. */
  restore: z.object({ setId: z.string(), climbs: z.number().int() }).nullable(),
  /** The plan was copied into Plastic, where a reset changes nothing. */
  inPlastic: z.boolean(),
  /** Whether the caller may reset it: bringing climbs back, or dropping what someone else holds, is a head setter's. */
  allowed: z.boolean(),
});
export type ResetWall = z.infer<typeof ResetWallSchema>;
export const ResetWallsSchema = z.object({ walls: z.array(ResetWallSchema) });

/** POST /gyms/:slug/plans/reset: the walls as the setter was told they stood. One that changed since refuses the whole reset. */
export const ResetPlanSchema = z.object({
  walls: z
    .array(z.object({ wallId: z.string(), setId: z.string().nullable(), boulders: z.number().int(), sections: z.number().int(), restoreId: z.string().nullable() }))
    .min(1)
    .max(60),
});
export type ResetPlan = z.infer<typeof ResetPlanSchema>;
