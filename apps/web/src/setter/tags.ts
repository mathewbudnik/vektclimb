// How tags read on screen. Kept apart from the API code so any screen can use it.
import { TAG_TYPES, TAG_TYPE_NAMES, type SetterTag, type TagType } from '@vekt/shared';

/** "holds-crimp" is shown "crimp"; "movement-drop-knee" "drop knee". */
export const tagLabel = (tag: string): string => tag.split('-').slice(1).join(' ');

/** A stored tag key's name from the gym's tags (removed ones too); before those load, the skill words. */
export const tagName = (tags: SetterTag[], key: string): string => tags.find((t) => t.key === key)?.name ?? tagLabel(key);

export type TagGroup = { type: TagType; title: string; tags: SetterTag[] };

/** The groups that have tags, in Plastic's order. Removed tags are left out unless `keep` names them (a climb still has it). */
export function groupTags(tags: SetterTag[], { keep = [] }: { keep?: string[] } = {}): TagGroup[] {
  const shown = tags.filter((t) => !t.retired || keep.includes(t.key));
  return TAG_TYPES.map((type) => ({ type, title: TAG_TYPE_NAMES[type], tags: shown.filter((t) => t.type === type) })).filter((g) => g.tags.length > 0);
}
