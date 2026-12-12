// S4: browsing a spray wall's problems. The page size, sorts, the query and its canonical key, the cursor, the card and page
// shapes, and the staff foot-rule presets. Pure rules: the worker validates with these and the phone builds requests from them.
// Game-free: no XP, territory or league.
import { z } from 'zod';
import { MAX_BOULDER_GRADE } from './setterRopes';
import { SETTER_TAGS } from './setter';
import { SPRAY_FOOT_RULES, SPRAY_FOOT_RULE_TEXT_MAX, SPRAY_PROBLEM_HOLDS_MAX, SPRAY_PROBLEM_TAGS_MAX, textProblem, type SprayRole } from './sprayProblems';

export const SPRAY_BROWSE_PAGE = 24;
export const SPRAY_BROWSE_SORTS = ['new', 'easy', 'hard', 'activity'] as const;
export type SprayBrowseSort = (typeof SPRAY_BROWSE_SORTS)[number];
export const SPRAY_SEARCH_MAX = 40;
export const SPRAY_BROWSE_TAGS_MAX = 3;
export const SPRAY_FOOT_PRESETS_MAX = 8;
export const SPRAY_FOOT_PRESET_ROWS_MAX = 50;
export const SPRAY_LIST_PARAM_MAX = 520;

const ID = /^[\w-]{1,64}$/;
const FOOT_KEYS = Object.keys(SPRAY_FOOT_RULES) as (keyof typeof SPRAY_FOOT_RULES)[];
/** Folds A-Z only, as SQLite's `lower()` does, so the query and the stored name fold the same way: other letters match case-exactly. */
export const asciiLower = (s: string): string => s.replace(/[A-Z]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 32));

export type SprayBrowseFoot = keyof typeof SPRAY_FOOT_RULES | `p:${string}`;

export type SprayBrowseQuery = {
  view: 'all' | 'mine';
  sort: SprayBrowseSort;
  gmin: number | null;
  gmax: number | null;
  /** `V?` (no grade) in the list. Without a grade range it defaults to in; with one, to out. */
  vq: boolean;
  foot: SprayBrowseFoot | null;
  tags: string[];
  setter: string | null;
  q: string | null;
  /** S5: only problems the viewer has sent (`sent`) or has not (`unsent`); null for any. */
  sent: 'sent' | 'unsent' | null;
  /** S5: only problems the viewer liked. */
  liked: boolean;
  /** S6: only problems that use this hold. Never remembered: a hold id belongs to one photo. */
  hold: string | null;
  /** S7: only benchmarks. */
  bench: boolean;
  /** S7: only problems the viewer saved. */
  saved: boolean;
  /** S7: only problems in this list. Never remembered: a list can be deleted. */
  inList: string | null;
  cursor: string | null;
};

const text = z.union([z.string(), z.number()]).transform(String);
const grade = text.pipe(z.string().regex(/^\d{1,2}$/)).transform(Number).pipe(z.number().int().min(0).max(MAX_BOULDER_GRADE));
const flag = text.pipe(z.enum(['0', '1'])).transform((v) => v === '1');
/** Trimmed and NFKC-folded; control and format characters (bidi, zero-width) are refused. */
const search = text
  .transform((s) => s.normalize('NFKC').trim())
  .pipe(z.string().min(1).max(SPRAY_SEARCH_MAX).refine((s) => !/[\p{Cc}\p{Cf}]/u.test(s)));
const footKey = text.pipe(
  z.string().refine((s) => (FOOT_KEYS as string[]).includes(s) || (s.startsWith('p:') && ID.test(s.slice(2)))),
) as unknown as z.ZodType<SprayBrowseFoot>;
const tagList = z
  .union([z.string(), z.array(z.string())])
  .transform((t) => (Array.isArray(t) ? t : [t]))
  .pipe(z.array(z.string().refine((t) => SETTER_TAGS.includes(t))).max(SPRAY_BROWSE_TAGS_MAX));

