import { describe, expect, it } from 'vitest';
import { levelBounds, levelOf, levelProgress } from './level';

describe('level curve', () => {
  it('levelOf gives the level and the XP still missing', () => {
    expect(levelOf(0)).toEqual({ level: 1, xpToNext: 100 });
    expect(levelOf(900)).toEqual({ level: 4, xpToNext: 700 });
  });

  it('levelBounds spans one level in lifetime XP', () => {
    expect(levelBounds(4)).toEqual({ start: 900, end: 1600 });
  });

  it('levelProgress is the share of the current level done', () => {
    expect(levelProgress(900)).toBe(0);
    expect(levelProgress(1250)).toBe(0.5);
    expect(levelProgress(1599)).toBeCloseTo(1, 2);
    expect(levelProgress(1599)).toBeLessThan(1);
  });
});
