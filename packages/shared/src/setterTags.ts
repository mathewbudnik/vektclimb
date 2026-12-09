// A gym's climb tags, like Plastic's Settings → Tags: VEKT's 18 skills built in, plus the gym's own (League Boulder,
// Two-handed Start …). Each sits in a group and has a colour and one of Plastic's 24 icons.
// Climbs store a tag's `key`: a built-in's key is its skill id (climber DNA reads those), a gym tag's is "tag-<uuid>",
// so renaming a tag never changes what climbs hold.
import { z } from 'zod';

/** Plastic's tag groups that gyms use, in the order the climb dialog lists them. */
export const TAG_TYPES = ['custom', 'general', 'movement', 'grip', 'footwork', 'style'] as const;
export type TagType = (typeof TAG_TYPES)[number];
export const TAG_TYPE_NAMES: Record<TagType, string> = {
  custom: 'Custom',
  general: 'General',
  movement: 'Movement',
  grip: 'Grip',
  footwork: 'Footwork',
  style: 'Style',
};

/** Plastic's 24 tag icons, by its Font Awesome names, so an import from Plastic keeps them. */
export const TAG_ICONS = [
  'certificate', 'ribbon', 'circle', 'heart', 'bookmark', 'star', 'shoe-prints', 'child',
  'hand-lizard', 'hand-paper', 'hand-rock', 'hand-spock', 'arrow-up', 'arrow-down', 'dove', 'dumbbell',
  'brain', 'bomb', 'screwdriver', 'comment-dots', 'clock', 'bug', 'check', 'bolt',
] as const;
export type TagIcon = (typeof TAG_ICONS)[number];

/** Colours the tag form offers first; any colour can still be picked. */
export const TAG_COLORS = ['#d14343', '#e07b24', '#d9a400', '#3c9a5f', '#2f7fd1', '#6e56cf', '#c2469b', '#6b7280'] as const;

type Builtin = { key: string; name: string; type: TagType; color: string; icon: TagIcon; sort: number };
const group = (type: TagType, color: string, icon: TagIcon, tags: [string, string][], from: number): Builtin[] =>
  tags.map(([key, name], i) => ({ key, name, type, color, icon, sort: from + i }));

/** The 18 skills, as every gym's built-in tags. Migration 0056 seeds the same rows. */
export const BUILTIN_TAGS: Builtin[] = [
  ...group('movement', '#2f7fd1', 'child', [['movement-mantle', 'Mantle'], ['movement-compression', 'Compression'], ['movement-dyno', 'Dyno']], 0),
  ...group('grip', '#e07b24', 'hand-paper', [['holds-jug', 'Jug'], ['holds-sidepull', 'Sidepull'], ['holds-crimp', 'Crimp'], ['holds-pinch', 'Pinch'], ['holds-sloper', 'Sloper'], ['holds-pocket', 'Pocket']], 10),
  ...group('footwork', '#3c9a5f', 'shoe-prints', [['movement-drop-knee', 'Drop knee'], ['movement-heel-hook', 'Heel hook'], ['movement-toe-hook', 'Toe hook']], 20),
  ...group('style', '#6e56cf', 'arrow-up', [['terrain-slab', 'Slab'], ['terrain-vert', 'Vertical'], ['terrain-dihedral', 'Dihedral'], ['terrain-arete', 'Arête'], ['terrain-overhang', 'Overhang'], ['terrain-roof', 'Roof']], 30),
];

export const isBuiltinKey = (key: string): boolean => BUILTIN_TAGS.some((t) => t.key === key);

export const SetterTagSchema = z.object({
  id: z.string(),
  /** What climbs store. */
  key: z.string(),
  name: z.string(),
  type: z.enum(TAG_TYPES),
  color: z.string(),
  icon: z.enum(TAG_ICONS),
  /** One of the 18 skills: colour and icon can change, name and group can't, and it can't be removed. */
  builtin: z.boolean(),
  /** Removed: pickers leave it out, climbs that have it still show its name. */
  retired: z.boolean(),
});
export type SetterTag = z.infer<typeof SetterTagSchema>;

/** POST /gyms/:slug/tags and PUT /gyms/:slug/tags/:id. */
export const GymTagBodySchema = z.object({
  name: z.string().trim().min(1).max(30),
  type: z.enum(TAG_TYPES),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).transform((c) => c.toLowerCase()),
  icon: z.enum(TAG_ICONS),
});
export type GymTagBody = z.infer<typeof GymTagBodySchema>;
