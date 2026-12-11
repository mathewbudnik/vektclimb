// S5: logs, votes, likes and comments on spray problems. Limits, body schemas, response schemas and the crowd grade. Pure rules:
// the worker validates with these and the phone builds requests from them. Game-free: no XP, territory or league.
import { z } from 'zod';
import { SprayCommentBodySchema } from './sprayProblems';
import { MAX_BOULDER_GRADE } from './setterRopes';
import { NOTE_MAX } from './tags';

export const SPRAY_LOG_RESULTS = ['flash', 'send', 'attempt'] as const;
export type SprayLogResult = (typeof SPRAY_LOG_RESULTS)[number];

export const SPRAY_TRIES_MAX = 99;
/** Votes needed before the crowd grade shows. */
export const SPRAY_CROWD_MIN = 3;
export const SPRAY_ACTIVITY_PAGE = 20;
export const SPRAY_COMMENTS_PAGE = 20;
export const SPRAY_HISTORY_SHOWN = 20;
export const SPRAY_YOUR_LOGS_SHOWN = 20;

/** Counted writes per player per rolling hour. */
export const SPRAY_LIMITS = { log: 60, log_edit: 30, like: 120, vote: 60, comment: 20, comment_edit: 30, list: 20, list_item: 240, save: 120 } as const;
export type SprayActKind = keyof typeof SPRAY_LIMITS;

const isRealDay = (day: string): boolean => {
  const ms = Date.parse(`${day}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === day;
};
const DaySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isRealDay);
const ResultSchema = z.enum(SPRAY_LOG_RESULTS);
const TriesSchema = z.number().int().min(1).max(SPRAY_TRIES_MAX);
const NoteSchema = z.string().trim().max(NOTE_MAX);
const GradeSchema = z.number().int().min(0).max(MAX_BOULDER_GRADE);
const PersonSchema = z.strictObject({ userId: z.string().nullable(), name: z.string() });

export const SprayLogCreateSchema = z.strictObject({
  clientId: z.string().uuid(),
  result: ResultSchema,
  tries: TriesSchema.optional(),
  day: DaySchema.optional(),
  note: NoteSchema.optional(),
});
export type SprayLogCreate = z.infer<typeof SprayLogCreateSchema>;

/** `tries: null` clears the count and `note: ''` clears the note. */
export const SprayLogPatchSchema = z
  .strictObject({ result: ResultSchema.optional(), tries: TriesSchema.nullable().optional(), day: DaySchema.optional(), note: NoteSchema.optional() })
  .refine((b) => Object.values(b).some((v) => v !== undefined));
export type SprayLogPatch = z.infer<typeof SprayLogPatchSchema>;

export const SprayLogSchema = z.strictObject({
  id: z.string(),
  clientId: z.string(),
  result: ResultSchema,
  tries: z.number().int().nullable(),
  day: z.string(),
  at: z.number(),
  note: z.string().nullable(),
});
export type SprayLog = z.infer<typeof SprayLogSchema>;

/** A stored log with the problem's send count, or `{ voided: true }` for a replay of a log since undone. */
export const SprayLogAnswerSchema = z.union([z.strictObject({ log: SprayLogSchema, sends: z.number().int().min(0) }), z.strictObject({ voided: z.literal(true) })]);
export type SprayLogAnswer = z.infer<typeof SprayLogAnswerSchema>;

export const SprayVoteSchema = z.strictObject({ grade: GradeSchema.nullable() });
export type SprayVote = z.infer<typeof SprayVoteSchema>;

/** The lower median of the live votes, or null below SPRAY_CROWD_MIN. */
export function crowdGrade(votes: number[]): number | null {
  if (votes.length < SPRAY_CROWD_MIN) return null;
  const sorted = [...votes].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)] ?? null;
}

export const SprayCrowdSchema = z.strictObject({
  grade: z.number().int().nullable(),
  votes: z.number().int().min(0),
  spread: z.array(z.strictObject({ grade: z.number().int(), n: z.number().int() })).nullable(),
});
export type SprayCrowd = z.infer<typeof SprayCrowdSchema>;

/** The answer to `PUT /like` and `DELETE /like`. */
export const SprayLikeAnswerSchema = z.strictObject({ liked: z.boolean(), likes: z.number().int().min(0) });
export type SprayLikeAnswer = z.infer<typeof SprayLikeAnswerSchema>;
/** The answer to `PUT /vote`: the viewer's live vote (null once cleared) and the crowd as they now see it. */
export const SprayVoteAnswerSchema = z.strictObject({ vote: GradeSchema.nullable(), crowd: SprayCrowdSchema });
export type SprayVoteAnswer = z.infer<typeof SprayVoteAnswerSchema>;

export const SpraySocialSchema = z.strictObject({
  you: z.strictObject({
    logs: z.array(SprayLogSchema),
    sent: z.boolean(),
    flashed: z.boolean(),
    liked: z.boolean(),
    vote: GradeSchema.nullable(),
    canVote: z.boolean(),
  }),
  sends: z.number().int().min(0),
  likes: z.number().int().min(0),
  comments: z.number().int().min(0),
  crowd: SprayCrowdSchema,
  history: z.array(z.strictObject({ grade: z.number().int().nullable(), at: z.number() })),
});
export type SpraySocial = z.infer<typeof SpraySocialSchema>;

/**
 * One page of sends. A page can come back with no `items` and a `nextCursor`: the read budget (3 rounds) went on rows this viewer may not see
 * (hidden names, blocks, private days), so ask again with the cursor. `nextCursor` is null only when the list has ended.
 */
export const SprayActivityPageSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      id: z.string(),
      person: PersonSchema,
      result: z.enum(['flash', 'send']),
      tries: z.number().int().nullable(),
      day: z.string(),
      first: z.boolean(),
    }),
  ),
  nextCursor: z.string().nullable(),
});
export type SprayActivityPage = z.infer<typeof SprayActivityPageSchema>;

/** The id is stored lowercase: the comment cursor and the id routes only match lowercase. */
export const SprayCommentCreateSchema = z.strictObject({ id: z.string().uuid().transform((s) => s.toLowerCase()), body: SprayCommentBodySchema });
export type SprayCommentCreate = z.infer<typeof SprayCommentCreateSchema>;
export const SprayCommentPatchSchema = z.strictObject({ body: SprayCommentBodySchema });
export type SprayCommentPatch = z.infer<typeof SprayCommentPatchSchema>;

export const SprayCommentSchema = z.strictObject({
  id: z.string(),
  author: PersonSchema,
  body: z.string(),
  at: z.number(),
  editedAt: z.number().nullable(),
  own: z.boolean(),
});
export type SprayComment = z.infer<typeof SprayCommentSchema>;

export const SprayCommentsPageSchema = z.strictObject({
  items: z.array(SprayCommentSchema),
  total: z.number().int().min(0),
  nextCursor: z.string().nullable(),
});
export type SprayCommentsPage = z.infer<typeof SprayCommentsPageSchema>;
