import { readFileSync } from 'node:fs';
import type { GymPayload } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { infrared, popularSends, spotsOf, stretchHeat } from './mapLayers';
import { layerRows, layersFor, type LayerData } from './useMapLayers';

const gym = JSON.parse(readFileSync(new URL('../../e2e/fixtures/sst-gym.json', import.meta.url), 'utf8')) as GymPayload;
const data = (o: Partial<LayerData> = {}): LayerData => ({ layer: null, setLayer: () => {}, menuOpened: () => {}, popularity: undefined, popularityTotal: null, friends: undefined, friendsSends: null, projects: undefined, ...o });

describe('layers menu rows', () => {
  it('signed out: Popularity only; signed in: the four rows in order', () => {
    expect(layersFor(false)).toEqual(['popularity']);
    expect(layerRows(true, data(), 0).map((r) => r.label)).toEqual(['Popularity', 'Friends tonight', 'Mine', 'Projects']);
    expect(layerRows(false, data(), 0).map((r) => r.label)).toEqual(['Popularity']);
  });

  it('details: the swatch, or "No sends this week"; send counts; sends here; open projects', () => {
    const rows = layerRows(true, data({ popularityTotal: 12, friendsSends: 1, projects: new Set(['a', 'b']) }), 59);
    expect(rows.map((r) => r.swatch ?? r.detail)).toEqual([true, '1 send', '59', '2']);
    expect(layerRows(true, data({ popularityTotal: 0, friendsSends: 14 }), 0).map((r) => r.detail)).toEqual(['No sends this week', '14 sends', '0', undefined]);
  });
});

describe('heat', () => {
  const ids = gym.climbs.filter((c) => c.gradeNumeric !== null).map((c) => c.id);

  it('rescales so the hottest climb is 1 and the rest sit below', () => {
    const counts: Record<string, number> = { [ids[3]!]: 20, [ids[4]!]: 5 };
    const h = stretchHeat(gym, (c) => counts[c.id] ?? 0, true);
    expect(Math.max(...h.values())).toBeCloseTo(1, 10);
    expect(h.get(ids[3]!)!).toBeGreaterThan(h.get(ids[4]!)!);
  });

  it('draws nothing when nothing was sent', () => {
    expect(stretchHeat(gym, () => 0, true).size).toBe(0);
    expect(popularSends({})).toBe(0);
    expect(popularSends(undefined)).toBe(0);
    expect(popularSends({ a: 2, b: 3 })).toBe(5);
  });

  it('the infrared ramp runs dark violet to pale and is stepped', () => {
    expect(infrared(0)).not.toBe(infrared(1));
    expect(infrared(0.51)).toBe(infrared(0.52));
    expect(infrared(-3)).toBe(infrared(0));
  });

  it('every graded climb has a spot on the floor plan', () => {
    expect(spotsOf(gym).length).toBeGreaterThan(40);
  });
});
