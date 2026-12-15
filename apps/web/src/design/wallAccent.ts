// The accent follows the wall you are on (owner, 2026-12-14). The colour table is packages/shared/src/wallTable.ts;
// this file only maps a shown wall name to its family. The CSS side is `--wall-accent-*` in styles/tokens.css.
// Separate from design/accent.ts, which is the app-wide accent.
import { familyOfZone, plasticName, type GymSlug, type WallFamily } from '@vekt/shared';

/** The accent family of the wall (zone) a climber is on, or null for a gym whose wall colours aren't known yet. */
export function wallAccentOf(slug: GymSlug, wallName: string): WallFamily | null {
  return familyOfZone(slug, plasticName(wallName));
}

/** For a style prop: the CSS variable, so a theme can tune it. */
export const wallAccentVar = (a: WallFamily): string => `var(--wall-accent-${a})`;
