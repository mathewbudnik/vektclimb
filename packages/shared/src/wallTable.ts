// One table for wall structure and colour (owner, 2026-12-14). A gym's structures are its named walls ("Comp Wall"),
// each made of numbered zones (Plastic wall rows) and each in one colour family. wallNames.ts (names on screen),
// apps/web/src/map/wallColours.ts (wall paint) and the dark-map accents all read from here.
import type { GymSlug } from './gyms';

/** A wall colour family, named for the real paint (Silver Street photos in docs/reference/sst-wall-colours). */
export type WallFamily = 'turquoise' | 'sky' | 'pearl' | 'maroon' | 'grey';

/** How strong an accent reads: soft for edges, medium for the main mark, top for a wall's top face. */
export type AccentStrength = 'soft' | 'medium' | 'top';

/**
 * Accents for a dark map: the paint's hue kept, lightness raised to read on a dark floor, chroma held well under the
 * hold marks (OKLCH C 0.13 to 0.21). Turquoise, sky and pearl are the halftone lab's round 6 values (colour6.ts).
 * Maroon and grey are Katy's (no photos yet, so picked by eye to sit at the same lightness and chroma):
 * maroon h15 L0.67/0.72/0.58 C0.05/0.08/0.07, grey h260 L0.70/0.76/0.62 C0.008/0.010/0.008.
 */
export const WALL_ACCENTS: Readonly<Record<WallFamily, Readonly<Record<AccentStrength, string>>>> = {
  turquoise: { soft: '#80A8A0', medium: '#79C1B4', top: '#579388' },
  sky: { soft: '#83A4B6', medium: '#7FBAD9', top: '#5D8DA7' },
  pearl: { soft: '#BAB7B3', medium: '#DBD7D2', top: '#ADAAA6' },
  maroon: { soft: '#B2898B', medium: '#D29094', top: '#9F696D' },
  grey: { soft: '#9B9FA3', medium: '#ADB1B8', top: '#83868B' },
};

export interface WallStructure {
  name: string;
  /** Said with "the" in a sentence: "the Hummingbird", but "Geo". */
  the: boolean;
  family: WallFamily;
  /** Plastic wall (zone) name → name shown for it, left to right. */
  pieces: Record<string, string>;
}

export interface GymWalls {
  structures: WallStructure[];
  /** The family of a wall that belongs to no listed structure. */
  defaultFamily?: WallFamily;
  /** The family of a top-out. */
  topOutFamily?: WallFamily;
}

const zones = (wall: string, from: number, to: number): Record<string, string> =>
  Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [`Zone ${from + i}`, `${wall} ${from + i}`]));

export const GYM_WALLS: Readonly<Record<GymSlug, GymWalls>> = {
  sst: {
    structures: [
      { name: 'Comp Wall', the: true, family: 'turquoise', pieces: zones('Comp Wall', 13, 18) },
      { name: 'Geo', the: false, family: 'turquoise', pieces: zones('Geo', 19, 22) },
      { name: 'Hummingbird', the: true, family: 'sky', pieces: zones('Hummingbird', 6, 12) },
      { name: 'Pearl', the: true, family: 'pearl', pieces: { Portside: 'Pearl Portside', Starboard: 'Pearl Starboard' } },
      { name: 'Arch', the: true, family: 'turquoise', pieces: { Arch: 'Arch', ...zones('Arch', 1, 3) } },
      { name: 'Wave Wall', the: true, family: 'sky', pieces: zones('Wave Wall', 4, 5) },
    ],
  },
  // Memorial's wall colours have not been given.
  memorial: { structures: [] },
  // Katy's colours are known (walls maroon, top-out grey) but its structures are not listed yet.
  katy: { structures: [], defaultFamily: 'maroon', topOutFamily: 'grey' },
};

const structuresOf = (slug: GymSlug): WallStructure[] => GYM_WALLS[slug]?.structures ?? [];

/** The structure a Plastic wall (zone) belongs to and its left-to-right place in it, or null when it is in none. */
export function structureOfZone(slug: GymSlug, rawZone: string): { name: string; order: number } | null {
  const key = rawZone.trim();
  for (const s of structuresOf(slug)) {
    const order = Object.keys(s.pieces).indexOf(key);
    if (order >= 0) return { name: s.name, order };
  }
  return null;
}

/** A structure's colour family, or null when the gym has no structure of that name. */
export const familyOfStructure = (slug: GymSlug, structure: string): WallFamily | null =>
  structuresOf(slug).find((s) => s.name === structure)?.family ?? null;

/** A zone's colour family: its structure's, else the gym's default, else null (no colours given). */
export function familyOfZone(slug: GymSlug, rawZone: string): WallFamily | null {
  const structure = structureOfZone(slug, rawZone);
  return (structure && familyOfStructure(slug, structure.name)) ?? GYM_WALLS[slug]?.defaultFamily ?? null;
}

/**
 * A gym's one colour family (owner 2026-12-15: the picked row's tick and icon in a glass menu take the gym's wall
 * colour): the family most of its structures share (ties go to the first listed), else its default family, else null
 * (no colours given). Silver Street is turquoise (Comp Wall, Geo, Arch), Katy maroon.
 */
export function gymFamily(slug: GymSlug): WallFamily | null {
  const count = new Map<WallFamily, number>();
  for (const s of structuresOf(slug)) count.set(s.family, (count.get(s.family) ?? 0) + 1);
  let best: WallFamily | null = null;
  for (const [family, n] of count) if (best === null || n > count.get(best)!) best = family;
  return best ?? GYM_WALLS[slug]?.defaultFamily ?? null;
}

/** A family's dark-map accent as a hex colour. */
export const accentFor = (family: WallFamily, strength: AccentStrength = 'medium'): string => WALL_ACCENTS[family][strength];
