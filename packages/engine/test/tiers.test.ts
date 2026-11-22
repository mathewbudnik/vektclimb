import { describe, it, expect } from 'vitest';
import {
  DEFAULT_CONFIG as cfg,
  tierForGrade,
  parseGrade,
  tierIndex,
  placeTier,
  applyDemotionLock,
} from '../src/index';

const DAY = 86_400_000;
const now = 1_800_000_000_000;

describe('tierForGrade', () => {
  it.each([
    [0, 'BASE'],
    [2, 'BASE'],
    [3, 'CORE'],
    [4, 'CORE'],
    [5, 'PRIME'],
    [7, 'PRIME'],
    [8, 'APEX'],
    [12, 'APEX'],
  ])('V%i -> %s', (g, t) => expect(tierForGrade(g, cfg)).toBe(t));
});

describe('parseGrade', () => {
  it.each([
    ['V5', 5],
    ['v5', 5],
    ['VIntro', 0],
    ['V4-6', 4],
    ['V4–6', 4],
    ['V?', null],
    ['v5 (solid)', 5],
    ['', null],
    ['banana', null],
  ])('%s -> %s', (l, g) => expect(parseGrade(l)).toBe(g));
});

describe('tierIndex', () => {
  it('orders tiers', () => {
    expect(['BASE', 'CORE', 'PRIME', 'APEX'].map((t) => tierIndex(t as never))).toEqual([0, 1, 2, 3]);
  });
});

describe('placeTier', () => {
  const s = (grade: number, daysAgo = 1) => ({ grade, at: now - daysAgo * DAY });
  it('fewer than 4 sends is provisional BASE', () => {
    expect(placeTier([s(9), s(9), s(9)], now, cfg)).toEqual({ tier: 'BASE', provisional: true });
  });
  it('uses the 4th-hardest send', () => {
    expect(placeTier([6, 5, 5, 4, 3, 2].map((g) => s(g)), now, cfg)).toEqual({ tier: 'CORE', provisional: false });
  });
  it('ignores sends older than the window', () => {
    expect(placeTier([s(9, 61), s(5), s(5), s(5), s(5)], now, cfg)).toEqual({ tier: 'PRIME', provisional: false });
    expect(placeTier([s(9, 61), s(2), s(2), s(2), s(2)], now, cfg)).toEqual({ tier: 'BASE', provisional: false });
  });
});

describe('applyDemotionLock', () => {
  it('blocks demotion within 30 days of promotion', () => {
    expect(applyDemotionLock({ tier: 'PRIME', promotedAt: now - 10 * DAY }, 'CORE', now, cfg)).toEqual({
      tier: 'PRIME',
      promotedAt: now - 10 * DAY,
    });
  });
  it('allows demotion after 31 days', () => {
    expect(applyDemotionLock({ tier: 'PRIME', promotedAt: now - 31 * DAY }, 'CORE', now, cfg).tier).toBe('CORE');
  });
  it('promotes immediately and stamps promotedAt', () => {
    expect(applyDemotionLock({ tier: 'CORE', promotedAt: now - 99 * DAY }, 'PRIME', now, cfg)).toEqual({
      tier: 'PRIME',
      promotedAt: now,
    });
  });
  it('first placement has no prior', () => {
    expect(applyDemotionLock(null, 'BASE', now, cfg)).toEqual({ tier: 'BASE', promotedAt: now });
  });
  it('same tier keeps promotedAt', () => {
    expect(applyDemotionLock({ tier: 'CORE', promotedAt: 5 }, 'CORE', now, cfg)).toEqual({ tier: 'CORE', promotedAt: 5 });
  });
});
