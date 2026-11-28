// The words on a section badge: a short name and the holder's initials. Pure, so they are tested without a screen.
import { areaName } from './areaName';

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
