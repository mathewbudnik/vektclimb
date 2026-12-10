// How tags read on screen. Kept apart from the API code so any screen can use it.
import { BUILTIN_TAGS, TAG_TYPES, TAG_TYPE_NAMES, type SetterTag, type TagType } from '@vekt/shared';

/** "holds-crimp" is shown "crimp"; "movement-drop-knee" "drop knee". */
export const tagLabel = (tag: string): string => tag.split('-').slice(1).join(' ');

/** A stored tag key's name from the gym's tags (removed ones too). A key the gym doesn't have: "Plastic tag 252" for an
 *  all-digit key from Plastic's import, a gym tag's key ("tag-…", before the tags load or if it is gone) "Gym tag", a
 *  skill id the skill words, and any other key as it is. */
export const tagName = (tags: SetterTag[], key: string): string =>
  tags.find((t) => t.key === key)?.name ?? (/^\d+$/.test(key) ? `Plastic tag ${key}` : key.startsWith('tag-') ? 'Gym tag' : key.includes('-') ? tagLabel(key) : key);

/** The 18 built-in tags as a gym's list, for before the gym's own tags load. */
export const BUILTIN_SETTER_TAGS: SetterTag[] = BUILTIN_TAGS.map((t) => ({ ...t, id: t.key, builtin: true, retired: false }));

export type TagGroup = { type: TagType; title: string; tags: SetterTag[] };

/** The groups that have tags, in Plastic's order. Removed tags are left out unless `keep` names them (a climb still has it). */
export function groupTags(tags: SetterTag[], { keep = [] }: { keep?: string[] } = {}): TagGroup[] {
  const shown = tags.filter((t) => !t.retired || keep.includes(t.key));
  return TAG_TYPES.map((type) => ({ type, title: TAG_TYPE_NAMES[type], tags: shown.filter((t) => t.type === type) })).filter((g) => g.tags.length > 0);
}
