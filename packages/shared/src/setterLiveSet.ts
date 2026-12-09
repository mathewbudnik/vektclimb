// Changing a wall's live set from wall settings (Plastic's Change Set, rebuild map §8 row 11): an admin puts an older
// set back up, which takes the set that's up now down.
import { z } from 'zod';

/** A set as the change-set sheet lists it: `climbs` is how many it puts up (were on the map, not stripped, not deleted). */
export const LiveSetChoiceSchema = z.object({ id: z.string(), name: z.string(), setDate: z.number(), climbs: z.number().int() });
export type LiveSetChoice = z.infer<typeof LiveSetChoiceSchema>;

export const LiveSetChoicesSchema = z.object({ current: LiveSetChoiceSchema.nullable(), past: z.array(LiveSetChoiceSchema) });
export type LiveSetChoices = z.infer<typeof LiveSetChoicesSchema>;

/** `expectCurrent` is the set the admin was told comes down (null: nothing is up); a different one is refused. */
export const ChangeLiveSetSchema = z.object({ setId: z.string().min(1), expectCurrent: z.string().nullable() });
export type ChangeLiveSet = z.infer<typeof ChangeLiveSetSchema>;
