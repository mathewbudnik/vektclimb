import { describe, expect, it } from 'vitest';
import { projector } from '@vekt/geometry';
import { clampCamera, planUnder, viewOf } from '../map/camera';
import { toScreen } from '../map/model';
import { ZOOM_IN, ZOOM_OUT, boxOf, fitWall, fitZoom, wallLimits, type Box } from './wallCamera';

const screen: [number, number] = [390, 422];
const box: Box = boxOf([[100, 50], [300, 50], [300, 120], [100, 120]]);

describe('the wall camera', () => {
  it('opens with the whole wall inside the drawing, above the strip kept for the turn buttons', () => {
    const angle = Math.PI / 4;
    const cam = fitWall(box, angle, screen, 60);
    const v = viewOf(cam, screen);
    const corners: [number, number][] = [[box[0], box[1]], [box[0] + box[2], box[1]], [box[0], box[1] + box[3]], [box[0] + box[2], box[1] + box[3]]];
    for (const c of corners) {
      const [x, y] = toScreen(v, c);
      expect(x).toBeGreaterThanOrEqual(-1e-6);
      expect(x).toBeLessThanOrEqual(screen[0] + 1e-6);
      expect(y).toBeGreaterThanOrEqual(-1e-6);
      expect(y).toBeLessThanOrEqual(screen[1] - 60 + 1e-6);
    }
    expect(cam.angle).toBe(angle);
    expect(cam.k).toBeCloseTo(fitZoom(box, screen, 60), 9);
  });

  it('zooms from a little under the fitted view to five times it, and the fitted view itself is left alone', () => {
    const cam = fitWall(box, 0.3, screen, 60);
    const l = wallLimits(box, screen, 60);
    expect(l.min).toBeCloseTo(cam.k * ZOOM_OUT, 9);
    expect(l.nearest).toBeCloseTo(cam.k * ZOOM_IN, 9);
    const opts = { min: l.min, nearest: l.nearest };
    expect(clampCamera(cam, l.world, screen, opts)).toBe(cam);
    expect(clampCamera({ ...cam, k: cam.k * 50 }, l.world, screen, opts).k).toBeCloseTo(l.nearest, 9);
    expect(clampCamera({ ...cam, k: cam.k / 50 }, l.world, screen, opts).k).toBeCloseTo(l.min, 9);
  });

  it('never lets the wall be panned away: the middle of the drawing stays over its box', () => {
    const cam = fitWall(box, 0, screen);
    const l = wallLimits(box, screen);
    const far = clampCamera({ ...cam, cx: cam.cx + 5000, cy: cam.cy - 5000 }, l.world, screen, { min: l.min, nearest: l.nearest });
    const [x, y] = projector({ angle: 0 })(...planUnder(far, screen, [screen[0] / 2, screen[1] / 2]));
    expect(x).toBeGreaterThanOrEqual(box[0] - 1e-6);
    expect(x).toBeLessThanOrEqual(box[0] + box[2] + 1e-6);
    expect(y).toBeGreaterThanOrEqual(box[1] - 1e-6);
    expect(y).toBeLessThanOrEqual(box[1] + box[3] + 1e-6);
  });
});
