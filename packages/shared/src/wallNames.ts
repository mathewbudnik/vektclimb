// What climbers call the walls (owner, 2026-12-02). Plastic names every wall face ("Zone 15"); climbers
// name the six structures ("Comp Wall"). A Plastic wall is a piece of a named wall and keeps Plastic's
// number: "Comp Wall 15". Stored names stay Plastic's; these functions run where a name is shown.
// Names with no entry (other gyms, already-converted names) come back unchanged.
import type { GymSlug } from './gyms';
import { realGymSlug } from './practice';

interface NamedWall {
  name: string;
  /** Said with "the" in a sentence: "the Hummingbird", but "Geo". */
  the: boolean;
  /** Plastic wall name → piece name. */
  pieces: Record<string, string>;
}

const zones = (wall: string, from: number, to: number): Record<string, string> =>
  Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [`Zone ${from + i}`, `${wall} ${from + i}`]));

const NAMED_WALLS: Partial<Record<GymSlug, NamedWall[]>> = {
  sst: [
    { name: 'Comp Wall', the: true, pieces: zones('Comp Wall', 13, 18) },
    { name: 'Geo', the: false, pieces: zones('Geo', 19, 22) },
    { name: 'Hummingbird', the: true, pieces: zones('Hummingbird', 6, 12) },
    { name: 'Pearl', the: true, pieces: { Portside: 'Pearl Portside', Starboard: 'Pearl Starboard' } },
    { name: 'Arch', the: true, pieces: { Arch: 'Arch', ...zones('Arch', 1, 3) } },
    { name: 'Wave Wall', the: true, pieces: zones('Wave Wall', 4, 5) },
  ],
};

/** A gym's named walls; a practice copy has its real gym's. */
const namedWalls = (slug: string): NamedWall[] => NAMED_WALLS[realGymSlug(slug) as GymSlug] ?? [];

const JOINER = ' / ';
const parts = (raw: string) => raw.split(JOINER).map((p) => p.trim()).filter(Boolean);

/** A Plastic wall's name on screen: "Zone 15" → "Comp Wall 15". */
export function pieceName(slug: GymSlug | (string & {}), raw: string): string {
  const key = raw.trim();
  for (const w of namedWalls(slug)) if (key in w.pieces) return w.pieces[key]!;
  return raw;
}

/** The named wall a stored region is ("Zone 13 / Zone 14" → Comp Wall), or null when its walls aren't all pieces of one. */
export function namedWall(slug: GymSlug | (string & {}), rawRegion: string): { name: string; the: boolean } | null {
  const names = parts(rawRegion);
  const hit = namedWalls(slug).find((w) => names.length > 0 && names.every((n) => n in w.pieces));
  return hit ? { name: hit.name, the: hit.the } : null;
}

/** A stored region's name on screen: the named wall, else the stored name unchanged. */
export const regionName = (slug: GymSlug | (string & {}), raw: string): string => namedWall(slug, raw)?.name ?? raw;

/** For a name that may be a wall's or a region's (the worker's merged lookups): a joined name is a region, a single one a piece. */
export const displayName = (slug: GymSlug | (string & {}), raw: string): string => (parts(raw).length > 1 ? regionName(slug, raw) : pieceName(slug, raw));

const ALL = Object.values(NAMED_WALLS).flat();
const ARTICLE = new Map(ALL.map((w) => [w.name, w.the]));
const PIECES = new Set(ALL.flatMap((w) => Object.values(w.pieces)));
const PLASTIC = new Map(ALL.flatMap((w) => Object.entries(w.pieces).map(([raw, shown]) => [shown, raw] as const)));

/**
 * A shown name inside a sentence: "the Hummingbird", "Geo", "Comp Wall 15". Names outside the table
 * keep the older rule: a name ending in a number takes no article ("Zone 5"), any other does ("the Cave").
 */
export function withThe(shown: string, capital = false): string {
  const the = ARTICLE.get(shown) ?? (PIECES.has(shown) || /^the /i.test(shown) ? false : !/\d$/.test(shown));
  return the ? `${capital ? 'The' : 'the'} ${shown}` : shown;
}

/** As `withThe`, but only for walls in the table; any other name comes back as it is. For the worker's titles. */
export const theIfNamed = (shown: string, capital = false): string => (ARTICLE.get(shown) ? `${capital ? 'The' : 'the'} ${shown}` : shown);

/** Plastic's name for a shown piece name, for the two-character map tags, which stay Plastic's ("15", "PO"). */
export const plasticName = (shown: string): string => PLASTIC.get(shown) ?? shown;

/** The structure a Plastic wall belongs to and its left-to-right place in it; a wall outside the table is its own structure at order 0. */
export function structureOf(slug: GymSlug | (string & {}), rawWallName: string): { name: string; order: number } {
  const key = rawWallName.trim();
  for (const w of namedWalls(slug)) {
    const order = Object.keys(w.pieces).indexOf(key);
    if (order >= 0) return { name: w.name, order };
  }
  return { name: rawWallName, order: 0 };
}
