// Twin climbs (roadmap 1.7): two climbs on one wall with the same grade and holds read the same in the list.
// Each twin gets its pin's number, counted along the wall in the order the map draws the pins, so the row
// and the pin on the wall carry the same number. A climb with no twin gets none.
import type { GymClimb } from '@vekt/shared';

const looks = (c: GymClimb) => `${c.grade}|${c.holdColor.toLowerCase()}|${c.holdColor2?.toLowerCase() ?? ''}`;

/** `wallClimbs` in the wall's pin order (climbsByWall); returns each twin's 1-based pin number. */
export function twinNumbers(wallClimbs: GymClimb[]): Map<string, number> {
  const count = new Map<string, number>();
  for (const c of wallClimbs) count.set(looks(c), (count.get(looks(c)) ?? 0) + 1);
  const out = new Map<string, number>();
  wallClimbs.forEach((c, i) => {
    if ((count.get(looks(c)) ?? 0) > 1) out.set(c.id, i + 1);
  });
  return out;
}
