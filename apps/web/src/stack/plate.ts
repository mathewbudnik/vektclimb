import { divisionMeta, type GymPayload } from '@vekt/shared';
import { floorOf, project, worldAt } from '../map/geometry';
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
    lines: gym.gym.floorLines,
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

export type InkState = 'full' | 'mine' | 'rest' | 'locked';

const mix = (c: string, pct: number, over = 'var(--bg)') => `color-mix(in srgb, ${c} ${pct}%, ${over})`;

/**
 * Slab colours for a floor. Every floor is made of its division: top, two sides in the division's light
 * and dark rims, and an etch colour for the gym plan engraved on its top. Your own floor takes an indigo
 * edge; floors above your peak print faded into the page. All opaque, no filters.
 */
export function slabInk(floor: number, state: InkState) {
  const m = divisionMeta(floor);
  const etch = m.dark ? m.rimLight : m.rimDark;
  if (state === 'full') return { top: m.topFill, left: m.rimLight, right: m.rimDark, stroke: m.accent, strokeWidth: 2.4, etch: m.accent };
  if (state === 'mine') return { top: m.topFill, left: m.rimLight, right: m.rimDark, stroke: 'var(--indigo)', strokeWidth: 2, etch };
  if (state === 'rest') return { top: m.topFill, left: m.rimLight, right: m.rimDark, stroke: m.accent, strokeWidth: 1, etch };
  return { top: mix(m.topFill, 45), left: mix(m.rimLight, 40), right: mix(m.rimDark, 45), stroke: mix(m.accent, 45), strokeWidth: 1, etch: mix(etch, 40) };
}

/**
 * The gym's plan engraved on a slab, in plate units: each wall's footprint and Plastic's traced floor
 * lines, as one path per kind. Worked out once per gym; every slab reuses the same strings.
 */
export function etching(gym: GymPayload, plate: Plate) {
  const line = (pts: Pt[], close: boolean) => pts.map((p, i) => `${i ? 'L' : 'M'}${pt(plate.local(p[0], p[1])).replace(',', ' ')}`).join('') + (close ? 'Z' : '');
  return {
    walls: gym.walls.map((w) => (w.zone?.length ? line(w.zone, true) : line(w.polyline, false))).join(''),
    floor: plate.lines.map((l) => line(l, false)).join(''),
  };
}
