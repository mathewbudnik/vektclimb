// The streak page and the crew page of the territory game: what the server answers and what the app sends.
import * as z from 'zod';
import { InkIdSchema } from './inks';

const DaySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const MonthSchema = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/);

/**
 * GET /api/me/streak, and the answer to both writes below. `today` is the default gym's calendar day. `days` is every day the climber
 * climbed (a send or a try, at any gym, each on that gym's own clock), oldest first, once each. `paused` holds Mondays.
 */
export const StreakAnswerSchema = z.object({ today: DaySchema, days: z.array(DaySchema), paused: z.array(DaySchema) });
/** POST /api/me/streak/pause: how many weeks. POST /api/me/streak/resume takes no body. */
export const PauseBodySchema = z.object({ weeks: z.number().int().min(1).max(4) });

/**
 * GET /api/me/calendar?month=YYYY-MM: the climbed days in that month's grid (whole weeks, Monday to Sunday), oldest first. A day of tries
 * only has no sends. Sends run hardest first. `hold` is the climb's hold color (#rrggbb), null when there is none (a spray problem).
 */
export const CalendarSchema = z.object({
  month: MonthSchema,
  days: z.array(z.object({ day: DaySchema, sends: z.array(z.object({ id: z.string(), grade: z.string(), hold: z.string().nullable(), wall: z.string() })) })),
});

/** Climbing days a week each person aims for. A crew's goal for a month is people × 4 × pace. */
export const CREW_PACES = [1, 2, 3] as const;
export const crewGoal = (people: number, pace: number): number => people * 4 * pace;
export const CrewPaceSchema = z.union([z.literal(1), z.literal(2), z.literal(3)]);
/** POST /api/crews/goal. `month` is the month the page showed; the server refuses (409 already_picked) when that one can no longer be picked. */
export const CrewGoalBodySchema = z.object({ month: MonthSchema, pace: CrewPaceSchema });

/**
 * GET /api/crews/mine/month: the crew page. `month` is the month shown: this one, or, in the first week of a month whose goal is not
 * picked, the last one with its finished goal (`over`). Days are counted from the day each climber joined, one per calendar day, and
 * need a send: a day of tries only is the climber's own everywhere. Private sessions are left out for everybody, the climber too, so all see one total. Members the viewer has a block with are left out.
 */
export const CrewMonthSchema = z.object({
  id: z.string(),
  name: z.string(),
  inviteCode: z.string(),
  today: DaySchema,
  month: MonthSchema,
  over: z.boolean(),
  /** Null when nobody picked one for the month shown. */
  goal: z.number().int().nullable(),
  /** The day the crew reached the goal; null while it has not, or with no goal. */
  reachedOn: DaySchema.nullable(),
  /** Seats taken, out of CREW_MAX_MEMBERS. */
  size: z.number().int(),
  /** Everybody, most days first. `lastDay` is their last counted day in the month shown. */
  members: z.array(z.object({ userId: z.string(), displayName: z.string(), ink: InkIdSchema, you: z.boolean(), days: z.number().int(), lastDay: DaySchema.nullable() })),
  /** The month a goal can be picked for now, and what is picked. */
  next: z.object({ month: MonthSchema, pace: CrewPaceSchema.nullable(), goal: z.number().int().nullable() }),
});

/** GET /api/crews/invite/:code: what somebody sees before joining. No member names: they have not agreed to be seen. */
export const CrewInviteSchema = z.object({ name: z.string(), climbers: z.number().int(), full: z.boolean() });

export type StreakAnswer = z.infer<typeof StreakAnswerSchema>;
export type Calendar = z.infer<typeof CalendarSchema>;
export type CalendarSend = Calendar['days'][number]['sends'][number];
export type CrewPace = z.infer<typeof CrewPaceSchema>;
export type CrewMonth = z.infer<typeof CrewMonthSchema>;
export type CrewInvite = z.infer<typeof CrewInviteSchema>;
