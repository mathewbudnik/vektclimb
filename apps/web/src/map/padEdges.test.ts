import { describe, expect, it } from 'vitest';
import type { Pt } from './model';
import { padEdges } from './padEdges';

describe('padEdges', () => {
  it('joins pieces whose ends meet, whichever way round they run', () => {
    const out = padEdges([[[0, 0], [100, 0]], [[200, 0], [102, 1]]], []);
    expect(out).toEqual([[[0, 0], [100, 0], [102, 1], [200, 0]]]);
  });

  it('closes a loop left a hair open', () => {
    const out = padEdges([[[0, 0], [100, 0], [100, 100], [2, 1]]], []);
    expect(out[0]![out[0]!.length - 1]).toEqual([0, 0]);
  });

  it('runs a loose end on to the nearest wall, but not to a far one', () => {
    const wall: Pt[] = [[0, -50], [0, 50]];
    const out = padEdges([[[40, 0], [300, 0]]], [wall]);
    expect(out).toEqual([[[0, 0], [40, 0], [300, 0]]]); // the far end stays: no wall within reach
  });

  it('drops crumbs left on their own', () => {
    expect(padEdges([[[0, 0], [5, 0]], [[50, 0], [150, 0]]], [])).toEqual([[[50, 0], [150, 0]]]);
  });
});
