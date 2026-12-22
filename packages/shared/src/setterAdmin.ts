// Setter round 3, track A: gym admin. Walls (rename, reorder, retire, delete, create), gym settings, deleting a set,
// roles, and bulk edit of climbs.
import { z } from 'zod';
import { MAX_GRADE, SetterRoleSchema } from './setter';

const Pt = z.tuple([z.number().finite(), z.number().finite()]);

/** The gym map's frame: every wall line and pad is drawn in these plan units. */
export const GYM_FRAME: [number, number] = [1000, 600];

export const AdminWallSchema = z.object({
  id: z.string(),
  /** walls.name: what Plastic calls it and what wallNames.ts keys on. */
  name: z.string(),
  /** The setter app's own name for it; null = the usual name. */
  label: z.string().nullable(),
  /** The name the setter app shows: the label, else the climber name for `name`. */
  shown: z.string(),
  order: z.number(),
  retiredAt: z.number().nullable(),
  /** Any set, live or setter, ever: such a wall can be retired but never deleted. */
  everSet: z.boolean(),
  /** Climbs up on it now. */
  climbsUp: z.number(),
  setDate: z.number().nullable(),
  pending: z.boolean(),
  /** Made in VEKT rather than brought in from Plastic. */
  madeHere: z.boolean(),
  /** Its line can be moved, turned or redrawn here: true for a wall added in VEKT (no Plastic source), false for a seeded one. */
  editable: z.boolean(),
  /** The wall's own rotation in weeks; null = the gym's, 0 = a slow wall, left out of what's due. */
  rotationWeeks: z.number().nullable(),
  /** Sent back unchanged with a rotation change (the wall settings route takes both). */
  stretchSize: z.number(),
});
export type AdminWall = z.infer<typeof AdminWallSchema>;

export const AdminWallsSchema = z.object({
  runByVekt: z.boolean(),
  walls: z.array(AdminWallSchema),
});
export type AdminWalls = z.infer<typeof AdminWallsSchema>;

/** The gym's floor for the new-wall screen: each wall's outline and the pads, in GYM_FRAME units. */
export const GymDrawingSchema = z.object({
  frame: Pt,
  walls: z.array(z.object({ id: z.string(), shown: z.string(), polyline: z.array(Pt), retired: z.boolean() })),
  pads: z.array(z.array(Pt)),
  floorLines: z.array(z.array(Pt)),
});
export type GymDrawing = z.infer<typeof GymDrawingSchema>;

/** GET /gyms/:slug/wall-labels: walls.name → the setter app's name, for walls that have one. */
export const WallLabelsSchema = z.record(z.string(), z.string());
export type WallLabels = z.infer<typeof WallLabelsSchema>;

const Name = z.string().trim().min(1).max(40);

export const WallLabelSchema = z.object({ label: Name.nullable() });
export const WallOrderSchema = z.object({ ids: z.array(z.string()).min(1).max(200) });
/** Retiring a wall with climbs up names how many the admin was told would come down. */
export const RetireSchema = z.object({ climbs: z.number().int().min(0) });
export const NewWallSchema = z.object({ name: Name, line: z.array(Pt).min(2).max(20) });
/** A wall's new line; the route cleans it and answers 400 line_too_short when it is not a wall. */
export const WallLineSchema = z.object({ line: z.array(Pt).max(20) });

/** IANA zones the settings screen offers (US gyms first; any valid zone is accepted). */
export const TIMEZONES = [
  'America/Chicago',
  'America/New_York',
  'America/Denver',
  'America/Phoenix',
  'America/Los_Angeles',
  'America/Anchorage',
  'Pacific/Honolulu',
  'America/Toronto',
  'America/Vancouver',
  'Europe/London',
  'Europe/Berlin',
  'Australia/Sydney',
] as const;

export const isTimeZone = (tz: string): boolean => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

export const AdminGymSettingsSchema = z.object({
  name: Name,
  timezone: z.string().refine(isTimeZone),
  address: z.string().trim().max(200).nullable(),
  /** The default rotation, in weeks, for walls without their own. */
  staleWeeks: z.number().int().min(1).max(104),
  /** Read only: the caller is an owner, the only one who may change name or timezone. Ignored in a save; older servers send none. */
  owner: z.boolean().optional(),
});
export type AdminGymSettings = z.infer<typeof AdminGymSettingsSchema>;

/** POST /sets/:id/delete needs this word typed. */
export const DELETE_WORD = 'delete';
export const DeleteSetSchema = z.object({ confirm: z.string() });

export const RoleChangeSchema = z.object({ role: SetterRoleSchema });

/** POST /climbs/edit-many: one change to many climbs, all or none. Each id names the version it was read at. */
export const EditManySchema = z.object({
  climbs: z.array(z.object({ id: z.string(), version: z.number().int() })).min(1).max(200),
  set: z
    .object({
      status: z.number().int().min(1).max(7).optional(),
      colorId: z.string().nullable().optional(),
      grade: z.number().int().min(0).max(MAX_GRADE).nullable().optional(),
      setterIds: z.array(z.string()).max(10).optional(),
      /** epoch ms; null clears it */
      dateSet: z.number().int().nullable().optional(),
    })
    .refine((s) => Object.keys(s).length > 0, 'nothing_to_change'),
});
export type EditMany = z.infer<typeof EditManySchema>;
