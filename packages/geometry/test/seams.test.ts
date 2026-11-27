import { describe, expect, it } from 'vitest';
import { joinSeams } from '../src/seams';

describe('joinSeams', () => {
  // Memorial's Right 45 and Left 45 meet with their shared end 0.2-0.5 units apart.
  const right45 = [[617.5, 217.7], [658.7, 217.7], [658.7, 222.3], [616.3, 222.3], [617.5, 217.7]] as [number, number][];
  const left45 = [[658.5, 217.2], [658.5, 221.9], [751.9, 221.9], [751.9, 217.2], [658.5, 217.2]] as [number, number][];

  it('moves the matching corners of two touching walls onto one point', () => {
    const [r, l] = joinSeams([right45, left45]);
    expect(r![1]).toEqual(l![0]);
    expect(r![2]).toEqual(l![1]);
    expect(l![4]).toEqual(l![0]); // the closing point stays closed
    expect(r![1]).toEqual([658.6, 217.5]);
  });

  it('leaves corners alone that match nothing on another wall, and leaves far walls alone', () => {
    const far = right45.map(([x, y]) => [x, y + 50] as [number, number]);
    const [r, l, f] = joinSeams([right45, left45, far]);
    expect(r![0]).toEqual(right45[0]);
    expect(l![2]).toEqual(left45[2]);
    expect(f).toEqual(far);
  });

  it('never merges two corners of the same wall', () => {
    const wall = [[0, 0], [0.4, 0], [10, 0], [10, 5], [0, 5], [0, 0]] as [number, number][];
    expect(joinSeams([wall])[0]).toEqual(wall);
  });
});
