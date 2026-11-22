import { describe, it, expect } from 'vitest';
import { DEFAULT_CONFIG as cfg, freshTarget, isFreshComplete } from '../src/index';

const H = 3_600_000;
const T0 = Date.UTC(2026, 10, 1, 12);

describe('freshTarget', () => {
  it('defaults to 10 with no history', () => expect(freshTarget([], cfg)).toBe(10));
  it('0.6 x median', () => expect(freshTarget([20, 30, 40], cfg)).toBe(18));
  it('floors at 10', () => expect(freshTarget([5, 5, 5], cfg)).toBe(10));
  it('even count uses mean of middle two', () => expect(freshTarget([10, 20, 40, 50], cfg)).toBe(18));
});

describe('isFreshComplete', () => {
  it('complete when progress reaches target', () => expect(isFreshComplete(10, 10, T0, T0 + H, cfg)).toBe(true));
  it('not complete at 71h with no progress', () => expect(isFreshComplete(0, 10, T0, T0 + 71 * H, cfg)).toBe(false));
  it('auto-completes at 72h', () => expect(isFreshComplete(0, 10, T0, T0 + 72 * H, cfg)).toBe(true));
});
