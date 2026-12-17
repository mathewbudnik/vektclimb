// The one-wall drawing's camera limits (setter/WallView3D.tsx), as pure maths on the map camera (map/camera.ts). The
// wall opens fitted to its area, clear of the turn buttons' corner; it can be zoomed in to five times that and out to
// a little less, and the middle of the screen never leaves the box round the wall (close in on a bent wall that box can
// still show bare floor; "Whole wall" brings it back).
import { cameraOf, type Camera } from '../map/camera';
import type { Box as WorldBox } from '../map/model';

type Pt = [number, number];
/** x, y, width, height, in projected units. */
export type Box = [number, number, number, number];

/** Room round the wall's faces, its zone and its climbs' spots, projected units. */
export const WALL_MARGIN = 14;
/** How far in a pinch may go, from the fitted zoom. */
export const ZOOM_IN = 5;
/** How far out, from the fitted zoom. */
export const ZOOM_OUT = 0.8;

/** The box round these projected points, with the margin. */
export function boxOf(points: Pt[]): Box {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const x0 = Math.min(...xs) - WALL_MARGIN;
  const y0 = Math.min(...ys) - WALL_MARGIN;
  return [x0, y0, Math.max(...xs) + WALL_MARGIN - x0, Math.max(...ys) + WALL_MARGIN - y0];
}

/** The zoom that fits `box` in the screen less `bottom` px kept clear at its foot (the turn buttons' row). */
export const fitZoom = (box: Box, screen: [number, number], bottom = 0): number => Math.min(screen[0] / box[2], Math.max(1, screen[1] - bottom) / box[3]);

/** The camera that shows `box`, drawn at `angle`, whole and centred in the screen less `bottom` px at its foot. */
export function fitWall(box: Box, angle: number, screen: [number, number], bottom = 0): Camera {
  const k = fitZoom(box, screen, bottom);
  const h = Math.max(1, screen[1] - bottom);
  return cameraOf({ k, x: (screen[0] - box[2] * k) / 2 - box[0] * k, y: (h - box[3] * k) / 2 - box[1] * k }, angle, screen);
}

/** What the camera may do at a turn whose box is `box`: where the screen's middle may go, and the zoom's two ends. */
export function wallLimits(box: Box, screen: [number, number], bottom = 0): { world: WorldBox; min: number; nearest: number } {
  const fit = fitZoom(box, screen, bottom);
  return { world: [box[0], box[1], box[0] + box[2], box[1] + box[3]], min: fit * ZOOM_OUT, nearest: fit * ZOOM_IN };
}
