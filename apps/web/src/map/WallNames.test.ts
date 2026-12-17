import { describe, expect, it } from 'vitest';
import type { Box, Pt } from './model';
import { distTo, placeLabel } from './WallNames';

// An L-shaped structure (Comp Wall at Silver Street): a long arm along the bottom and one up the right side. The middle of
// its bounding box, and the spots beside it, are empty floor, where another structure's walls can be.
const bottom: Pt[] = [[100, 290], [400, 290], [400, 300], [100, 300]];
const right: Pt[] = [[390, 0], [400, 0], [400, 300], [390, 300]];
const box: Box = [100, 0, 400, 300];
const size: [number, number] = [500, 420];

describe('placeLabel', () => {
  it('keeps a structure name beside one of its own walls, not in the empty middle of an L', () => {
    // Above it is the top bar, below and to the right other walls' boxes: by overlap alone the name goes left of the box's
    // middle, (x0 - w/2 - 6, 150), out on the empty floor.
    const taken: Box[] = [[0, 0, 500, 20], [0, 304, 500, 420], [404, 0, 500, 420]];
    const near = distTo([bottom, right]);
    expect(near(placeLabel(box, 80, taken, size)!, 80)).toBeGreaterThan(24);
    expect(near(placeLabel(box, 80, taken, size, { near })!, 80)).toBeLessThanOrEqual(24);
  });

  it('never puts a name on the top bar or the dock, and leaves it out when no spot is near and clear', () => {
    const near = distTo([bottom, right]);
    const bar: Box = [0, 0, 500, 88];
    const dock: Box = [0, 304, 500, 420];
    const at = placeLabel(box, 80, [], size, { near, reserved: [bar, dock] })!;
    const r: Box = [at[0] - 40, at[1] - 10, at[0] + 40, at[1] + 10];
    for (const b of [bar, dock]) expect(r[3] <= b[1] || r[1] >= b[3]).toBe(true);
    // Every spot near the walls reserved: no name.
    expect(placeLabel(box, 80, [], size, { near, reserved: [[0, 0, 500, 420]] })).toBeNull();
  });
});
