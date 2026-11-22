import type { LayerStateDTO } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { pad2, sectorOf, tierTally } from './model';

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

describe('tierTally', () => {
  it('counts held, contested and fading layers in a tier', () => {
    const t = tierTally(
      [layer('a:CORE', 'CORE', 'x', 0.5), layer('b:CORE', 'CORE', 'y', 0.5, { contested: true }), layer('c:CORE', 'CORE', 'z', 0.5, { fading: true }), layer('d:BASE', 'BASE', 'x', 1), layer('e:CORE', 'CORE', null, 0)],
      'CORE',
    );
    expect(t).toEqual({ held: 3, contested: 1, fading: 1 });
  });
});

describe('pad2', () => {
  it('zero-pads to two digits', () => {
    expect([pad2(0), pad2(7), pad2(64), pad2(100)]).toEqual(['00', '07', '64', '100']);
  });
});
