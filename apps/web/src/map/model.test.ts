import { describe, expect, it } from 'vitest';
import type { GymWall, LayerStateDTO } from '@vekt/shared';
import { layoutLabels } from './labels';
import { fitView, initials, layerDensity, planAt, tierOf, wallKey, wallReadout, zoomAt } from './model';

const bands = [
  { tier: 'BASE' as const, min: 0, max: 2 },
  { tier: 'CORE' as const, min: 3, max: 4 },
  { tier: 'PRIME' as const, min: 5, max: 7 },
  { tier: 'APEX' as const, min: 8, max: null },
];

const layer = (o: Partial<LayerStateDTO> = {}): LayerStateDTO => ({
  key: 'w:CORE', unit: 'w', unitKind: 'wall', tier: 'CORE', holder: { userId: 'u', displayName: 'Ada Lovelace' },
  heldPct: 0.64, contested: false, fading: false, standings: [], ...o,
});

describe('model', () => {
  it('maps grades to tiers; ungraded has none', () => {
    expect([0, 2, 3, 5, 7, 8, 12].map((g) => tierOf(g, bands))).toEqual(['BASE', 'BASE', 'CORE', 'PRIME', 'PRIME', 'APEX', 'APEX']);
    expect(tierOf(null, bands)).toBeNull();
  });

  it('derives callout keys from wall names', () => {
    expect(wallKey('Zone 7')).toBe('07');
    expect(wallKey('Zone 14')).toBe('14');
    expect(wallKey('Portside')).toBe('PO');
  });

  it('reads out set state when no layer exists', () => {
    const w = { name: 'Zone 12', setStatus: 'turf' } as GymWall;
    expect(wallReadout(w, 'CORE', undefined)).toBe('ZONE 12 // —');
    expect(wallReadout({ ...w, setStatus: 'fresh' }, 'CORE', undefined)).toBe('ZONE 12 // FRESH SET');
    expect(wallReadout({ ...w, setStatus: 'fresh', freshProgress: 4, freshTarget: 10 }, 'CORE', undefined)).toBe('ZONE 12 // FRESH SET 4/10');
    expect(wallReadout({ ...w, setStatus: 'stripped' }, 'CORE', undefined)).toBe('ZONE 12 // STRIPPED');
    expect(wallReadout(w, 'CORE', layer())).toBe('ZONE 12 // CORE 64% HELD');
  });

  it('reads CONTESTED over FADING, and marks pooled layers', () => {
    const w = { name: 'Zone 12', setStatus: 'turf' } as GymWall;
    expect(wallReadout(w, 'CORE', layer({ fading: true }))).toBe('ZONE 12 // CORE 64% FADING');
    expect(wallReadout(w, 'CORE', layer({ fading: true, contested: true }))).toBe('ZONE 12 // CORE 64% CONTESTED');
    expect(wallReadout(w, 'CORE', layer({ unitKind: 'region' }))).toBe('ZONE 12 // CORE 64% HELD // POOLED');
  });

  it('encodes HELD % as ink density, thinner when fading', () => {
    expect(layerDensity(layer({ heldPct: 1 }), 1)).toBe(1);
    expect(layerDensity(layer({ heldPct: 0.5 }), 0)).toBeCloseTo(0.3);
    expect(layerDensity(layer({ heldPct: 0.01 }), 0)).toBe(0.125);
    expect(layerDensity(layer({ heldPct: 1, fading: true }), 1)).toBe(0.5);
    expect(layerDensity(layer({ heldPct: 1, fading: true, contested: true }), 1)).toBe(1);
  });

  it('takes initials from display names', () => {
    expect(initials('Ada Lovelace')).toBe('AL');
    expect(initials('bo')).toBe('B');
    expect(initials(undefined)).toBe('—');
  });

  it('inverts the iso projection at z = 0', () => {
    const c = Math.cos(Math.PI / 6);
    const [x, y] = planAt([(30 - 10) * c, (30 + 10) / 2]);
    expect(x).toBeCloseTo(30);
    expect(y).toBeCloseTo(10);
  });

  it('fits and zooms around a fixed point', () => {
    const v = fitView([0, 0, 200, 100], [0, 0, 400, 400], 0);
    expect(v.k).toBe(2);
    expect(v.y).toBe(100);
    const z = zoomAt(v, [50, 60], 2, 0.5, 3);
    expect(z.k).toBe(3); // clamped
    expect(50 - z.x).toBeCloseTo(((50 - v.x) / v.k) * z.k);
  });
});

describe('layoutLabels', () => {
  const bounds = [0, 0, 400, 400] as [number, number, number, number];
  it('places non-overlapping labels and falls back to keys when crowded', () => {
    const items = Array.from({ length: 20 }, (_, i) => ({
      id: `w${i}`,
      anchor: [20 + i * 18, 200] as [number, number],
      full: `ZONE ${i} // —`,
      key: String(i).padStart(2, '0'),
      priority: i,
    }));
    const out = layoutLabels(items, bounds);
    for (const a of out) for (const b of out) {
      if (a === b) continue;
      const overlap = a.box[0] < b.box[2] && b.box[0] < a.box[2] && a.box[1] < b.box[3] && b.box[1] < a.box[3];
      expect(overlap).toBe(false);
    }
    expect(out.find((l) => l.id === 'w19')!.mode).toBe('full'); // highest priority wins
    expect(out.some((l) => l.mode === 'key')).toBe(true);
  });
});
