// The accent follows the wall you are on (owner, 2026-12-14): turquoise on Comp Wall, Geo and Arch, sky blue on
// Hummingbird and Wave Wall, near-white on Pearl. Values from the halftone-map lab (colour6.ts, "medium"): the photo
// colours in docs/reference/sst-wall-colours with their hue kept and their lightness raised to read on a dark map.
// The CSS side is `--wall-accent-*` in styles/tokens.css. Separate from design/accent.ts, which is the app-wide accent.
import { plasticName, structureOf, type GymSlug } from '@vekt/shared';

export type WallAccent = 'turquoise' | 'sky' | 'pearl';

export const WALL_ACCENT_HEX: Record<WallAccent, string> = {
  turquoise: '#79C1B4',
  sky: '#7FBAD9',
  pearl: '#DBD7D2',
};

const BY_STRUCTURE: Partial<Record<GymSlug, Record<string, WallAccent>>> = {
  sst: { 'Comp Wall': 'turquoise', Geo: 'turquoise', Arch: 'turquoise', Hummingbird: 'sky', 'Wave Wall': 'sky', Pearl: 'pearl' },
};

/** The accent of the structure a wall belongs to, or null for a gym whose wall colours aren't known yet. */
export function wallAccentOf(slug: GymSlug, wallName: string): WallAccent | null {
  const { name } = structureOf(slug, plasticName(wallName));
  return BY_STRUCTURE[slug]?.[name] ?? null;
}

/** For a style prop: the CSS variable, so a theme can tune it. */
export const wallAccentVar = (a: WallAccent): string => `var(--wall-accent-${a})`;
