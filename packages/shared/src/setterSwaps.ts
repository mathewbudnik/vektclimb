// Round 4, track W: swap the grade or the colour of two climbs of one setting day, or change your own climb's pair.
import { z } from 'zod';
import { SetterClimbSchema } from './setter';

const Named = z.object({ id: z.string(), version: z.number() });

/** POST /climbs/swap: two climbs, each at the version it was read at, and which part trades places (the grade, the colour, or both with the finished status). */
export const SwapBodySchema = z.object({ a: Named, b: Named, what: z.enum(['grade', 'colour', 'all']) });
export type SwapBody = z.infer<typeof SwapBodySchema>;

/** PUT /climbs/:id/pair: a climb's colour and grade together, at the version it was read at. */
export const ChangePairSchema = z.object({ version: z.number(), colorId: z.string(), grade: z.number().int().nullable() });
export type ChangePair = z.infer<typeof ChangePairSchema>;

/** PUT /climbs/:id/finished: mark a climb finished (or not), at the version it was read at. */
export const FinishedSchema = z.object({ version: z.number(), finished: z.boolean() });
export type Finished = z.infer<typeof FinishedSchema>;

export const SwapResultSchema = z.object({ a: SetterClimbSchema, b: SetterClimbSchema });
export type SwapResult = z.infer<typeof SwapResultSchema>;
