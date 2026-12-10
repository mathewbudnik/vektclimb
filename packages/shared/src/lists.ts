import { z } from 'zod';

export const LIST_NAME_MAX = 40;
export const LISTS_MAX = 50;
export const LIST_ITEMS_MAX = 200;

/** No format or control characters (zero-width, bidi, newline, tab), and at least one visible character. */
const ListName = z
  .string()
  .trim()
  .min(1)
  .max(LIST_NAME_MAX)
  .refine((n) => !/[\p{Cf}\p{Cc}]/u.test(n) && /[^\s\p{Cf}\p{Cc}]/u.test(n));

/** POST /api/lists. New lists are private unless `public` is true. */
export const NewListSchema = z.object({ name: ListName, public: z.boolean().default(false) });

/** PATCH /api/lists/:id: at least one key. */
export const ListPatchSchema = z
  .object({ name: ListName.optional(), public: z.boolean().optional() })
  .refine((b) => b.name !== undefined || b.public !== undefined, { path: ['name'] });

/** One of your lists. `has` only when GET /api/me/lists was asked about a climb. */
export const MyListSchema = z.object({
  id: z.string(), name: z.string(), public: z.boolean(), count: z.number().int(), updatedAt: z.number(), has: z.boolean().optional(),
});
export const MyListsSchema = z.object({ lists: z.array(MyListSchema) });

/** One climb on a list page. `live: false` is a retired climb; `youSent` is the viewer's own send. */
export const ListItemSchema = z.object({
  climbId: z.string(), gymSlug: z.string(), wallId: z.string(), wallName: z.string(),
  grade: z.string(), kind: z.enum(['boulder', 'rope']), holdColor: z.string(), holdColor2: z.string().nullable(),
  live: z.boolean(), youSent: z.boolean(), addedAt: z.number(),
});

/** GET /api/lists/:id. `owner.id` is null when the owner's name reads "A climber". */
export const ListPageSchema = z.object({
  id: z.string(), name: z.string(), public: z.boolean(), own: z.boolean(),
  owner: z.object({ id: z.string().nullable(), name: z.string() }),
  items: z.array(ListItemSchema).max(LIST_ITEMS_MAX), updatedAt: z.number(),
});

/** PUT /api/lists/:id/climbs/:climbId. `added` is false when the climb was already in the list. */
export const ListAddSchema = z.object({ added: z.boolean(), count: z.number().int() });

export type NewList = z.infer<typeof NewListSchema>;
export type MyList = z.infer<typeof MyListSchema>;
export type ListItem = z.infer<typeof ListItemSchema>;
export type ListPage = z.infer<typeof ListPageSchema>;
