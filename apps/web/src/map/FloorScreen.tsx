// The floor's halftone: VEKT's print screen laid on the floor plate in plan space, one lozenge per
// half-grid crossing, swelling toward the walls and gone on open floor. Each lozenge is a square of the
// plan lattice turned 45°, so it is projected with the floor and pans, zooms and turns with the map.
// One plain filled path: no pattern, mask, filter or blend.
import { memo } from 'react';
import { GRID, type FloorBox } from './geometry';
import type { Pt } from './model';

/** Lozenges reach this far (plan units) from a wall's base, shrinking to nothing at the edge. */
const REACH = GRID * 1.5;
const PITCH = GRID / 2;
/** Half-diagonal of the biggest lozenge, at the wall itself. */
const MAX = PITCH * 0.42;

const segDist = (p: Pt, a: Pt, b: Pt) => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};

/** Plan-space screen cells: centre and half-diagonal, inside the plate and within REACH of a wall. */
export function floorScreen(floor: FloorBox, walls: Pt[][]): [number, number, number][] {
  const segs = walls.flatMap((line) => line.slice(1).map((b, i): [Pt, Pt] => [line[i]!, b]));
  const out: [number, number, number][] = [];
  for (let x = floor.x0 + PITCH; x < floor.x1; x += PITCH) {
    for (let y = floor.y0 + PITCH; y < floor.y1; y += PITCH) {
      let d = Infinity;
      for (const [a, b] of segs) d = Math.min(d, segDist([x, y], a, b));
      const r = MAX * (1 - d / REACH);
      if (r > 1.5) out.push([x, y, r]);
    }
  }
  return out;
}

/** The cells depend on the plan only: worked out once per floor plate, re-projected on every turn. */
const cache = new WeakMap<FloorBox, [number, number, number][]>();
/** A wall's base is its polyline; the floor-only map (loading, offline) has just the zones, so it uses their edges. */
type Wall = { polyline?: Pt[]; zone?: Pt[] | null };
const cellsFor = (floor: FloorBox, walls: Wall[]) => {
  let c = cache.get(floor);
  if (!c) cache.set(floor, (c = floorScreen(floor, walls.map((w) => w.polyline ?? (w.zone ? [...w.zone, w.zone[0]!] : [])))));
  return c;
};

/** Tenths are plenty at any zoom the map reaches; rounding is cheaper than toFixed on a turn frame. */
const f = (p: Pt) => `${Math.round(p[0] * 10) / 10} ${Math.round(p[1] * 10) / 10}`;

export const FloorScreen = memo(function FloorScreen({ floor, walls, at }: { floor: FloorBox; walls: Wall[]; at: (x: number, y: number) => Pt }) {
  // The projection is affine: project each centre once and offset it by the projected half-diagonals.
  const o = at(0, 0);
  const ex = at(1, 0);
  const ey = at(0, 1);
  const [ux, uy, vx, vy] = [ex[0] - o[0], ex[1] - o[1], ey[0] - o[0], ey[1] - o[1]];
  let d = '';
  for (const [x, y, r] of cellsFor(floor, walls)) {
    const c = at(x, y);
    d += `M${f([c[0] - r * ux, c[1] - r * uy])}L${f([c[0] - r * vx, c[1] - r * vy])}L${f([c[0] + r * ux, c[1] + r * uy])}L${f([c[0] + r * vx, c[1] + r * vy])}Z`;
  }
  return <path data-floor-screen aria-hidden="true" d={d} fill="var(--screen)" pointerEvents="none" />;
});
