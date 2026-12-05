// Pure map geometry shared by GymMap and the label tests: the floor plate, the world box
// and the view the map opens at for a given screen size.
import { projector, wallParts, type View3 } from '@vekt/geometry';
import type { GymPayload, GymWall } from '@vekt/shared';
import { fitView, type Box, type Pt, type View } from './model';

/** Screen space kept clear for the tier selector (top) and the readout (bottom). */
export const RESERVE_TOP = 64;
export const RESERVE_BOTTOM = 40;
export const GRID = 40; // floor grid pitch, plan units
export const SLAB = 10;
export const NARROW = 640;

/** The view the map opens at; the camera turns away from it and the compass returns to it. */
export const MAP_VIEW: View3 = { angle: Math.PI / 4 };
export const project = projector;

/** Plan-space floor plate around every wall, snapped to the grid. */
export function floorOf(payload: GymPayload) {
  const all = payload.walls.flatMap((w) => w.polyline);
  const snap = (n: number, up: boolean) => (up ? Math.ceil(n / GRID) : Math.floor(n / GRID)) * GRID;
  const x0 = snap(Math.min(...all.map((p) => p[0])) - 12, false);
  const y0 = snap(Math.min(...all.map((p) => p[1])) - 12, false);
  const x1 = snap(Math.max(...all.map((p) => p[0])) + 12, true);
  const y1 = snap(Math.max(...all.map((p) => p[1])) + 12, true);
  return { x0, y0, x1, y1 };
}
export type FloorBox = ReturnType<typeof floorOf>;

const MARGIN = 16;
const LIFT = 8;

/** World box: the placed walls' projected boxes, with a margin and room for the selection lift. */
export function worldOf(walls: { iso: { bbox: Box } }[]): Box {
  const b = walls.map((w) => w.iso.bbox);
  return [
    Math.min(...b.map((x) => x[0])) - MARGIN,
    Math.min(...b.map((x) => x[1])) - MARGIN - LIFT,
    Math.max(...b.map((x) => x[2])) + MARGIN,
    Math.max(...b.map((x) => x[3])) + MARGIN,
  ];
}

const RIB_RISE = 16;

/**
 * The world box at any angle, straight from the plan: every wall's corners at the floor and at the
 * top, projected. Cheap enough to run on every pointer move while turning, and the same box
 * `worldOf` finds from placed walls (faces and anchors lie inside the prisms; pins are not in the box).
 */
export function worldAt(walls: GymWall[], view: View3): Box {
  const proj = projector(view);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const w of walls) {
    for (const part of wallParts(w)) {
      const pts = part.kind === 'block' ? part.poly : part.line;
      const top = w.prism.height + (part.kind === 'rib' ? RIB_RISE : 0);
      for (const [x, y] of pts) {
        for (const z of [0, top]) {
          const [sx, sy] = proj(x, y, z);
          x0 = Math.min(x0, sx);
          x1 = Math.max(x1, sx);
          y0 = Math.min(y0, sy);
          y1 = Math.max(y1, sy);
        }
      }
    }
  }
  return [x0 - MARGIN, y0 - MARGIN - LIFT, x1 + MARGIN, y1 + MARGIN];
}

/** The fit view for a screen size, and the view the map opens at (the same: the whole gym). */
/** `reserve`: extra px kept clear at the bottom, for a sheet that stays up over the map. */
export function viewsFor(world: Box, size: [number, number], tv: boolean, reserve = 0): { fit: View; open: View } {
  const rect: Box = tv ? [12, 12, size[0] - 12, size[1] - 12] : [12, RESERVE_TOP, size[0] - 12, size[1] - RESERVE_BOTTOM - reserve];
  const fit = fitView(world, rect, 0.04);
  // Every wall is on screen at the opening view, phones included.
  return { fit, open: fit };
}

/** Label bounds in screen px: the map's drawing area minus the controls it keeps clear. */
export function labelBounds(size: [number, number], tv: boolean): Box {
  return tv ? [8, 8, size[0] - 8, size[1] - 8] : [8, RESERVE_TOP, size[0] - 8, size[1] - RESERVE_BOTTOM];
}
export type { Pt };
