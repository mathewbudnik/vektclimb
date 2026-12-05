// Pure rules for the tag step: which climbs to ask about, in what order, and which skills to offer.
import { DNA_SKILLS, type Strand, type StyleId } from '@vekt/shared';
import type { Scoutable } from './scout';

/** How many skills a strand offers up front. */
const SHOWN = 3;

/**
 * The climbs still to tag, one at a time: the scout target (`firstId`) first, then hardest first
 * (ties in logged order), ungraded last. Already-tagged climbs are left out.
 */
export function tagOrder(
  climbs: Scoutable[],
  gradeOf: (s: Scoutable) => number | null,
  tagged: Set<string>,
  firstId: string | null,
): Scoutable[] {
  const rank = (s: Scoutable) => (s.clientId === firstId ? Infinity : (gradeOf(s) ?? -Infinity));
  return climbs
    .filter((s) => !tagged.has(s.clientId))
    .map((s, i) => ({ s, i, r: rank(s) }))
    .sort((a, b) => (a.r === b.r ? a.i - b.i : b.r - a.r))
    .map((x) => x.s);
}

/** Three skills for a strand: the climb's common ones, then the player's usual, then the strand's first skills. */
export function suggestions(strand: Strand, common: StyleId[], usual: StyleId[]): StyleId[] {
  const own = DNA_SKILLS[strand];
  const inStrand = (ids: StyleId[]) => ids.filter((id) => own.includes(id));
  return [...new Set([...inStrand(common), ...inStrand(usual), ...own])].slice(0, SHOWN);
}

/** "movement-drop-knee" reads "Drop knee". */
export function skillLabel(id: StyleId): string {
  const words = id.slice(id.indexOf('-') + 1).replace(/-/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}
