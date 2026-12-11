// S7: spray wall lists, benchmarks, circuits and saves. Constants, the colour names and every request and answer shape. Pure rules:
// the worker validates with these and the phone builds requests from them. Game-free: no XP, territory or league.
import { z } from 'zod';

export const SPRAY_LISTS_MAX = 50;
export const SPRAY_GYM_LISTS_MAX = 20;
export const SPRAY_LIST_ITEMS_MAX = 200;
export const SPRAY_LIST_NAME_MAX = 40;
export const SPRAY_LIST_DESCRIPTION_MAX = 200;
/** The order body: 200 UUIDs plus the JSON around them. */
export const SPRAY_LIST_BODY_MAX = 16 * 1024;

/** The kind is checked here and in the route, not by a table CHECK, so a new kind needs no table rebuild. */
export const SPRAY_LIST_KINDS = ['personal', 'official', 'circuit', 'benchmarks'] as const;
export const SPRAY_CIRCUIT_COLORS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'black', 'white'] as const;
/** The wall's one benchmark list. It can't be renamed. */
export const SPRAY_BENCHMARKS_NAME = 'Benchmarks';
export type SprayListKind = (typeof SPRAY_LIST_KINDS)[number];
export type SprayCircuitColor = (typeof SPRAY_CIRCUIT_COLORS)[number];

/** No format or control characters (zero-width, bidi, newline, tab), and at least one visible character. As K11's list names. */
const NameSchema = z
  .string()
  .trim()
  .min(1)
  .max(SPRAY_LIST_NAME_MAX)
  .refine((n) => !/[\p{Cf}\p{Cc}]/u.test(n) && /[^\s\p{Cf}\p{Cc}]/u.test(n));
/** Staff text. Trimmed; an empty one is no description. The worker runs `textProblem` and the word filter on it. */
const DescriptionSchema = z
  .string()
  .trim()
  .max(SPRAY_LIST_DESCRIPTION_MAX)
  .transform((s) => (s === '' ? null : s));
const ColorSchema = z.enum(SPRAY_CIRCUIT_COLORS);
const IdSchema = z.uuid().transform((s) => s.toLowerCase());
const uniqueIds = (ids: string[]) => new Set(ids).size === ids.length;

const GYM_KINDS = ['official', 'circuit'] as const;

/** POST /api/spray/walls/:id/lists. `benchmarks` is never created here (the benchmark toggle makes it). */
export const SprayListCreateSchema = z
  .strictObject({
    id: IdSchema,
    kind: z.enum(['personal', ...GYM_KINDS]),
    name: NameSchema,
    public: z.boolean().default(false),
    description: DescriptionSchema.nullable().default(null),
    color: ColorSchema.nullable().default(null),
  })
  .refine((b) => (b.kind === 'circuit') === (b.color !== null), { path: ['color'] })
  .refine((b) => b.kind !== 'personal' || b.description === null, { path: ['description'] })
  .refine((b) => b.kind === 'personal' || !b.public, { path: ['public'] });
export type SprayListCreate = z.infer<typeof SprayListCreateSchema>;

/** PATCH /api/spray/lists/:id: at least one key; the route refuses keys that don't fit the kind (400 invalid). */
export const SprayListPatchSchema = z
  .strictObject({ name: NameSchema.optional(), public: z.boolean().optional(), description: DescriptionSchema.nullable().optional(), color: ColorSchema.optional() })
  .refine((b) => Object.values(b).some((v) => v !== undefined));
export type SprayListPatch = z.infer<typeof SprayListPatchSchema>;

/** PUT /api/spray/lists/:id/order: the order of the problems the caller can see. */
export const SprayListOrderSchema = z.strictObject({
  problems: z.array(IdSchema).min(1).max(SPRAY_LIST_ITEMS_MAX).refine(uniqueIds),
});
/** PUT /api/spray/walls/:id/lists/order: the wall's gym lists, benchmarks left out. */
export const SprayGymListOrderSchema = z.strictObject({
  lists: z.array(IdSchema).min(1).max(SPRAY_GYM_LISTS_MAX).refine(uniqueIds),
});

export const SprayListSummarySchema = z.strictObject({
  id: z.string(),
  kind: z.enum(SPRAY_LIST_KINDS),
  name: z.string(),
  color: ColorSchema.nullable(),
  public: z.boolean(),
  /** Problems the viewer can see in it. */
  count: z.number().int().min(0),
  /** Of those, the ones the viewer has a live send of. */
  sent: z.number().int().min(0),
  /** Of those, the ones not on the wall's current photo. */
  pastCount: z.number().int().min(0),
  updatedAt: z.number(),
});
export type SprayListSummary = z.infer<typeof SprayListSummarySchema>;

/** GET /api/spray/walls/:id/lists. `gym` is in wall order (benchmarks first); `mine` newest-updated first. */
export const SprayWallListsSchema = z.strictObject({
  canEdit: z.boolean(),
  gym: z.array(SprayListSummarySchema),
  saved: z.strictObject({ count: z.number().int().min(0), sent: z.number().int().min(0), onPhoto: z.number().int().min(0) }),
  mine: z.array(SprayListSummarySchema),
});
export type SprayWallLists = z.infer<typeof SprayWallListsSchema>;

export const SprayListItemSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  grade: z.number().int().nullable(),
  footRule: z.strictObject({ key: z.string(), text: z.string().nullable() }),
  sent: z.boolean(),
  benchmark: z.boolean(),
  /** On the wall's current photo. */
  current: z.boolean(),
  /** Hidden by the gym (only staff see a hidden one). */
  hidden: z.boolean(),
  addedAt: z.number(),
});
export type SprayListItem = z.infer<typeof SprayListItemSchema>;

/** GET /api/spray/lists/:id and GET /api/spray/walls/:id/saved (kind `saved`, id null). `owner` only on personal lists. */
export const SprayListPageSchema = z.strictObject({
  id: z.string().nullable(),
  kind: z.enum([...SPRAY_LIST_KINDS, 'saved']),
  name: z.string(),
  description: z.string().nullable(),
  color: ColorSchema.nullable(),
  public: z.boolean(),
  own: z.boolean(),
  canEdit: z.boolean(),
  owner: z.strictObject({ id: z.string().nullable(), name: z.string() }).nullable(),
  wall: z.strictObject({ id: z.string(), name: z.string(), angleDeg: z.number().int() }),
  items: z.array(SprayListItemSchema).max(SPRAY_LIST_ITEMS_MAX),
  count: z.number().int().min(0),
  sent: z.number().int().min(0),
  updatedAt: z.number(),
});
export type SprayListPage = z.infer<typeof SprayListPageSchema>;

/** PUT /api/spray/lists/:id/problems/:problemId. `added` is false when the problem was already in the list. */
export const SprayListAddSchema = z.strictObject({ added: z.boolean(), count: z.number().int().min(0) });
export const SprayBenchmarkAnswerSchema = z.strictObject({ benchmark: z.boolean() });
export const SpraySaveAnswerSchema = z.strictObject({ saved: z.boolean() });

/** GET /api/spray/problems/:id/lists: for the Add to list sheet. Gym lists only for staff. */
export const SprayProblemListsSchema = z.strictObject({
  saved: z.boolean(),
  benchmark: z.boolean(),
  canBenchmark: z.boolean(),
  lists: z.array(z.strictObject({ id: z.string(), kind: z.enum(SPRAY_LIST_KINDS), name: z.string(), has: z.boolean() })),
});
export type SprayProblemLists = z.infer<typeof SprayProblemListsSchema>;
