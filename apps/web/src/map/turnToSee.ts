// A tapped wall that stands edge-on, faces away or sits behind another opens turned far enough to see its climbs.
import type { GymClimb, GymWall } from '@vekt/shared';
import { project } from './geometry';
import { toScreen } from './model';
import { paintOrder } from './paintOrder';
import { CLIMBS_K, coveredBy, rowRuns, type Run } from './rowLayout';
import { placeWall } from './viewWalls';

/** How near the count is taken, as an opened wall is drawn. */
const VIEW = { x: 0, y: 0, k: 3 };
/** Climbs that must be in sight are counted from as far out as climbs are drawn: a mark near an edge clears it last there. */
const FAR = { x: 0, y: 0, k: CLIMBS_K };
const STEP = Math.PI / 24;

/** A wall's rows at a turn of the map, and how many of its climbs can be seen there. */
function seenAt(walls: GymWall[], byWall: ReadonlyMap<string, GymClimb[]>, wallId: string, angle: number, include: (c: GymClimb) => boolean, must?: ReadonlySet<string>) {
  const placed = new Map(walls.map((w) => [w.id, placeWall(w, { angle }, { all: true })]));
  const painted = paintOrder([...placed.values()].map((p) => p.wall), { angle }).map((w) => placed.get(w.id)!);
  const runs = rowRuns(walls, new Map([[wallId, byWall.get(wallId) ?? []]]), painted, angle, include);
  const view = must ? FAR : VIEW;
  const covered = coveredBy(painted, view);
  const proj = project({ angle });
  const seen = runs.flatMap((r) => r.slots).filter((s) => (!must || must.has(s.id)) && s.seen && !covered(wallId, toScreen(view, proj(s.at[0], s.at[1], s.z)))).length;
  return { angle, runs, seen };
}

/** Whether one climb of a wall can be seen at a turn of the map. */
export const canSee = (walls: GymWall[], byWall: ReadonlyMap<string, GymClimb[]>, wallId: string, angle: number, include: (c: GymClimb) => boolean, id: string): boolean =>
  seenAt(walls, byWall, wallId, angle, include, new Set([id])).seen > 0;

/**
 * The turn a tapped wall opens at: the one the map is at while at least half of its climbs are in sight (a few more are
 * not worth spinning the gym for), else the smallest turn, either way, that shows two in three. Never more than a quarter
 * turn: where none of those does, the smallest that shows the most. `must`: only these climbs count, and
 * all of them have to be in sight; the rest still take their places, since a row is spaced by every climb on it.
 */
export function turnToSee(walls: GymWall[], byWall: ReadonlyMap<string, GymClimb[]>, wallId: string, from: number, include: (c: GymClimb) => boolean = () => true, must?: ReadonlySet<string>): { angle: number; runs: Run[]; seen: number } {
  let best = seenAt(walls, byWall, wallId, from, include, must);
  const all = best.runs.reduce((n, r) => n + (must ? r.slots.filter((s) => must.has(s.id)) : r.slots).length, 0);
  if (best.seen >= (must ? all : all / 2)) return best;
  for (let i = 1; i <= Math.round(Math.PI / 2 / STEP); i++)
    for (const way of [1, -1]) {
      const t = seenAt(walls, byWall, wallId, from + way * i * STEP, include, must);
      if (t.seen >= (must ? all : (all * 2) / 3)) return t;
      if (t.seen > best.seen) best = t;
    }
  return best;
}