/** From `Object.fromEntries(searchParams)` with `tag` gathered into an array. Unknown keys are ignored. */
export const SprayBrowseQuerySchema = z
  .object({
    mine: flag.optional(),
    sort: z.enum(SPRAY_BROWSE_SORTS).optional(),
    gmin: grade.optional(),
    gmax: grade.optional(),
    vq: flag.optional(),
    foot: footKey.optional(),
    tag: tagList.optional(),
    setter: text.pipe(z.string().regex(ID)).optional(),
    q: search.optional(),
    sent: flag.optional(),
    liked: flag.optional(),
    hold: text.pipe(z.uuid()).transform((s) => s.toLowerCase()).optional(),
    bench: flag.optional(),
    saved: flag.optional(),
    in: text.pipe(z.uuid()).transform((s) => s.toLowerCase()).optional(),
    cursor: text.pipe(z.string().min(1).max(SPRAY_LIST_PARAM_MAX)).optional(),
  })
  .refine((o) => o.gmin === undefined || o.gmax === undefined || o.gmin <= o.gmax, { path: ['gmin'] })
  .transform(
    (o): SprayBrowseQuery => ({
      view: o.mine ? 'mine' : 'all',
      sort: o.sort ?? 'new',
      gmin: o.gmin ?? null,
      gmax: o.gmax ?? null,
      vq: o.vq ?? (o.gmin === undefined && o.gmax === undefined),
      foot: o.foot ?? null,
      tags: [...new Set(o.tag ?? [])],
      setter: o.setter ?? null,
      q: o.q ?? null,
      sent: o.sent === undefined ? null : o.sent ? 'sent' : 'unsent',
      liked: o.liked ?? false,
      hold: o.hold ?? null,
      bench: o.bench ?? false,
      saved: o.saved ?? false,
      inList: o.in ?? null,
      cursor: o.cursor ?? null,
    }),
  );

type Filter = Omit<SprayBrowseQuery, 'cursor'>;

/** The filter as request parameters, in one fixed order. */
const filterEntries = (q: Filter): [string, string][] => {
  const e: [string, string][] = [['mine', q.view === 'mine' ? '1' : '0'], ['sort', q.sort]];
  if (q.gmin !== null) e.push(['gmin', String(q.gmin)]);
  if (q.gmax !== null) e.push(['gmax', String(q.gmax)]);
  e.push(['vq', q.vq ? '1' : '0']);
  if (q.foot) e.push(['foot', q.foot]);
  for (const t of [...q.tags].sort()) e.push(['tag', t]);
  if (q.setter) e.push(['setter', q.setter]);
  if (q.q) e.push(['q', asciiLower(q.q.normalize('NFKC').trim())]);
  if (q.sent) e.push(['sent', q.sent === 'sent' ? '1' : '0']);
  if (q.liked) e.push(['liked', '1']);
  if (q.hold) e.push(['hold', q.hold]);
  if (q.bench) e.push(['bench', '1']);
  if (q.saved) e.push(['saved', '1']);
  if (q.inList) e.push(['in', q.inList]);
  return e;
};

/** The canonical text of one filter on one photo: the same filter gives the same string in any key order. Escaped as URLSearchParams does. */
export const browseKey = (photoId: string, q: Filter): string => new URLSearchParams([['photo', photoId], ...filterEntries(q)]).toString();

export function parseBrowseKey(key: string): { photoId: string; query: Filter } | null {
  if (key.length > SPRAY_LIST_PARAM_MAX) return null;
  const sp = new URLSearchParams(key);
  const photoId = sp.get('photo');
  if (!photoId || !ID.test(photoId)) return null;
  const raw: Record<string, string | string[]> = Object.fromEntries(sp);
  const tags = sp.getAll('tag');
  if (tags.length > 0) raw.tag = tags;
  const parsed = SprayBrowseQuerySchema.safeParse(raw);
  if (!parsed.success) return null;
  const { cursor: _cursor, ...query } = parsed.data;
  return { photoId, query: { ...query, tags: [...query.tags].sort(), q: query.q ? asciiLower(query.q) : null } };
}

/** The request parameters for one page of a filter. */
export const browseParams = (q: Filter, cursor?: string | null): URLSearchParams => {
  const sp = new URLSearchParams(filterEntries(q));
  if (cursor) sp.set('cursor', cursor);
  return sp;
};

// ---------- cursor ----------

