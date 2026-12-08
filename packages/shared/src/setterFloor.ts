// The setter app's gym map (Plastic's Map page): every wall's drawing, its current set's date, and that set's climbs'
// spots, in one read. GET /api/setter/gyms/:slug/floor.
import { z } from 'zod';
import { PartSchema } from './api';

const Pt = z.tuple([z.number(), z.number()]);

export const SetterFloorSchema = z.object({
  /** Plastic's traced floor outlines (pad edges, building edges, stairs), plan units. */
  floorLines: z.array(z.array(Pt)),
  pads: z.array(z.array(Pt)),
  walls: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      polyline: z.array(Pt),
      zone: z.array(Pt).nullable(),
      labelAt: Pt,
      parts: z.array(PartSchema).nullable(),
      /** The set that's up: its date, or null with nothing up. */
      setDate: z.number().nullable(),
      /** A set is planned for this wall. */
      pending: z.boolean(),
      climbs: z.array(z.object({ id: z.string(), colorId: z.string().nullable(), grade: z.number().nullable(), pin: Pt.nullable() })),
    }),
  ),
});
export type SetterFloor = z.infer<typeof SetterFloorSchema>;
