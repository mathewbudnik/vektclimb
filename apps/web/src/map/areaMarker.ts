// What an area's marker on the map says: a short name, the holder's initials in their ink, who holds it
// in words, and one status (contested beats fading). Pure, so the words are tested without a screen.
import type { LayerStateDTO } from '@vekt/shared';
import { areaName } from './areaName';
import { subject, type Area, type Who } from './territoryCopy';

export type MarkerStatus = 'contested' | 'fading' | null;
export type Marker = {
  name: string;
  /** Null when nobody holds the area: the badge is an empty dashed circle. */
  initial: string | null;
  ink: 'c' | 'v' | 'k';
  holder: string;
  status: MarkerStatus;
};

/** The name under a marker: zone ranges and set names as they are, a mixed area by its first wall. */
export function markerName(raw: string): string {
  const name = areaName(raw);
  const more = / and (\S+) more$/.exec(name);
  return more ? name.slice(0, more.index) : name;
}

/** "L" for Lou, "LT" for Low Tide. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  return words
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
}

/** `layers`: the layer of each wall in the area at this tier (undefined where a wall has none). */
export function markerFor(area: Area, layers: (LayerStateDTO | undefined)[], who: Who): Marker {
  const status: MarkerStatus = layers.some((l) => l?.contested) ? 'contested' : layers.some((l) => l?.fading) ? 'fading' : null;
  const name = markerName(area.name);
  const h = area.holder;
  if (!h) return { name, initial: null, ink: 'k', holder: 'Open', status };
  const mine = who.mine !== null && h === who.mine;
  const solo = mine && !(who.crewed ?? who.sides[h]?.crew ?? false);
  return {
    name,
    initial: initials(who.sides[h]?.name ?? ''),
    ink: mine ? 'c' : 'v',
    holder: `${subject(h, who)} ${solo ? 'hold' : 'holds'}`,
    status,
  };
}