/** `s` is the sort (or `mine`), `f` the filter hash, `k` the sort keys of the last row and `id` its id. Opaque to the phone, not signed. */
export type BrowseCursor = { v: 1; s: SprayBrowseSort | 'mine'; f: string; k: number[]; id: string };
const CursorSchema = z
  .strictObject({
    v: z.literal(1),
    s: z.enum([...SPRAY_BROWSE_SORTS, 'mine']),
    f: z.string().regex(/^[0-9a-f]{8}$/),
    k: z.array(z.number().int().min(-1).max(Number.MAX_SAFE_INTEGER)).min(1).max(2),
    id: z.string().regex(ID),
  })
  .refine((c) => c.k.length === (c.s === 'easy' || c.s === 'hard' ? 2 : 1));

export const encodeCursor = (c: BrowseCursor): string =>
  btoa(JSON.stringify(c)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function decodeCursor(s: string): BrowseCursor | null {
  try {
    const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
    const json = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const r = CursorSchema.safeParse(JSON.parse(json));
    return r.success ? (r.data as BrowseCursor) : null;
  } catch {
    return null;
  }
}

/** FNV-1a 32, as 8 hex characters. */
export const filterHash = (key: string): string => {
  let h = 0x811c9dc5;
  for (const b of new TextEncoder().encode(key)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
};

// ---------- cards ----------

export type CardHold = { h: string; r: SprayRole };
const CARD_ROLES: Record<string, SprayRole> = { s: 'start', h: 'hand', f: 'foot', t: 'finish' };

/** A card's marks: `group_concat` of a role letter (s, h, f, t) then the hold id. Empty when any part is malformed. */
export function decodeCardHolds(s: string): CardHold[] {
  if (s === '') return [];
  const out: CardHold[] = [];
  for (const part of s.split(',')) {
    const r = CARD_ROLES[part.charAt(0)];
    const h = part.slice(1);
    if (!r || !ID.test(h)) return [];
    out.push({ h, r });
  }
  return out;
}

export const SprayProblemCardSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  grade: z.number().int().nullable(),
  footRule: z.strictObject({ key: z.string(), text: z.string().nullable() }),
  tags: z.array(z.string()).max(SPRAY_PROBLEM_TAGS_MAX),
  status: z.enum(['draft', 'published']),
  hidden: z.boolean(),
  own: z.boolean(),
  setter: z.strictObject({ userId: z.string().nullable(), name: z.string() }).nullable(),
  publishedAt: z.number().nullable(),
  updatedAt: z.number(),
  /** Live holds only: role letter then hold id, comma-separated. */
  holds: z.string(),
  /** Holds of this problem taken off the wall since. */
  gone: z.number().int().min(0),
  /** S5: players with a live send of it. */
  sends: z.number().int().min(0),
  likes: z.number().int().min(0),
  /** The viewer has a live send of it. */
  sent: z.boolean(),
  liked: z.boolean(),
  /** S7: in its wall's benchmark list. */
  benchmark: z.boolean(),
  /** Comments the viewer would see in the problem's list. */
  comments: z.number().int().min(0).optional(),
  /** The setter's order by hold id, for the live holds that have one; absent when none do. */
  numbers: z.record(z.string(), z.number().int().min(1).max(SPRAY_PROBLEM_HOLDS_MAX)).optional(),
});
export const SprayProblemPageSchema = z.strictObject({
  items: z.array(SprayProblemCardSchema).max(SPRAY_BROWSE_PAGE),
  nextCursor: z.string().nullable(),
  total: z.number().int().min(0).nullable(),
});
export type SprayProblemCard = z.infer<typeof SprayProblemCardSchema>;
export type SprayProblemPage = z.infer<typeof SprayProblemPageSchema>;

// ---------- foot-rule presets ----------

export const FootPresetCreateSchema = z.strictObject({ label: z.string().trim().refine((s) => textProblem('footRule', s) === null) });
export const SprayFootPresetsSchema = z.strictObject({
  canEdit: z.boolean(),
  presets: z.array(z.strictObject({ id: z.string(), label: z.string().max(SPRAY_FOOT_RULE_TEXT_MAX) })),
});
export type SprayFootPresets = z.infer<typeof SprayFootPresetsSchema>;
