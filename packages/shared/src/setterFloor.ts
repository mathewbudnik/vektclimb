// The setter app's gym map (Plastic's Map page): every wall's drawing, its current set's date, and that set's climbs'
// spots, in one read. GET /api/setter/gyms/:slug/floor.
import { z } from 'zod';
import { PartSchema } from './api';

const Pt = z.tuple([z.number(), z.number()]);

export const SetterFloorSchema = z.object({
  /** A stamp of everything below; GET /floor?rev=<this> answers 204 while it holds. */
  rev: z.string().optional(),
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
      climbs: z.array(
        z.object({
          id: z.string(),
          /** Its climb on the climber map, once it is up there. */
          live: z.string().nullable().optional(),
          colorId: z.string().nullable(),
          grade: z.number().nullable(),
          pin: Pt.nullable(),
          // What the map filter narrows by. Optional so older payloads and test floors still read.
          dateSet: z.number().nullable().optional(),
          setterIds: z.array(z.string()).optional(),
          tags: z.array(z.string()).optional(),
          gem: z.boolean().optional(),
          benchmark: z.boolean().optional(),
        }),
      ),
    }),
  ),
});
export type SetterFloor = z.infer<typeof SetterFloorSchema>;
