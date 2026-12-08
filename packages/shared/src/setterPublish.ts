// Setter round 4, track P: what a climb needs before it can go on the climber map, and the shapes of publishing a day.
import { z } from 'zod';

export const PUBLISH_PROBLEMS = ['not_complete', 'no_grade', 'no_colour', 'no_spot'] as const;
export const PublishProblemSchema = z.enum(PUBLISH_PROBLEMS);
export type PublishProblem = z.infer<typeof PublishProblemSchema>;

/**
 * Why a climb can't go live; empty when it can. It needs to be Complete (5 or an older finished status) and to have a
 * grade, a colour and a spot. A style is not needed, and a colour retired since it was taken still counts as a colour.
 * On a rope wall the caller passes the anchor's spot as `pin`.
 */
export function publishCheck(c: { status: number; grade: number | null; colorId: string | null; pin: [number, number] | null; colorRetired?: boolean }): PublishProblem[] {
  const out: PublishProblem[] = [];
  if (c.status < 5) out.push('not_complete');
  if (c.grade == null) out.push('no_grade');
  if (c.colorId == null) out.push('no_colour');
  if (c.pin == null) out.push('no_spot');
  return out;
}

const PROBLEM_WORDS: Record<PublishProblem, string> = { not_complete: 'not Complete', no_grade: 'no grade', no_colour: 'no colour', no_spot: 'no spot' };
/** "not Complete, no grade": the reasons in a notice or a fix-list row. */
export const problemsText = (problems: readonly PublishProblem[]): string => problems.map((p) => PROBLEM_WORDS[p]).join(', ');

/** One climb of the day that is not on the map: why (empty = it can be published now), and enough to show its row. */
export const ReadyRowSchema = z.object({
  climbId: z.string(),
  problems: z.array(PublishProblemSchema),
  /** The colour as it was taken, kept even when it has been retired since (the gym's colour list drops retired ones). */
  color: z.object({ name: z.string(), hex: z.string(), hex2: z.string().nullable(), retired: z.boolean() }).nullable(),
  /** "V5", or "5.10a" on a rope wall. */
  grade: z.string(),
  holder: z.string().nullable(), // staff id
  holderName: z.string().nullable(),
  /** True when its set is up and it passes the check: "Publish this climb" puts it on the map. */
  canPublish: z.boolean(),
});
export type ReadyRow = z.infer<typeof ReadyRowSchema>;

/** GET /gyms/:slug/day/:date/ready: each wall set that day, how many climbs are ready (or live, once the set is up), and the rest. */
export const DayReadySchema = z.object({
  date: z.string(),
  walls: z.array(
    z.object({
      wallId: z.string(),
      wallName: z.string(),
      setId: z.string(),
      status: z.enum(['pending', 'current']),
      ready: z.number(), // a planned set: climbs that would go live; a set that is up: climbs on the map
      problems: z.array(ReadyRowSchema),
    }),
  ),
});
export type DayReady = z.infer<typeof DayReadySchema>;

/** POST /gyms/:slug/day/:date/publish. */
export const PublishDayResultSchema = z.object({
  published: z.array(z.object({ wallId: z.string(), climbs: z.number() })),
  heldBack: z.array(z.object({ climbId: z.string(), wallId: z.string(), problems: z.array(z.string()) })),
});
export type PublishDayResult = z.infer<typeof PublishDayResultSchema>;

/** A refused per-wall publish or single-climb publish: 409 `not_ready` with the climbs and what each is missing. */
export const NotReadySchema = z.object({
  error: z.literal('not_ready'),
  climbs: z.array(z.object({ climbId: z.string(), text: z.string(), problems: z.array(PublishProblemSchema) })),
});
export type NotReady = z.infer<typeof NotReadySchema>;

