import { describe, expect, it } from 'vitest';
import { keepCounts, withClimbs } from './ZoneEdges';

const z = (wallId: string, count: number, at: [number, number]) => ({ e: { wallId, count }, at });

describe('zone counts', () => {
  it('drops zones with no climbs and keeps the payload order', () => {
    const order = withClimbs([z('b', 3, [0, 0]), z('a', 3, [0, 0]), z('c', 9, [0, 0]), z('d', 0, [0, 0])]).map((x) => x.e.wallId);
    expect(order).toEqual(['b', 'a', 'c']);
  });
  it('lets the first zone keep its number when two collide', () => {
    const a = [z('x', 2, [10, 10]), z('y', 8, [12, 11])];
    expect(keepCounts(withClimbs(a)).map((t) => t.e.wallId)).toEqual(['x']);
    expect(keepCounts(withClimbs([...a].reverse())).map((t) => t.e.wallId)).toEqual(['y']);
  });
});
