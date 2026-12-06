import { z } from 'zod';
import { REACTION_KINDS, type ReactionKind } from './api';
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
  hardest: z.string().nullable(),
  flashes: z.number(),
  grades: z.array(z.object({ grade: z.string(), hold: z.string().nullable() })).max(8),
  moreGrades: z.number(),
  faNames: z.array(z.object({ wall: z.string(), name: z.string() })),
  reactions: ReactionTallySchema,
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
