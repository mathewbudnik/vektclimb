import { describe, expect, it } from 'vitest';
import type { Part } from '@vekt/geometry';
import { MIN_GAP, placePins, spread } from './pinPlacement';
import type { Pt } from './model';

describe('spread', () => {
  it('spaces positions evenly over the stretch they cover, keeping their order', () => {
    expect(spread([10, 12, 40, 100], 200, false)).toEqual([10, 40, 70, 100]);
    // Input order is kept: index i still names the same climb.
    expect(spread([100, 10, 40], 200, false)).toEqual([100, 10, 55]);
  });

  it('widens a stretch too tight to read, inside the line', () => {
    const out = spread([0, 1, 2], 100, false);
    expect(out).toEqual([0, MIN_GAP, 2 * MIN_GAP]);
  });

  it('opens a ring at its widest gap, so the run never wraps round the back', () => {
    // Positions 95, 5 and 15 on a ring of 100 are one run across the seam: 95 → 105 → 115.
    const out = spread([95, 5, 15], 100, true);
    expect(out[0]).toBeCloseTo(95);
    expect(out[1]).toBeCloseTo(105);
    expect(out[2]).toBeCloseTo(115);
  });

  it('leaves a single climb where it is', () => {
    expect(spread([42], 100, false)).toEqual([42]);
  });
});

describe('placePins', () => {
  // A thin wall 100 long: its front face is the edge y = 0.
  const block: Part[] = [{ kind: 'block', poly: [[0, 0], [100, 0], [100, 4], [0, 4]] }];

  it('snaps each spot to the face Plastic put it near, evenly along it', () => {
    const plan: Pt[] = [[10, -20], [14, -25], [90, -18]];
    const out = placePins(plan, block).map((p) => p.at);
    for (const [, y] of out) expect(y).toBeCloseTo(0);
    expect(out.map(([x]) => x)).toEqual([10, 50, 90].map((x) => expect.closeTo(x, 5)));
  });

  it('keeps climbs on the back face on the back face', () => {
    const out = placePins([[30, 30], [70, 30]], block).map((p) => p.at);
    for (const [, y] of out) expect(y).toBeCloseTo(4);
  });

  it('puts each climb on the rib it is nearest', () => {
    const ribs: Part[] = [
      { kind: 'rib', line: [[0, 0], [100, 0]] },
      { kind: 'rib', line: [[0, 50], [100, 50]] },
    ];
    const out = placePins([[20, 5], [60, 45], [80, 4]], ribs);
    expect(out.map((p) => p.part)).toEqual([0, 1, 0]);
  });
});
