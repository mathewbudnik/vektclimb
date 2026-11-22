import { describe, expect, it } from 'vitest';
import { bayerPattern, ditherFill } from './patterns';

describe('bayerPattern', () => {
  it('level 0 is empty and level 8 is solid (4×4)', () => {
    expect(bayerPattern(0, 4).cells).toHaveLength(0);
    expect(bayerPattern(8, 4).cells).toHaveLength(16);
  });

  it('level 8 is solid on the 8×8 matrix too', () => {
    expect(bayerPattern(8, 8).cells).toHaveLength(64);
  });

  it('cell counts increase monotonically with level, and each level contains the previous one', () => {
    for (const size of [4, 8] as const) {
      for (let level = 1; level <= 8; level++) {
        const prev = bayerPattern(level - 1, size).cells;
        const cur = bayerPattern(level, size).cells;
        expect(cur.length).toBeGreaterThan(prev.length);
        const curKeys = new Set(cur.map(([x, y]) => `${x},${y}`));
        for (const [x, y] of prev) expect(curKeys.has(`${x},${y}`)).toBe(true);
      }
    }
  });

  it('ids are unique per level and size', () => {
    const ids = new Set<string>();
    for (const size of [4, 8] as const) for (let l = 0; l <= 8; l++) ids.add(bayerPattern(l, size).id);
    expect(ids.size).toBe(18);
  });
});

describe('ditherFill', () => {
  it('cobalt at 0.5 density references the level-4 pattern', () => {
    const fill = ditherFill('cobalt', 0.5);
    expect(fill).toMatch(/^url\(#.+\)$/);
    expect(fill).toContain('cobalt');
    expect(fill).toContain(bayerPattern(4, 4).id);
  });

  it('clamps density to 0..1', () => {
    expect(ditherFill('ink', -1)).toContain(bayerPattern(0, 4).id);
    expect(ditherFill('ink', 2)).toContain(bayerPattern(8, 4).id);
  });
});
