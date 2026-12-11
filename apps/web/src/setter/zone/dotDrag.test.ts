import { describe, expect, it } from 'vitest';
import { dragSpot, snapToLine } from './dotDrag';

describe('snapToLine', () => {
  it('snaps a point beside a straight line to the foot of the perpendicular', () => {
    expect(snapToLine([[0, 0], [10, 0]], [4, 3])).toEqual([4, 0]);
  });
  it('snaps a point past the end to the end', () => {
    expect(snapToLine([[0, 0], [10, 0]], [15, 2])).toEqual([10, 0]);
    expect(snapToLine([[0, 0], [10, 0]], [-5, -2])).toEqual([0, 0]);
  });
  it('picks the nearest segment of a bent line', () => {
    const bent: [number, number][] = [[0, 0], [10, 0], [10, 10]];
    expect(snapToLine(bent, [12, 6])).toEqual([10, 6]);
    expect(snapToLine(bent, [6, -1])).toEqual([6, 0]);
  });
  it('leaves a point on the line where it is, and survives a one-point or empty line', () => {
    expect(snapToLine([[0, 0], [10, 0]], [3, 0])).toEqual([3, 0]);
    expect(snapToLine([[2, 2]], [5, 5])).toEqual([2, 2]);
    expect(snapToLine([], [5, 5])).toEqual([5, 5]);
  });
});

describe('dragSpot', () => {
  const square: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
  it('keeps the side a tap keeps: the foot on the line, TAP_OUT out toward the pointer', () => {
    expect(dragSpot(square, [4, -3])).toEqual([4, -5]);
    expect(dragSpot(square, [4, 3])).toEqual([4, 5]);
  });
  it('closes the ring, so a point near the closing edge snaps to it', () => {
    expect(dragSpot(square, [-2, 6])).toEqual([-5, 6]);
  });
  it('puts a point already on the line on it', () => {
    expect(dragSpot(square, [4, 0])).toEqual([4, 0]);
  });
});
