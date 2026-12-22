import { z } from 'zod';
import { LOG_REASONS, REACTION_KINDS, type ReactionKind } from './api';
import { isGymSlug, type GymSlug } from './gyms';
import { InkIdSchema } from './inks';

export const FEED_VIEWS = ['following', 'crew', 'gym'] as const;
export type FeedView = (typeof FEED_VIEWS)[number];

// ---------- ids ----------

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const isRealDay = (day: string): boolean => {
  if (!DAY_RE.test(day)) return false;
  const d = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === day;
};

/** One climber's scored sends at one gym on one gym-local day. */
export const sessionId = (userId: string, gym: GymSlug, day: string): string => `${userId}:${gym}:${day}`;

export const parseSessionId = (id: string): { userId: string; gym: GymSlug; day: string } | null => {
  const parts = id.split(':');
  if (parts.length < 3) return null;
  const day = parts[parts.length - 1]!;
  const gym = parts[parts.length - 2]!;
  const userId = parts.slice(0, -2).join(':');
  if (!userId || !isGymSlug(gym) || !isRealDay(day)) return null;
  return { userId, gym, day };
};

export const milestoneId = (userId: string, kind: 'grade' | 'level' | 'promotion', value: string | number): string =>
  `${userId}:${kind}:${value}`;

// ---------- pieces ----------

const GymSchema = z.custom<GymSlug>(isGymSlug);
const ReactionKindSchema = z.enum(REACTION_KINDS);
export const MilestoneKindSchema = z.enum(['grade', 'level', 'promotion']);

export const FeedPersonSchema = z.object({
  userId: z.string(),
  name: z.string(),
  ink: InkIdSchema.nullable(),
  grade: z.string().nullable(),
  followable: z.boolean(),
  following: z.boolean(),
});
export type FeedPerson = z.infer<typeof FeedPersonSchema>;

export const ReactionTallySchema = z.object({
  counts: z.record(ReactionKindSchema, z.number()) as z.ZodType<Record<ReactionKind, number>>,
  mine: z.array(ReactionKindSchema),
});
export type ReactionTally = z.infer<typeof ReactionTallySchema>;

// ---------- cards ----------

const base = { id: z.string(), at: z.number() };

export const SessionCardSchema = z.object({
  ...base,
  type: z.literal('session'),
  person: FeedPersonSchema,
  gym: GymSchema,
  day: z.string(),
  start: z.number(),
  end: z.number(),
  private: z.boolean(),
  own: z.boolean(),
  piecesTaken: z.array(z.string()),
  pieceNames: z.array(z.string()),
  sends: z.number(),
  /** The spray sends among `sends`, with the name of the hardest one the viewer can open; null when there are none. */
  spray: z.object({ sends: z.number().int(), hardestName: z.string().nullable() }).nullable().optional(),
  hardest: z.string().nullable(),
  flashes: z.number(),
  grades: z.array(z.object({ grade: z.string(), hold: z.string().nullable() })).max(8),
  moreGrades: z.number(),
  faNames: z.array(z.object({ wall: z.string(), name: z.string() })),
  reactions: ReactionTallySchema,
  /** Comments the viewer can see on the session page (0 on a private session). */
  comments: z.number().int().nonnegative().default(0),
});
export type SessionCard = z.infer<typeof SessionCardSchema>;

export const TogetherCardSchema = z.object({
  ...base,
  type: z.literal('together'),
  gym: GymSchema,
  day: z.string(),
  start: z.number(),
  end: z.number(),
  people: z.array(
    z.object({
      person: FeedPersonSchema,
      sessionId: z.string(),
      sends: z.number(),
      hardest: z.string().nullable(),
      piecesTaken: z.array(z.string()),
      /** Reactions go to each climber's own session. */
      reactions: ReactionTallySchema,
    }),
  ),
  pieceNames: z.array(z.string()),
});
export type TogetherCard = z.infer<typeof TogetherCardSchema>;

export const RaidCardSchema = z.object({
  ...base,
  type: z.literal('raid'),
  gym: GymSchema,
  wallId: z.string(),
  pieceName: z.string(),
  taker: FeedPersonSchema,
  note: z.string(),
  cta: z.string().nullable(),
});
export type RaidCard = z.infer<typeof RaidCardSchema>;

export const MilestoneCardSchema = z.object({
  ...base,
  type: z.literal('milestone'),
  person: FeedPersonSchema,
  kind: MilestoneKindSchema,
  value: z.string(),
  detail: z.string(),
  congrats: z.number(),
  mine: z.boolean(),
});
export type MilestoneCard = z.infer<typeof MilestoneCardSchema>;

export const NightCardSchema = z.object({
  ...base,
  type: z.literal('night'),
  gym: GymSchema,
  day: z.string(),
  climbers: z.number(),
  sends: z.number(),
  piecesTaken: z.number(),
  changedWallIds: z.array(z.string()),
  sentence: z.string(),
});
export type NightCard = z.infer<typeof NightCardSchema>;

export const NewSetCardSchema = z.object({
  ...base,
  type: z.literal('newSet'),
  gym: GymSchema,
  wallIds: z.array(z.string()),
  wallName: z.string(),
  climbs: z.number(),
  low: z.string().nullable(),
  high: z.string().nullable(),
});
export type NewSetCard = z.infer<typeof NewSetCardSchema>;

export const WeekCardSchema = z.object({
  ...base,
  type: z.literal('week'),
  weekStart: z.string(),
  sessions: z.number(),
  piecesHeld: z.number(),
  holdXp: z.number(),
  division: z.object({ floor: z.string(), result: z.enum(['up', 'down', 'stay']).nullable() }).nullable(),
});
export type WeekCard = z.infer<typeof WeekCardSchema>;

