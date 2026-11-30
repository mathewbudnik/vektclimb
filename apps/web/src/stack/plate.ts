import { divisionMeta, type GymPayload } from '@vekt/shared';
import { floorOf, project, worldAt } from '../map/geometry';
import { padEdges } from '../map/padEdges';
import { type Pt } from '../map/model';

/** The map turned a little off square, so each slab shows two sides and the stack reads in depth. */
export const VIEW = { angle: Math.PI / 8 };
export const SLAB = 14; // plane thickness, px: each division reads as a solid slab of the gym

export type Plate = ReturnType<typeof plateOf>;

/**
 * The gym's floor plate and walls at the map's own view, in unscaled local units (the plate's left
 * corner at x 0, its back corner at y 0). Walls rise above the plate's back edge by `rise`.
 */
export function plateOf(gym: GymPayload) {
  const f = floorOf(gym);
  const proj = project(VIEW);
  const ring = [proj(f.x0, f.y0), proj(f.x1, f.y0), proj(f.x1, f.y1), proj(f.x0, f.y1)];
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  const [ox, oy] = [Math.min(...xs), Math.min(...ys)];
  const world = worldAt(gym.walls, VIEW);
  const local = (x: number, y: number): Pt => {
    const p = proj(x, y);
    return [p[0] - ox, p[1] - oy];
  };
  const corners = ring.map(([x, y]) => [x - ox, y - oy] as Pt);
  const left = corners.reduce((a, b) => (b[0] < a[0] ? b : a));
  return {
    corners,
    ox,
    oy,
    width: Math.max(...xs) - ox,
    height: Math.max(...ys) - oy,
    rise: Math.max(0, oy - world[1]),
    leftY: left[1],
    lines: padEdges(gym.gym.floorLines, gym.walls.map((w) => w.polyline)),
    local,
  };
}

export const pt = (p: Pt) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;

/** The slab's visible sides, in plate units: an edge shows when its outward normal points down the screen. */
export function slabSides(plate: Plate): { a: Pt; b: Pt; left: boolean }[] {
  const ring = plate.corners;
  const mid: Pt = [ring.reduce((n, p) => n + p[0], 0) / 4, ring.reduce((n, p) => n + p[1], 0) / 4];
  return ring.flatMap((a, i) => {
    const b = ring[(i + 1) % 4]!;
    const nx = b[1] - a[1];
    const ny = a[0] - b[0];
    const out = nx * ((a[0] + b[0]) / 2 - mid[0]) + ny * ((a[1] + b[1]) / 2 - mid[1]) >= 0 ? 1 : -1;
    return ny * out > 1e-3 ? [{ a, b, left: nx * out < -1e-3 }] : [];
  });
}

export type InkState = 'full' | 'rest' | 'locked';

const mixed = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, var(--bg))`;

/** Slab colours for a floor, pre-mixed toward the background so no CSS filter is needed to fade it. */
export function slabInk(floor: number, state: InkState) {
  const m = divisionMeta(floor);
  if (state === 'full') return { top: m.topFill, left: m.rimLight, right: m.rimDark, stroke: m.accent, strokeWidth: 2.4 };
  const pct = state === 'rest' ? 55 : 30;
  return {
    top: mixed(m.topFill, pct),
    left: mixed(m.rimLight, pct),
    right: mixed(m.rimDark, pct),
    stroke: state === 'rest' ? mixed(m.accent, pct) : 'var(--hair)',
    strokeWidth: state === 'rest' ? 1.3 : 1,
  };
}
