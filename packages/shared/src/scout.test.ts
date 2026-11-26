import { describe, expect, it } from 'vitest';
import { STYLE_IDS } from './styles';
import { lockedStyles, medianOffset, shouldLock } from './scout';

const DAY = 86_400_000;

describe('medianOffset', () => {
  it('takes the middle of an odd count', () => {
    expect(medianOffset([1, 0, 0, 1, -1])).toBe(0);
    expect(medianOffset([1, 1, 0])).toBe(1);
  });
  it('takes the lower middle of an even count', () => {
    expect(medianOffset([1, -1])).toBe(-1);
    expect(medianOffset([0, 1, 1, 0])).toBe(0);
  });
  it('ignores skipped votes', () => {
    expect(medianOffset([null, 1, null, 1, 0])).toBe(1);
    expect(medianOffset([null, null])).toBe(0);
    expect(medianOffset([])).toBe(0);
  });
});

describe('lockedStyles', () => {
  it('locks a style picked by 3 of 5', () => {
    expect(lockedStyles([['terrain-slab'], ['terrain-slab'], ['terrain-slab', 'holds-jug'], ['holds-jug'], []])).toEqual(['terrain-slab']);
  });
  it('locks nothing under the minimum', () => {
    expect(lockedStyles([['terrain-slab'], ['terrain-slab'], ['holds-jug']])).toEqual([]);
  });
  it('orders by votes, then id, and never returns more than 2', () => {
    const three = ['terrain-slab', 'holds-jug'];
    expect(lockedStyles([three, three, three])).toEqual(['holds-jug', 'terrain-slab']);
    expect(lockedStyles([['terrain-slab', 'holds-jug'], ['terrain-slab', 'holds-jug'], ['terrain-slab', 'holds-jug'], ['terrain-slab']])).toEqual(['terrain-slab', 'holds-jug']);
  });
  it('counts a repeated id in one vote once', () => {
    expect(lockedStyles([['holds-jug', 'holds-jug'], ['holds-jug'], []])).toEqual([]);
  });
});

describe('shouldLock', () => {
  const now = 100 * DAY;
  it('locks at the cap', () => {
    expect(shouldLock({ scouts: 5, firstScoutAt: now, setEnded: false, now })).toBe(true);
  });
  it('times out after 14 days with 3 scouts, not with 2', () => {
    expect(shouldLock({ scouts: 3, firstScoutAt: now - 15 * DAY, setEnded: false, now })).toBe(true);
    expect(shouldLock({ scouts: 4, firstScoutAt: now - 14 * DAY, setEnded: false, now })).toBe(false);
    expect(shouldLock({ scouts: 2, firstScoutAt: now - 30 * DAY, setEnded: false, now })).toBe(false);
  });
  it('locks 3+ scouts when the set has ended, not 2', () => {
    expect(shouldLock({ scouts: 3, firstScoutAt: now, setEnded: true, now })).toBe(true);
    expect(shouldLock({ scouts: 2, firstScoutAt: now, setEnded: true, now })).toBe(false);
  });
});

describe('STYLE_IDS', () => {
  it('has 30 unique ids', () => {
    expect(new Set(STYLE_IDS).size).toBe(30);
  });
});
