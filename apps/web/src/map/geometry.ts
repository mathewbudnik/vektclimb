// Pure map geometry shared by GymMap and the label tests: the floor plate, the world box
// and the view the map opens at for a given screen size.
import { projector, type View3 } from '@vekt/geometry';
import type { GymPayload } from '@vekt/shared';
import { fitView, zoomAt, type Box, type Pt, type View } from './model';

/** Screen space kept clear for the tier selector (top) and the readout (bottom). */
export const RESERVE_TOP = 64;
export const RESERVE_BOTTOM = 40;
export const GRID = 40; // floor grid pitch, plan units
export const SLAB = 10;
export const NARROW = 640;
export const PHONE_ZOOM = 1.5;

/** The map's fixed view for now; turning arrives later. */
export const MAP_VIEW: View3 = { angle: Math.PI / 4 };
export const project = projector;
const toView = projector(MAP_VIEW);
/** Plan point to screen through the same projector the walls use, so floor, zones and walls line up. */
export const iso = (x: number, y: number, z = 0): Pt => toView(x, y, z);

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

/** World box: the floor plate plus wall height above and slab below. */
export function worldOf(floor: FloorBox): Box {
  const c = [iso(floor.x0, floor.y0), iso(floor.x1, floor.y0), iso(floor.x1, floor.y1), iso(floor.x0, floor.y1)];
  const xs = c.map((p) => p[0]);
  const ys = c.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys) - 60, Math.max(...xs), Math.max(...ys) + SLAB];
}

/** The fit view for a screen size, and the view the map opens at (phones open a little closer). */
export function viewsFor(world: Box, size: [number, number], tv: boolean): { fit: View; open: View } {
  const rect: Box = tv ? [12, 12, size[0] - 12, size[1] - 12] : [12, RESERVE_TOP, size[0] - 12, size[1] - RESERVE_BOTTOM];
  const fit = fitView(world, rect, 0.04);
  const open = size[0] < NARROW ? zoomAt(fit, [(rect[0] + rect[2]) / 2, (rect[1] + rect[3]) / 2], PHONE_ZOOM, 0, 99) : fit;
  return { fit, open };
}

/** Label bounds in screen px: the map's drawing area minus the controls it keeps clear. */
export function labelBounds(size: [number, number], tv: boolean): Box {
  return tv ? [8, 8, size[0] - 8, size[1] - 8] : [8, RESERVE_TOP, size[0] - 8, size[1] - RESERVE_BOTTOM];
}
export type { Pt };
