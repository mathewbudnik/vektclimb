// The accent follows the wall you are on (owner, 2026-12-14). The colour table is packages/shared/src/wallTable.ts;
// this file only maps a shown wall name to its family. The CSS side is `--wall-accent-*` in styles/tokens.css.
// Separate from design/accent.ts, which is the app-wide accent.
import { accentFor, familyOfZone, gymFamily, plasticName, type GymSlug, type WallFamily } from '@vekt/shared';

/** The accent family of the wall (zone) a climber is on, or null for a gym whose wall colours aren't known yet. */
export function wallAccentOf(slug: GymSlug, wallName: string): WallFamily | null {
  return familyOfZone(slug, plasticName(wallName));
}

/** For a style prop: the CSS variable, so a theme can tune it. */
export const wallAccentVar = (a: WallFamily): string => `var(--wall-accent-${a})`;

/**
 * The one colour a gym's glass menus put on the picked row's tick and icon (owner 2026-12-15: wall colour on ticks and
 * icons only, no tinted rims or textures): the gym's main wall colour, or the app's own accent for a gym whose wall
 * colours aren't known yet (Memorial). The setter side keeps its indigo (setter.css: its accent is none of the zones').
 */
export function menuAccent(slug: GymSlug, setter = false): string {
  if (setter) return 'var(--setter-accent, var(--ink-yours-text))';
  const family = gymFamily(slug);
  return family ? accentFor(family) : 'var(--ink-yours-text)';
}