export const FeedCardSchema = z.discriminatedUnion('type', [
  SessionCardSchema,
  TogetherCardSchema,
  RaidCardSchema,
  MilestoneCardSchema,
  NightCardSchema,
  NewSetCardSchema,
  WeekCardSchema,
]);
export type FeedCard = z.infer<typeof FeedCardSchema>;

// ---------- responses and bodies ----------

export const FeedResponseSchema = z.object({
  cards: z.array(FeedCardSchema),
  /** The paging cursor `{at}:{id}` of the last card, sent back as `before`; null once caught up. */
  nextBefore: z.string().nullable(),
  caughtUp: z.boolean(),
  suggestions: z.array(FeedPersonSchema).nullable(),
});
export type FeedResponse = z.infer<typeof FeedResponseSchema>;

export const FeedReactionBodySchema = z
  .object({
    targetType: z.enum(['session', 'milestone']),
    targetId: z.string().max(64),
    kind: ReactionKindSchema,
  })
  .refine((b) => b.targetType !== 'milestone' || b.kind === 'RESPECT', {
    message: 'Milestones only take RESPECT',
    path: ['kind'],
  });
export type FeedReactionBody = z.infer<typeof FeedReactionBodySchema>;

export const PrivacyBodySchema = z.object({ private: z.boolean() });
export type PrivacyBody = z.infer<typeof PrivacyBodySchema>;

export const FollowingSchema = z.object({ people: z.array(FeedPersonSchema) });
export type Following = z.infer<typeof FollowingSchema>;

export const SessionPrivacyListSchema = z.object({ private: z.array(z.string()) });
export type SessionPrivacyList = z.infer<typeof SessionPrivacyListSchema>;

// ---------- session page ----------

/** The most characters one comment on a session may hold. */
export const COMMENT_MAX = 500;

/**
 * A comment needs a visible character and no bidi controls. Newlines and emoji joiners (U+200D, variation selectors) stay allowed.
 * `id`: the client's own uuid, so a retry whose answer was lost posts once (same id and body: the stored comment, 200;
 * same id, anything else: 409 duplicate_id). Older builds send none and the server makes one.
 */
export const CommentBodySchema = z.object({
  id: z.string().uuid().transform((s) => s.toLowerCase()).optional(),
  body: z
    .string()
    .trim()
    .min(1)
    .max(COMMENT_MAX)
    .refine((b) => !/[\u202A-\u202E\u2066-\u2069]/.test(b) && /[^\s\p{Cf}\p{Cc}]/u.test(b)),
});
export type CommentBody = z.infer<typeof CommentBodySchema>;

export const SessionCommentSchema = z.object({
  id: z.string(),
  author: FeedPersonSchema,
  body: z.string(),
  at: z.number(),
  own: z.boolean(),
});
export type SessionComment = z.infer<typeof SessionCommentSchema>;

// ---------- comments on a climb ----------

/** A comment on a climb: the same shape as one on a session. */
export const ClimbCommentSchema = SessionCommentSchema;
export type ClimbComment = SessionComment;

/** Comments per page of a climb's thread. */
export const CLIMB_COMMENTS_PAGE = 20;

export const ClimbCommentsPageSchema = z.object({
  items: z.array(ClimbCommentSchema),
  /** Every comment the viewer may see on the climb, not just this page. */
  total: z.number().int().min(0),
  nextCursor: z.string().nullable(),
});
export type ClimbCommentsPage = z.infer<typeof ClimbCommentsPageSchema>;

export const SessionDetailSchema = z.object({
  id: z.string(),
  person: FeedPersonSchema,
  own: z.boolean(),
  private: z.boolean(),
  gym: GymSchema,
  day: z.string(),
  startAt: z.number(),
  /** From the gym check-in (first to last seen that day); null with no check-in or under 10 minutes. */
  minutes: z.number().nullable(),
  sends: z.number(),
  flashes: z.number(),
  hardest: z.string().nullable(),
  piecesTaken: z.array(z.string()),
  pieceNames: z.array(z.string()),
  climbs: z.array(
    z.object({
      ascentId: z.string(),
      climbId: z.string(),
      /** The session climber's beta clip on this climb, if the viewer may watch it. */
      clipId: z.string().nullable(),
      at: z.number(),
      grade: z.string(),
      hold: z.string(),
      holdHex: z.string().nullable(),
      wall: z.string(),
      flash: z.boolean(),
      scored: z.boolean(),
      reason: z.enum(LOG_REASONS).nullable(),
      /** Which try this send was; the owner only, null when unknown. */
      sentOnTry: z.number().int().min(1).nullable().optional(),
      /** The climber's private note on this send; the owner only, null when none. */
      note: z.string().nullable().optional(),
      /** The owner may move this send to another day (it took no territory and holds nothing); the owner only. */
      canMoveDay: z.boolean().optional(),
      /** S5: a spray wall send; the problem it was on (`climbId` is the same id). */
      /** `problemAvailable` is false once the problem is deleted, hidden, held or unpublished: no link on the row. */
      spray: z.strictObject({ problemId: z.string(), problemAvailable: z.boolean() }).optional(),
      /** Spray rows only: the problem's name, null when the viewer couldn't open it. */
      problemName: z.string().nullable().optional(),
    }),
  ),
  /** Tries counted that day at that gym; the owner only. */
  tries: z.number().int().min(0).optional(),
  reactions: ReactionTallySchema,
  comments: z.array(SessionCommentSchema),
});
export type SessionDetail = z.infer<typeof SessionDetailSchema>;
