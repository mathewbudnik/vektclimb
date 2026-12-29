// A tapped wall that stands edge-on, faces away or sits behind another opens turned far enough to see its climbs.
import type { GymClimb, GymWall } from '@vekt/shared';
import { project } from './geometry';
import { toScreen } from './model';
import { paintOrder } from './paintOrder';
import { coveredBy, rowRuns, type Run } from './rowLayout';
import { placeWall } from './viewWalls';

/** How near the count is taken, as an opened wall is drawn. */
const VIEW = { x: 0, y: 0, k: 3 };
const STEP = Math.PI / 24;

/** A wall's rows at a turn of the map, and how many of its climbs can be seen there. */
export function seenAt(walls: GymWall[], byWall: ReadonlyMap<string, GymClimb[]>, wallId: string, angle: number, include: (c: GymClimb) => boolean) {
  const placed = new Map(walls.map((w) => [w.id, placeWall(w, { angle }, { all: true })]));
  const painted = paintOrder([...placed.values()].map((p) => p.wall), { angle }).map((w) => placed.get(w.id)!);
  const runs = rowRuns(walls, new Map([[wallId, byWall.get(wallId) ?? []]]), painted, angle, include);
  const covered = coveredBy(painted, VIEW);
  const proj = project({ angle });
  const seen = runs.flatMap((r) => r.slots).filter((s) => s.seen && !covered(wallId, toScreen(VIEW, proj(s.at[0], s.at[1], s.z)))).length;
  return { angle, runs, seen };
}

/**
 * The turn a tapped wall opens at: the one the map is at while at least half of its climbs are in sight (a few more are
 * not worth spinning the gym for), else the smallest turn, either way, that shows two in three. Never more than a quarter
 * turn: where none of those does, the smallest that shows the most.
 */
export function turnToSee(walls: GymWall[], byWall: ReadonlyMap<string, GymClimb[]>, wallId: string, from: number, include: (c: GymClimb) => boolean = () => true): { angle: number; runs: Run[]; seen: number } {
  let best = seenAt(walls, byWall, wallId, from, include);
  const all = best.runs.reduce((n, r) => n + r.slots.length, 0);
  if (best.seen >= all / 2) return best;
  for (let i = 1; i <= Math.round(Math.PI / 2 / STEP); i++)
    for (const way of [1, -1]) {
      const t = seenAt(walls, byWall, wallId, from + way * i * STEP, include);
      if (t.seen >= (all * 2) / 3) return t;
      if (t.seen > best.seen) best = t;
    }
  return best;
}
