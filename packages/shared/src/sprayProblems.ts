// S3: problems on a spray wall. A problem is a set of holds on one photo, each with one role, plus a name, a V grade (or none),
// a foot rule, up to 3 style tags and a description. Pure rules only: the worker validates with these and the phone uses them to
// stop bad input before sending. Game-free: no XP, territory or league.
import { z } from 'zod';
import { MAX_BOULDER_GRADE } from './setterRopes';
import { SETTER_TAGS } from './setter';
import type { Pt } from './sprayHolds';

export const SPRAY_PROBLEM_ROLES = ['start', 'hand', 'foot', 'finish'] as const;
export type SprayRole = (typeof SPRAY_PROBLEM_ROLES)[number];

export const SPRAY_PROBLEM_HOLDS_MIN = 2;
export const SPRAY_PROBLEM_HOLDS_MAX = 60;
export const SPRAY_PROBLEM_STARTS_MAX = 2;
export const SPRAY_PROBLEM_FINISHES_MAX = 2;
export const SPRAY_PROBLEM_NAME_MAX = 40;
export const SPRAY_PROBLEM_DESC_MAX = 500;
export const SPRAY_FOOT_RULE_TEXT_MAX = 30;
export const SPRAY_PROBLEM_TAGS_MAX = 3;
export const SPRAY_PROBLEM_MAX_BYTES = 32_768;

export const SPRAY_FOOT_RULES = { marked: 'Marked feet only', any: 'Any feet', follow: 'Feet follow hands', none: 'No feet' } as const;
export type FootRuleKey = keyof typeof SPRAY_FOOT_RULES | 'custom';

/**
 * A link to anywhere: a scheme separator or `www.`. Not a domain matcher, so grade-like text such as "V4.no" passes. Looked at after
 * NFKC (fullwidth `ｈｔｔｐｓ：／／` folds to ASCII) and with invisible and combining characters removed (`w͏ww.`).
 */
export const hasLink = (s: string): boolean => /:\/\/|www\./i.test(s.normalize('NFKC').replace(/[\p{Cf}\p{M}]/gu, ''));

/** Length in code points, so one astral character counts once. */
const cpLen = (s: string) => [...s].length;
/** At least one letter or number, and no run of more than 3 combining marks. */
const readable = (s: string) => /[\p{L}\p{N}]/u.test(s) && !/\p{M}{4,}/u.test(s);
/** One line: no control, format (zero-width, bidi) or line and paragraph separator characters. */
const oneLine = (s: string) => !/[\p{Cc}\p{Cf}\u2028\u2029]/u.test(s);
/** As one line, but newlines stay. */
const multiLine = (s: string) => !/[\p{Cf}\u2028\u2029]/u.test(s) && !/[^\P{Cc}\n]/u.test(s);
const lineText = (max: number) => z.string().trim().min(1).refine((s) => cpLen(s) <= max).refine(oneLine).refine(readable);
export const SprayProblemNameSchema = lineText(SPRAY_PROBLEM_NAME_MAX);
const FootTextSchema = lineText(SPRAY_FOOT_RULE_TEXT_MAX);
/** Empty becomes null; otherwise at most 500 code points, newlines allowed, a letter or number, no bidi or invisible characters. */
export const SprayProblemDescSchema = z
  .string()
  .trim()
  .refine((b) => cpLen(b) <= SPRAY_PROBLEM_DESC_MAX)
  .refine((b) => b === '' || (multiLine(b) && readable(b)))
  .transform((b) => (b === '' ? null : b));

const RoleSchema = z.enum(SPRAY_PROBLEM_ROLES);
export const SprayProblemHoldSchema = z.strictObject({ h: z.uuid(), r: RoleSchema });
// The cap here only bounds the parse; 2 to 60 is `checkRoles`, so the reason is `too_many`, not `shape`.
const HoldsSchema = z.array(SprayProblemHoldSchema).max(200);
const GradeSchema = z.number().int().min(0).max(MAX_BOULDER_GRADE).nullable();
const FootRuleSchema = z
  .strictObject({ key: z.enum([...(Object.keys(SPRAY_FOOT_RULES) as (keyof typeof SPRAY_FOOT_RULES)[]), 'custom']), text: FootTextSchema.optional() })
  .refine((f) => (f.key === 'custom' ? f.text !== undefined : f.text === undefined));
const TagsSchema = z
  .array(z.string().refine((t) => SETTER_TAGS.includes(t)))
  .max(SPRAY_PROBLEM_TAGS_MAX)
  .refine((t) => new Set(t).size === t.length);

export const SprayProblemCreateSchema = z.strictObject({
  id: z.uuid(),
  name: SprayProblemNameSchema,
  grade: GradeSchema,
  footRule: FootRuleSchema,
  description: SprayProblemDescSchema.nullish(),
  tags: TagsSchema,
  status: z.enum(['draft', 'published']),
  holds: HoldsSchema,
});
/**
 * `status` takes 'draft' only so the route can refuse it with its own reason (a published problem never goes back).
 * At least one change besides `baseVersion`.
 */
export const SprayProblemPatchSchema = z
  .strictObject({
    baseVersion: z.number().int().min(0),
    name: SprayProblemNameSchema.optional(),
    grade: GradeSchema.optional(),
    footRule: FootRuleSchema.optional(),
    description: SprayProblemDescSchema.nullish(),
    tags: TagsSchema.optional(),
    status: z.enum(['draft', 'published']).optional(),
    holds: HoldsSchema.optional(),
  })
  .refine((p) => Object.entries(p).some(([k, v]) => k !== 'baseVersion' && v !== undefined));
