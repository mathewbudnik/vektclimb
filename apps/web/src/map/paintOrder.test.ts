import { depthAt } from '@vekt/geometry';
import { describe, expect, it } from 'vitest';
import type { Pt } from './model';
import { paintOrder } from './paintOrder';

const VIEW = { angle: 0 };
const wall = (id: string, polyline: Pt[]) => {
  const c = polyline.reduce<Pt>((s, p) => [s[0] + p[0] / polyline.length, s[1] + p[1] / polyline.length], [0, 0]);
  return { id, polyline, parts: null, prism: { depth: depthAt(VIEW, c[0], c[1]) } };
};

describe('paintOrder', () => {
  // A short wall, and a long wall that passes in front of it but whose centre sits far behind it.
  const short = wall('short', [[500, 300], [510, 290]]);
  const long = wall('long', [[530, 300], [500, 330], [200, 330]]);

  it('the centre-point order gets this pair wrong', () => {
    expect(long.prism.depth).toBeLessThan(short.prism.depth);
  });

  it('draws the wall that is nearer where they overlap last', () => {
    expect(paintOrder([long, short], VIEW).map((w) => w.id)).toEqual(['short', 'long']);
    expect(paintOrder([short, long], VIEW).map((w) => w.id)).toEqual(['short', 'long']);
  });

  it('keeps the centre-point order for walls that never overlap on screen', () => {
    const far = wall('far', [[900, 100], [910, 90]]);
    const near = wall('near', [[100, 600], [110, 590]]);
    const byDepth = [far, near].sort((a, b) => a.prism.depth - b.prism.depth).map((w) => w.id);
    expect(paintOrder([near, far], VIEW).map((w) => w.id)).toEqual(byDepth);
  });

  it('returns every wall once, even when walls cover each other in a loop', () => {
    const a = wall('a', [[500, 300], [560, 300]]);
    const b = wall('b', [[520, 280], [520, 340]]);
    const c = wall('c', [[540, 280], [540, 340]]);
    const out = paintOrder([a, b, c], VIEW).map((w) => w.id);
    expect([...out].sort()).toEqual(['a', 'b', 'c']);
  });
});
