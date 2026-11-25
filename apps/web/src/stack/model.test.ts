import type { LayerStateDTO } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { focusSentence, sectorOf, tierTally } from './model';

const layer = (key: string, tier: LayerStateDTO['tier'], holder: string | null, heldPct: number, o: Partial<LayerStateDTO> = {}): LayerStateDTO => ({
  key, unit: key.split(':')[0]!, unitKind: 'wall', tier,
  holder: holder ? { userId: holder, displayName: holder } : null,
  heldPct, contested: false, fading: false, standings: [], ...o,
});

describe('sectorOf', () => {
  const layers = [
    layer('a:CORE', 'CORE', 'me', 0.4),
    layer('b:CORE', 'CORE', 'me', 0.72),
    layer('c:CORE', 'CORE', 'them', 0.95),
    layer('d:BASE', 'BASE', 'me', 0.99),
  ];
  it('counts and maxes only layers the player holds in their tier', () => {
    expect(sectorOf(layers, 'me', 'CORE')).toEqual({ count: 2, best: 0.72 });
  });
  it('is zero when nothing is held', () => {
    expect(sectorOf(layers, 'nobody', 'CORE')).toEqual({ count: 0, best: 0 });
  });
});

describe('sectorOf with a crew', () => {
  const layers = [layer('a:CORE', 'CORE', 'me', 0.4), layer('b:CORE', 'CORE', 'pal', 0.9), layer('c:CORE', 'CORE', 'them', 0.95)];
  it('counts crewmates, keeps best as your own', () => {
    expect(sectorOf(layers, 'me', 'CORE', new Set(['me', 'pal']))).toEqual({ count: 2, best: 0.4 });
  });
  it('only crewmates hold: best is zero', () => {
    expect(sectorOf(layers, 'nobody', 'CORE', new Set(['pal']))).toEqual({ count: 1, best: 0 });
  });
});

describe('tierTally', () => {
  it('counts held, contested and fading layers in a tier', () => {
    const t = tierTally(
      [layer('a:CORE', 'CORE', 'x', 0.5), layer('b:CORE', 'CORE', 'y', 0.5, { contested: true }), layer('c:CORE', 'CORE', 'z', 0.5, { fading: true }), layer('d:BASE', 'BASE', 'x', 1), layer('e:CORE', 'CORE', null, 0)],
      'CORE',
    );
    expect(t).toEqual({ held: 3, contested: 1, fading: 1 });
  });
});

describe('focusSentence', () => {
  const t = (held: number, contested = 0, fading = 0) => ({ held, contested, fading });
  it('says what you hold, your strongest, and what is contested or fading', () => {
    expect(focusSentence('CORE', t(6, 1, 1), { count: 3, best: 0.64 })).toBe('In Core you hold three of the six held walls, your strongest at 64%, with one contested and one fading.');
  });
  it('drops the clauses that are zero', () => {
    expect(focusSentence('CORE', t(6), { count: 3, best: 0.64 })).toBe('In Core you hold three of the six held walls, your strongest at 64%.');
    expect(focusSentence('CORE', t(6, 2), { count: 3, best: 0.64 })).toBe('In Core you hold three of the six held walls, your strongest at 64%, with two contested.');
  });
  it('one wall', () => {
    expect(focusSentence('BASE', t(1), { count: 1, best: 0.6 })).toBe('In Base you hold the only held wall, at 60%.');
    expect(focusSentence('BASE', t(4), { count: 1, best: 0.6 })).toBe('In Base you hold one of the four held walls, at 60%.');
  });
  it('all of them', () => {
    expect(focusSentence('CORE', t(3), { count: 3, best: 0.88 })).toBe('In Core you hold all three held walls, your strongest at 88%.');
  });
  it('you hold none', () => {
    expect(focusSentence('PRIME', t(3, 0, 1), { count: 0, best: 0 })).toBe('In Prime you hold none of the three held walls, with one fading.');
  });
  it('crewed: you and your crew', () => {
    expect(focusSentence('CORE', t(6, 1, 1), { count: 4, best: 0.64, crewed: true })).toBe('In Core you and your crew hold four of the six held walls, your strongest at 64%, with one contested and one fading.');
  });
  it('crewed, only crewmates hold: no strongest clause', () => {
    expect(focusSentence('CORE', t(6, 0, 1), { count: 2, best: 0, crewed: true })).toBe('In Core you and your crew hold two of the six held walls, with one fading.');
  });
  it('crewed, nothing held by the crew', () => {
    expect(focusSentence('CORE', t(3), { count: 0, best: 0, crewed: true })).toBe('In Core you and your crew hold none of the three held walls.');
  });
  it('crewless keeps today wording', () => {
    expect(focusSentence('CORE', t(6), { count: 3, best: 0.64, crewed: false })).toBe('In Core you hold three of the six held walls, your strongest at 64%.');
  });
  it('you hold none of one', () => {
    expect(focusSentence('CORE', t(1), { count: 0, best: 0 })).toBe('In Core you do not hold the only held wall.');
  });
  it('zero held, signed in or out', () => {
    expect(focusSentence('APEX', t(0), { count: 0, best: 0 })).toBe('In Apex no wall is held yet.');
    expect(focusSentence('APEX', t(0), null)).toBe('In Apex no wall is held yet.');
  });
  it('signed out: no "you"', () => {
    expect(focusSentence('CORE', t(6, 1, 1), null)).toBe('In Core, six walls are held, with one contested and one fading.');
    expect(focusSentence('CORE', t(1), null)).toBe('In Core, one wall is held.');
  });
});
