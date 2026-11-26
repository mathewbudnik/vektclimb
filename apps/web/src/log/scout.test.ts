import type { ClimbScoutDTO, LogAccepted } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { likelyStyles, scoutRowLabel, scoutTarget, stylesByPillar, type Scoutable } from './scout';

const sc = (over: Partial<ClimbScoutDTO> = {}): ClimbScoutDTO => ({
  scouts: 0,
  cap: 5,
  lockedAt: null,
  consensusGrade: null,
  consensusStyles: [],
  youScouted: false,
  canScout: false,
  ...over,
});
const acc = (clientId: string, over: Partial<LogAccepted> = {}): LogAccepted => ({
  clientId,
  ascentId: 'a',
  points: 100,
  kind: 'at',
  countsForTerritory: true,
  ...over,
});
const target = (clientId: string, canScout = true): Scoutable => ({ clientId, climbId: `climb-${clientId}`, grade: 'V3', holdName: 'Red', canScout });

describe('scoutRowLabel', () => {
  it('says nothing without scout data or while nobody can scout an empty climb', () => {
    expect(scoutRowLabel(undefined, 'V3')).toBeNull();
    expect(scoutRowLabel(sc(), 'V3')).toBeNull();
  });
  it('counts scouts while open', () => {
    expect(scoutRowLabel(sc({ scouts: 1 }), 'V3')).toBe('Scout: 1 of 5');
    expect(scoutRowLabel(sc({ canScout: true }), 'V3')).toBe('Scout: 0 of 5');
  });
  it('confirms or disagrees once locked', () => {
    expect(scoutRowLabel(sc({ scouts: 5, lockedAt: 1, consensusGrade: 3 }), 'V3')).toBe('Confirmed V3');
    expect(scoutRowLabel(sc({ scouts: 5, lockedAt: 1, consensusGrade: 4 }), 'V3')).toBe('Climbers say V4 (set V3)');
  });
  it('appends at most 2 locked style names', () => {
    const s = sc({ scouts: 5, lockedAt: 1, consensusGrade: 3, consensusStyles: ['holds-crimp', 'terrain-slab', 'holds-jug'] });
    expect(scoutRowLabel(s, 'V3')).toBe('Confirmed V3 · Crimp, Slab');
  });
});

describe('scoutTarget', () => {
  it('picks the first counting, scoutable send', () => {
    const r = scoutTarget([acc('a', { countsForTerritory: false }), acc('b'), acc('c')], [target('a'), target('b'), target('c')]);
    expect(r?.clientId).toBe('b');
  });
  it('skips held sends and climbs the viewer cannot scout', () => {
    expect(scoutTarget([acc('a', { reason: 'held' }), acc('b')], [target('a'), target('b', false)])).toBeNull();
  });
});

describe('style lists', () => {
  it('shows 6 likely styles, wall terrain first, no repeats', () => {
    expect(likelyStyles()).toHaveLength(6);
    const l = likelyStyles(['terrain-cave', 'terrain-slab']);
    expect(l.slice(0, 2)).toEqual(['terrain-cave', 'terrain-slab']);
    expect(new Set(l).size).toBe(6);
  });
  it('groups all 30 by pillar', () => {
    const g = stylesByPillar();
    expect(g.map((p) => p.styles.length)).toEqual([10, 10, 10]);
  });
});
