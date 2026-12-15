// K14: the gym page. News (staff posts and new sets), New this week, and Classics. Game-free: nothing here names XP, levels or territory.
import { z } from 'zod';
import { RATING_MIN_VOTES } from './api';

export const GYM_POST_MAX = 500;
/** News reaches back this far. */
export const GYM_NEWS_DAYS = 30;
export const GYM_NEWS_MAX = 30;
export const NEW_THIS_WEEK_MAX = 60;
export const CLASSICS_MAX = 10;
export const CLASSIC_MIN_STARS = 4;
export const CLASSIC_MIN_RATERS = RATING_MIN_VOTES;

/** Code points that draw nothing but are letters, symbols or marks: Hangul fillers, the braille blank, the grapheme joiner, variation selectors. */
export const BLANK_LOOKING = /[\u115F\u1160\u3164\uFFA0\u2800\u034F\uFE00-\uFE0F]|\uDB40[\uDD00-\uDDEF]/g;

/** Newlines and the emoji joiner (U+200D) are the only control or format characters allowed; a visible character is required. */
export const GymPostBodySchema = z.object({
  body: z
    .string()
    .trim()
    .min(1)
    .max(GYM_POST_MAX)
    .refine((b) => !/[\p{Cc}\p{Cf}]/u.test(b.replace(/[\n\u200D]/g, '')) && /[\p{L}\p{N}\p{P}\p{S}]/u.test(b.replace(BLANK_LOOKING, ''))),
});

export const GymClimbRowSchema = z.object({
  climbId: z.string(),
  wallId: z.string(),
  wallName: z.string(),
  grade: z.string(),
  kind: z.enum(['boulder', 'rope']),
  holdColor: z.string(),
  holdColor2: z.string().nullable(),
  setDate: z.number(),
});
export const GymNewsSetSchema = z.object({
  kind: z.literal('set'),
  id: z.string(),
  at: z.number(),
  wallId: z.string(),
  wallName: z.string(),
  climbs: z.number().int(),
});
export const GymNewsPostSchema = z.object({
  kind: z.literal('post'),
  id: z.string(),
  at: z.number(),
  body: z.string(),
  author: z.string(),
  /** True when `author` is the gym's name (it hides setters, or the poster is an owner with no staff row there). */
  fromGym: z.boolean(),
  canDelete: z.boolean(),
});
export const GymNewsItemSchema = z.discriminatedUnion('kind', [GymNewsSetSchema, GymNewsPostSchema]);
const HHMM = z.string().regex(/^\d{2}:\d{2}$/);
/** One day's opening hours on the gym's own clock, 24 h: ['06:00', '23:00']. A missing day is closed. */
const DAY_HOURS = z.tuple([HHMM, HHMM]).optional();
/** The gym's week (the `gyms.open_hours_json` the check-in reads) and its time zone. */
export const GymHoursSchema = z.object({
  timezone: z.string(),
  days: z.object({ mon: DAY_HOURS, tue: DAY_HOURS, wed: DAY_HOURS, thu: DAY_HOURS, fri: DAY_HOURS, sat: DAY_HOURS, sun: DAY_HOURS }),
});
export const GymPageSchema = z.object({
  gym: z.object({ slug: z.string(), name: z.string() }),
  canPost: z.boolean(),
  news: z.array(GymNewsItemSchema).max(GYM_NEWS_MAX),
  newThisWeek: z.array(GymClimbRowSchema).max(NEW_THIS_WEEK_MAX),
  newThisWeekTotal: z.number().int(),
  classics: z.array(GymClimbRowSchema).max(CLASSICS_MAX),
  /** The viewer follows this gym (K21). */
  following: z.boolean().default(false),
  /** This gym is the viewer's home gym: its sets push without a follow. */
  home: z.boolean().default(false),
  /** Opening hours (2026-12-14, the map-first gym sheet). Null when the gym row has none readable; absent from older workers. */
  hours: GymHoursSchema.nullable().default(null),
});
/** The answer to PUT / DELETE /api/gyms/:slug/follow. */
export const GymFollowSchema = z.object({ following: z.boolean() });

export type GymClimbRow = z.infer<typeof GymClimbRowSchema>;
export type GymNewsItem = z.infer<typeof GymNewsItemSchema>;
export type GymNewsPost = z.infer<typeof GymNewsPostSchema>;
export type GymPage = z.infer<typeof GymPageSchema>;
export type GymHours = z.infer<typeof GymHoursSchema>;
