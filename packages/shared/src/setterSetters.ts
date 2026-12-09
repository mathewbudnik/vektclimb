// The setter app's Setters page (Plastic's Setters): what each setter has set at a gym, all time, counted per wall
// kind, grade and hold colour so a card can draw its grade chart. GET /api/setter/gyms/:slug/setters. Counts only.
import { z } from 'zod';

export const SetterCardsSchema = z.object({
  setters: z.array(
    z.object({
      staffId: z.string(),
      name: z.string(),
      /** False for someone since removed from the team whose climbs still carry their name. */
      onTeam: z.boolean(),
      /** Climbs they are credited on, one row per wall kind, grade and colour; `gems` is how many of those are gems. Empty when they have none. */
      cells: z.array(z.object({ kind: z.enum(['boulder', 'rope']), grade: z.number().nullable(), colorId: z.string().nullable(), count: z.number(), gems: z.number() })),
    }),
  ),
});
export type SetterCards = z.infer<typeof SetterCardsSchema>;
export type SetterCardCell = SetterCards['setters'][number]['cells'][number];
