import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { GymPayload, GymWall, LayerStateDTO } from '@vekt/shared';
import { projector } from '@vekt/geometry';
import { emphasisFor, fitView, restOpacity, initials, layerDensity, planAt, shownGym, tierOf, wallKey, wallReadout, zoomAt } from './model';

const bands = [
  { tier: 'BASE' as const, min: 0, max: 2 },
  { tier: 'CORE' as const, min: 3, max: 4 },
  { tier: 'PRIME' as const, min: 5, max: 7 },
  { tier: 'APEX' as const, min: 8, max: null },
];

const layer = (o: Partial<LayerStateDTO> = {}): LayerStateDTO => ({
  key: 'w', unit: 'w', unitKind: 'wall', holder: { userId: 'u', displayName: 'Ada Lovelace' },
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
    expect(wallReadout(w, undefined)).toBe('Zone 12');
    expect(wallReadout({ ...w, setStatus: 'fresh' }, undefined)).toBe('Zone 12, fresh set');
    expect(wallReadout({ ...w, setStatus: 'fresh', freshProgress: 4, freshTarget: 10 }, undefined)).toBe('Zone 12, fresh set, 4 of 10');
    expect(wallReadout({ ...w, setStatus: 'stripped' }, undefined)).toBe('Zone 12, stripped');
    expect(wallReadout(w, layer())).toBe('Zone 12, 64% held');
  });

  it('reads CONTESTED over FADING, and never says a layer is pooled', () => {
    const w = { name: 'Zone 12', setStatus: 'turf' } as GymWall;
    expect(wallReadout(w, layer({ fading: true }))).toBe('Zone 12, 64% fading');
    expect(wallReadout(w, layer({ fading: true, contested: true }))).toBe('Zone 12, 64% contested');
    expect(wallReadout(w, layer({ unitKind: 'region' }))).toBe('Zone 12, 64% held');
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

  it('inverts the map projector at z = 0', () => {
    const [x, y] = planAt(projector({ angle: Math.PI / 4 })(530, 310));
    expect(x).toBeCloseTo(530);
    expect(y).toBeCloseTo(310);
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

describe('emphasisFor', () => {
  it('is empty with no hover or while a wall is selected', () => {
    expect(emphasisFor(null, null, ['a', 'b']).size).toBe(0);
    expect([...emphasisFor('a', 'b', ['a', 'b', 'c'])]).toEqual([['a', 'muted'], ['c', 'muted']]);
  });
  it('mutes everything outside the framed area, and hover does nothing', () => {
    expect([...emphasisFor('c', null, ['a', 'b', 'c'], ['a', 'b'])]).toEqual([['c', 'muted']]);
    expect([...emphasisFor(null, 'a', ['a', 'b', 'c'], ['a', 'b'])]).toEqual([['b', 'muted'], ['c', 'muted']]); // a selected wall wins
  });
  it('highlights the hovered wall and mutes the rest', () => {
    expect([...emphasisFor('a', null, ['a', 'b'])]).toEqual([['a', 'hover'], ['b', 'muted']]);
  });
});

describe('shownGym', () => {
  const raw = JSON.parse(readFileSync(new URL('../../e2e/fixtures/sst-gym.json', import.meta.url), 'utf8')) as GymPayload;
  const shown = shownGym('sst', raw);

  it("gives all 25 of SST's walls a distinct climber-facing name", () => {
    expect(shown.walls).toHaveLength(25);
    expect(new Set(shown.walls.map((w) => w.name)).size).toBe(25);
    expect(shown.walls.map((w) => w.name)).toEqual(expect.arrayContaining(['Comp Wall 15', 'Hummingbird 7', 'Pearl Portside', 'Arch', 'Arch 1', 'Geo 19', 'Wave Wall 4']));
    expect(shown.walls.some((w) => /^Zone /.test(w.name))).toBe(false);
  });

  it('keeps the map tags exactly as the raw names gave them, all 25 distinct', () => {
    const tags = shown.walls.map((w) => wallKey(w.name));
    expect(tags).toEqual(raw.walls.map((w) => wallKey(w.name)));
    expect(new Set(tags).size).toBe(25);
    expect(wallKey('Pearl Portside')).toBe('PO');
  });

  it('changes only names, and leaves another gym alone', () => {
    expect(shown.walls.map((w) => w.id)).toEqual(raw.walls.map((w) => w.id));
    expect(shown.climbs).toBe(raw.climbs);
    expect(shownGym('katy', raw).walls.map((w) => w.name)).toEqual(raw.walls.map((w) => w.name));
  });
});

describe('restOpacity', () => {
  it('fades an empty wall on the old map, and keeps it solid on the map-first map (a see-through wall read as a bug)', () => {
    expect(restOpacity(0, true, false)).toBe(0.42);
    expect(restOpacity(0, true, true)).toBe(1);
    expect(restOpacity(5, true, false)).toBe(1);
    expect(restOpacity(0, false, false)).toBe(1);
  });
});
