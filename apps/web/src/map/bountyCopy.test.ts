import type { Bounty } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { beatLine, beatParts, climbFlag, faOpen, holdLine, weekBountyLine, weekHeldLine } from './bountyCopy';

const b = (over: Partial<Bounty> = {}): Bounty => ({
  id: 'sst:2026-11-23:BASE:c1',
  tier: 'BASE',
  kind: 'climb',
  wallId: 'w',
  climbId: 'c',
  sealed: false,
  rewardXp: 50,
  shareXp: 10,
  fullTaken: false,
  youClaimed: null,
  ...over,
});

describe('holdLine', () => {
  it('names the Wednesday close and the pay', () => {
    expect(holdLine(b({ kind: 'hold', climbId: null, rewardXp: 40 }))).toBe("Hold this at Wednesday's close: +40");
  });
});

describe('climbFlag', () => {
  it('open climb bounty shows its amount', () => expect(climbFlag(b())).toBe('Bounty +50'));
  it('sealed shows no number until you have claimed it', () => {
    expect(climbFlag(b({ sealed: true, rewardXp: null }))).toBe('Sealed');
    expect(climbFlag(b({ sealed: true, rewardXp: 100, youClaimed: 'full' }))).toBe('Bounty +100');
  });
  it('once the full reward is taken, what is left for you is the share', () => {
    expect(climbFlag(b({ fullTaken: true }))).toBe('Bounty +10');
    expect(climbFlag(b({ fullTaken: true, sealed: true, rewardXp: null }))).toBe('Bounty +10');
  });
  it('after you claimed, it shows what you got', () => {
    expect(climbFlag(b({ fullTaken: true, youClaimed: 'share' }))).toBe('Bounty +10');
    expect(climbFlag(b({ fullTaken: true, youClaimed: 'full' }))).toBe('Bounty +50');
  });
});

describe('faOpen', () => {
  const scout = (scouts: number) => ({ scouts, cap: 5, lockedAt: null, consensusGrade: null, consensusStyles: [], youScouted: false, canScout: false });
  it('only on a fresh wall, on a climb nobody has scouted', () => {
    expect(faOpen({ setStatus: 'fresh' }, { scout: scout(0) })).toBe(true);
    expect(faOpen({ setStatus: 'fresh' }, { scout: scout(1) })).toBe(false);
    expect(faOpen({ setStatus: 'turf' }, { scout: scout(0) })).toBe(false);
    expect(faOpen({ setStatus: 'fresh' }, {})).toBe(false);
  });
});

describe('the tick moment beat', () => {
  it('full, shared and sealed', () => {
    expect(beatLine({ kind: 'full', xp: 50, sealed: false })).toBe('Bounty! +50');
    expect(beatLine({ kind: 'full', xp: 100, sealed: true })).toBe('Bounty! +100');
    expect(beatLine({ kind: 'share', xp: 10, sealed: false })).toBe('+10 bounty share');
  });
  it('splits around the number so it can count up', () => {
    expect(beatParts({ kind: 'full', xp: 50, sealed: false })).toEqual({ before: 'Bounty! +', xp: 50, after: '' });
    expect(beatParts({ kind: 'share', xp: 10, sealed: false })).toEqual({ before: '+', xp: 10, after: ' bounty share' });
  });
});

describe('weekBountyLine', () => {
  it('shows only when something was paid', () => {
    expect(weekBountyLine(90)).toBe('Bounties +90');
    expect(weekBountyLine(0)).toBeNull();
    expect(weekBountyLine(undefined)).toBeNull();
  });
});

describe('weekHeldLine: the weekly pay for holding', () => {
  it('counts the pieces and the XP, and says nothing when none were held', () => {
    expect(weekHeldLine({ pieces: 3, xp: 30 })).toBe('Held 3 wall pieces +30');
    expect(weekHeldLine({ pieces: 1, xp: 10 })).toBe('Held 1 wall piece +10');
    expect(weekHeldLine({ pieces: 0, xp: 0 })).toBeNull();
    expect(weekHeldLine(undefined)).toBeNull();
  });
});
