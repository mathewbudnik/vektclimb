import { describe, expect, it } from 'vitest';
import { snapToLine } from './dotDrag';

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