export type SprayProblemCreate = z.infer<typeof SprayProblemCreateSchema>;
export type SprayProblemPatch = z.infer<typeof SprayProblemPatchSchema>;

const PtSchema = z.tuple([z.number(), z.number()]);
export const SprayProblemSchema = z.strictObject({
  id: z.string(),
  version: z.number().int(),
  name: z.string(),
  grade: z.number().int().nullable(),
  footRule: z.strictObject({ key: z.string(), text: z.string().nullable() }),
  description: z.string().nullable(),
  tags: z.array(z.string()),
  status: z.enum(['draft', 'published']),
  createdAt: z.number(),
  updatedAt: z.number(),
  publishedAt: z.number().nullable(),
  wall: z.strictObject({ id: z.string(), name: z.string(), angleDeg: z.number().int() }),
  gym: z.strictObject({ slug: z.string(), name: z.string() }),
  photo: z.strictObject({ id: z.string(), width: z.number().int(), height: z.number().int(), version: z.number().int().nullable(), current: z.boolean() }),
  setter: z.strictObject({ userId: z.string().nullable(), name: z.string() }).nullable(),
  own: z.boolean(),
  canEdit: z.boolean(),
  canEditHolds: z.boolean(),
  canHide: z.boolean(),
  hidden: z.boolean(),
  holds: z.array(z.strictObject({ id: z.string(), role: RoleSchema, points: z.array(PtSchema), removed: z.boolean() })),
});
export type SprayProblem = Omit<z.infer<typeof SprayProblemSchema>, 'holds'> & {
  holds: { id: string; role: SprayRole; points: Pt[]; removed: boolean }[];
};

export const SprayMyProblemsSchema = z.strictObject({
  items: z.array(
    z.strictObject({
      id: z.string(),
      name: z.string(),
      grade: z.number().int().nullable(),
      status: z.enum(['draft', 'published']),
      hidden: z.boolean(),
      holdCount: z.number().int(),
      updatedAt: z.number(),
      publishedAt: z.number().nullable(),
    }),
  ),
});
export type SprayMyProblems = z.infer<typeof SprayMyProblemsSchema>;

export type RoleProblem = 'no_start' | 'too_many_starts' | 'no_finish' | 'too_many_finishes' | 'too_few' | 'too_many' | 'duplicate';

export function roleCounts(holds: { r: SprayRole }[]): Record<SprayRole, number> {
  const n: Record<SprayRole, number> = { start: 0, hand: 0, foot: 0, finish: 0 };
  for (const h of holds) n[h.r] += 1;
  return n;
}

/**
 * The first rule a set of holds breaks, or null. The size comes first: with 1 start and 1 finish needed, a set of one hold
 * could never reach `too_few` if the roles were judged before it.
 */
export function checkRoles(holds: { h: string; r: SprayRole }[]): RoleProblem | null {
  if (holds.length < SPRAY_PROBLEM_HOLDS_MIN) return 'too_few';
  if (holds.length > SPRAY_PROBLEM_HOLDS_MAX) return 'too_many';
  const n = roleCounts(holds);
  if (n.start === 0) return 'no_start';
  if (n.start > SPRAY_PROBLEM_STARTS_MAX) return 'too_many_starts';
  if (n.finish === 0) return 'no_finish';
  if (n.finish > SPRAY_PROBLEM_FINISHES_MAX) return 'too_many_finishes';
  if (new Set(holds.map((h) => h.h)).size !== holds.length) return 'duplicate';
  return null;
}

export const footRuleLabel = (key: FootRuleKey, text: string | null): string =>
  key === 'custom' ? (text ?? 'Custom foot rule') : (SPRAY_FOOT_RULES[key] ?? 'Marked feet only');

// Plain, climbing-neutral words: no game words, nothing the name filter could trip on.
const ADJECTIVES = [
  'Quiet', 'Slow', 'Steady', 'Gentle', 'Bright', 'Narrow', 'Tall', 'Short', 'Long', 'Wide',
  'Sharp', 'Smooth', 'Rough', 'Warm', 'Cool', 'Calm', 'Easy', 'Hidden', 'Lazy', 'Patient',
  'Little', 'Big', 'Early', 'Late', 'Golden', 'Silver', 'Green', 'Blue', 'Red', 'Orange',
  'Dusty', 'Sunny', 'Windy', 'Misty', 'Crisp', 'Fresh', 'Plain', 'Tidy', 'Simple', 'Careful',
] as const;
const NOUNS = [
  'Otter', 'Falcon', 'Heron', 'Badger', 'Lantern', 'Anchor', 'Compass', 'Harbor', 'Meadow', 'Canyon',
  'Willow', 'Cedar', 'Maple', 'Birch', 'Pebble', 'Ridge', 'Summit', 'Valley', 'Creek', 'River',
  'Bridge', 'Ladder', 'Window', 'Garden', 'Orchard', 'Kettle', 'Basket', 'Button', 'Ribbon', 'Feather',
  'Comet', 'Breeze', 'Thunder', 'Ember', 'Crystal', 'Marble', 'Walnut', 'Pepper', 'Ginger', 'Biscuit',
] as const;

/** `Adjective Noun` from two lists of 40 words. `rand` returns a number in [0, 1). */
export function randomProblemName(rand: () => number): string {
  const pick = <T>(list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(rand() * list.length))]!;
  return `${pick(ADJECTIVES)} ${pick(NOUNS)}`;
}
