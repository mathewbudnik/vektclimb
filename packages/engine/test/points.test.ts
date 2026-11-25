import { describe, it, expect } from 'vitest';
import { DEFAULT_CONFIG as cfg, sendPoints, standInTier } from '../src/index';

describe('sendPoints', () => {
  it('at tier', () => expect(sendPoints('CORE', 'CORE', false, cfg)).toEqual({ points: 100, kind: 'at' }));
  it('at tier flash', () => expect(sendPoints('CORE', 'CORE', true, cfg)).toEqual({ points: 120, kind: 'flash' }));
  it('stretch flash is still 130', () => expect(sendPoints('PRIME', 'CORE', true, cfg)).toEqual({ points: 130, kind: 'stretch' }));
  it('stretch', () => expect(sendPoints('APEX', 'CORE', false, cfg)).toEqual({ points: 130, kind: 'stretch' }));
  it('warm-up', () => expect(sendPoints('BASE', 'CORE', false, cfg)).toEqual({ points: 25, kind: 'warmup' }));
  it('warm-up flash stays 25', () => expect(sendPoints('BASE', 'CORE', true, cfg)).toEqual({ points: 25, kind: 'warmup' }));
});

describe('standInTier', () => {
  it('null when the wall has a climb at your tier', () => expect(standInTier([9, 6], 'APEX', cfg)).toBeNull());
  it('the hardest tier below yours that is on the wall', () => expect(standInTier([1, 6, 5], 'APEX', cfg)).toBe('PRIME'));
  it('skips an empty tier to the next one down', () => expect(standInTier([1, 2], 'APEX', cfg)).toBe('BASE'));
  it('null for Base: nothing is below', () => expect(standInTier([3, 4], 'BASE', cfg)).toBeNull());
  it('null when only harder climbs are on the wall', () => expect(standInTier([8, 9], 'PRIME', cfg)).toBeNull());
  it('null for an empty wall', () => expect(standInTier([], 'CORE', cfg)).toBeNull());
});

describe('sendPoints with a stand-in', () => {
  it('a stand-in climb scores at tier', () => expect(sendPoints('PRIME', 'APEX', false, cfg, 'PRIME')).toEqual({ points: 100, kind: 'at' }));
  it('and flashes at 120', () => expect(sendPoints('PRIME', 'APEX', true, cfg, 'PRIME')).toEqual({ points: 120, kind: 'flash' }));
  it('a climb below the stand-in stays a warm-up', () => expect(sendPoints('BASE', 'APEX', false, cfg, 'PRIME')).toEqual({ points: 25, kind: 'warmup' }));
  it('no stand-in: unchanged', () => expect(sendPoints('PRIME', 'APEX', false, cfg, null)).toEqual({ points: 25, kind: 'warmup' }));
});
