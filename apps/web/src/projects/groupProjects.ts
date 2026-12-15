// Open projects grouped for the glass Projects sheet (map-first, 2026-12-14): by gym, then by wall. Pure, so tested.
import type { GymSlug, ProjectRow } from '@vekt/shared';
import { GYM_TZ } from '../feed/cards/parts';
import { ordinal } from '../log/TickRows';
import { shortDate as zoneDate } from '../map/territoryCopy';

export type WallGroup = { wallId: string; wall: string; rows: ProjectRow[] };
export type GymGroup = { gym: GymSlug; walls: WallGroup[] };

/**
 * Projects by gym (the gym you're at first, then the others as they come) and, inside a gym, by wall in the order the
 * rows arrive (the server sends the newest project first, so the wall you added to last leads).
 */
export function groupProjects(rows: readonly ProjectRow[], current: GymSlug | null): GymGroup[] {
  const gyms = new Map<GymSlug, Map<string, WallGroup>>();
  for (const r of rows) {
    let walls = gyms.get(r.gym);
    if (!walls) gyms.set(r.gym, (walls = new Map()));
    let wall = walls.get(r.wallId);
    if (!wall) walls.set(r.wallId, (wall = { wallId: r.wallId, wall: r.wall, rows: [] }));
    wall.rows.push(r);
  }
  const out = [...gyms].map(([gym, walls]) => ({ gym, walls: [...walls.values()] }));
  const here = out.findIndex((g) => g.gym === current);
  if (here > 0) out.unshift(...out.splice(here, 1));
  return out;
}

/** "12 Nov": a set or send date in the gyms' zone, as the wall sheet writes its set date, so a send on a Houston evening keeps its day. */
export const shortDate = (ms: number): string => zoneDate(ms, GYM_TZ);

/** A sent project's try: "Flash" for the first, "6th try" after; null when unknown. */
export const sentTry = (n: number | null): string | null => (n === null ? null : n === 1 ? 'Flash' : `${ordinal(n)} try`);
