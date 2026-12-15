import { describe, expect, it } from 'vitest';
import { countsFirst, keepCounts } from './ZoneEdges';

const z = (wallId: string, count: number, at: [number, number]) => ({ e: { wallId, count }, at });

describe('zone counts', () => {
  it('drops zones with no climbs and puts the bigger count first, then by wall id', () => {
    const order = countsFirst([z('b', 3, [0, 0]), z('a', 3, [0, 0]), z('c', 9, [0, 0]), z('d', 0, [0, 0])]).map((x) => x.e.wallId);
    expect(order).toEqual(['c', 'a', 'b']);
  });
  it('lets the bigger zone keep its number when two collide, whatever the payload order', () => {
    const a = [z('x', 2, [10, 10]), z('y', 8, [12, 11])];
    const kept = (l: typeof a) => keepCounts(countsFirst(l)).map((t) => t.e.wallId);
    expect(kept(a)).toEqual(['y']);
    expect(kept([...a].reverse())).toEqual(['y']);
  });
});
