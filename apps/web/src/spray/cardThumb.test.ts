import type { Pt } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { thumbBox } from './cardThumb';

const photo = { width: 2000, height: 1500 };
const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const PAD = 0.12 * 1500;

describe('thumbBox', () => {
  it('is null with no holds or no points', () => {
    expect(thumbBox([], photo)).toBeNull();
    expect(thumbBox([[]], photo)).toBeNull();
  });
  it('pads the holds by 12% of the shorter side and is 3:4', () => {
    // Holds 400 x 600 px in the middle: padded to 640 x 840, widened (it is narrower than 3:4: 840 * 3/4 = 630 < 640) so grown in height.
    const b = thumbBox([rect(0.4, 0.3, 0.6, 0.7)], photo)!;
    expect(b.width / b.height).toBeCloseTo(3 / 4, 5);
    expect(b.width).toBeGreaterThanOrEqual(400 + 2 * PAD - 1e-6);
    expect(b.height).toBeGreaterThanOrEqual(600 + 2 * PAD - 1e-6);
    expect(b.x + b.width / 2).toBeCloseTo(1000, 3);
    expect(b.y + b.height / 2).toBeCloseTo(750, 3);
  });
  it('widens a narrow set to 3:4 around its centre', () => {
    // 100 x 800 px tall: padded 100 + 360 = 460 wide, 800 + 360 = 1160 tall, widened to 870 wide.
    const b = thumbBox([rect(0.45, 0.2, 0.5, 0.2 + 800 / 1500)], photo)!;
    expect(b.height).toBeCloseTo(1160, 3);
    expect(b.width).toBeCloseTo(870, 3);
    expect(b.x + b.width / 2).toBeCloseTo(0.475 * 2000, 3);
  });
  it('grows the height when the set is wide', () => {
    const b = thumbBox([rect(0.4, 0.45, 0.6, 0.55)], photo)!;
    expect(b.width).toBeCloseTo(400 + 2 * PAD, 3);
    expect(b.height).toBeCloseTo((b.width * 4) / 3, 3);
  });
  it('is at least the padding square for one tiny hold', () => {
    const b = thumbBox([rect(0.5, 0.5, 0.5001, 0.5001)], photo)!;
    expect(b.width).toBeGreaterThanOrEqual(2 * PAD);
    expect(b.height).toBeGreaterThanOrEqual(2 * PAD);
    expect(b.width / b.height).toBeCloseTo(3 / 4, 3);
  });
  it('stays inside the photo when the holds are at an edge', () => {
    for (const h of [rect(0, 0, 0.05, 0.05), rect(0.95, 0.95, 1, 1), rect(0, 0.95, 0.05, 1), rect(0.95, 0, 1, 0.05)]) {
      const b = thumbBox([h], photo)!;
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(2000 + 1e-6);
      expect(b.y + b.height).toBeLessThanOrEqual(1500 + 1e-6);
    }
  });
  it('shrinks to the photo when the holds span all of it, keeping every hold in', () => {
    const b = thumbBox([rect(0, 0, 1, 1)], photo)!;
    expect(b).toEqual({ x: 0, y: 0, width: 2000, height: 1500 });
  });
  it('uses every hold of the problem', () => {
    const one = thumbBox([rect(0.1, 0.1, 0.15, 0.15)], photo)!;
    const two = thumbBox([rect(0.1, 0.1, 0.15, 0.15), rect(0.8, 0.8, 0.85, 0.85)], photo)!;
    expect(two.width).toBeGreaterThan(one.width);
  });
});
