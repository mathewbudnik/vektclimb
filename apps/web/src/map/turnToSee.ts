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
function seenAt(walls: GymWall[], byWall: ReadonlyMap<string, GymClimb[]>, wallId: string, angle: number, include: (c: GymClimb) => boolean) {
  const placed = new Map(walls.map((w) => [w.id, placeWall(w, { angle }, { all: true })]));
  const painted = paintOrder([...placed.values()].map((p) => p.wall), { angle }).map((w) => placed.get(w.id)!);
  const runs = rowRuns(walls, new Map([[wallId, byWall.get(wallId) ?? []]]), painted, angle, include);
  const covered = coveredBy(painted, VIEW);
  const proj = project({ angle });
  const seen = runs.flatMap((r) => r.slots).filter((s) => s.seen && !covered(wallId, toScreen(VIEW, proj(s.at[0], s.at[1], s.z)))).length;
  return { angle, runs, seen };
}

/**
 * The turn a tapped wall opens at: the one the map is at while at least half the climbs any turn could show are in sight
 * (a few more are not worth spinning the gym for), else the smallest turn, either way, that shows nearly as many as any.
 */
export function turnToSee(walls: GymWall[], byWall: ReadonlyMap<string, GymClimb[]>, wallId: string, from: number, include: (c: GymClimb) => boolean = () => true): { angle: number; runs: Run[]; seen: number } {
  const now = seenAt(walls, byWall, wallId, from, include);
  const all = now.runs.reduce((n, r) => n + r.slots.length, 0);
  if (now.seen >= all / 2) return now;
  const turns = [now];
  for (let i = 1; i <= Math.round(Math.PI / STEP); i++)
    for (const way of [1, -1]) turns.push(seenAt(walls, byWall, wallId, from + way * i * STEP, include));
  const best = Math.max(...turns.map((t) => t.seen));
  if (now.seen >= best / 2) return now;
  return turns.find((t) => t.seen >= best * 0.9)!;
}
