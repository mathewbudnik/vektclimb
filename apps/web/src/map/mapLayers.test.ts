import { readFileSync } from 'node:fs';
import type { GymPayload } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { QUIET, infrared, popularSends, spotsOf, stretchHeat, trafficCurve } from './mapLayers';
import { layerRows, layersFor, type LayerData } from './useMapLayers';

const gym = JSON.parse(readFileSync(new URL('../../e2e/fixtures/sst-gym.json', import.meta.url), 'utf8')) as GymPayload;
const data = (o: Partial<LayerData> = {}): LayerData => ({ layer: null, setLayer: () => {}, menuOpened: () => {}, popularity: undefined, popularityTotal: null, friends: undefined, friendsSends: null, projects: undefined, ...o });

describe('layers menu rows', () => {
  it('signed out: Traffic only; signed in: the four rows in order', () => {
    expect(layersFor(false)).toEqual(['popularity']);
    expect(layerRows(true, data(), 0).map((r) => r.label)).toEqual(['Traffic', 'Friends tonight', 'Mine', 'Projects']);
    expect(layerRows(false, data(), 0).map((r) => r.label)).toEqual(['Traffic']);
  });

  it('details: the swatch, or "No sends"; counts as bare numbers (they fit the 272 px menu); open projects', () => {
    const rows = layerRows(true, data({ popularityTotal: 12, friendsSends: 1, projects: new Set(['a', 'b']) }), 59);
    expect(rows.map((r) => r.swatch ?? r.detail)).toEqual([true, '1', '59', '2']);
    expect(layerRows(true, data({ popularityTotal: 0, friendsSends: 14 }), 0).map((r) => r.detail)).toEqual(['No sends', '14', '0', undefined]);
  });
});

describe('heat', () => {
  const ids = gym.climbs.filter((c) => c.gradeNumeric !== null).map((c) => c.id);

  it('rescales so the hottest climb is 1 and the rest sit below', () => {
    const counts: Record<string, number> = { [ids[3]!]: 20, [ids[4]!]: 5 };
    const h = stretchHeat(gym, (c) => counts[c.id] ?? 0, false);
    expect(Math.max(...h.values())).toBeCloseTo(1, 10);
    expect(h.get(ids[3]!)!).toBeGreaterThan(h.get(ids[4]!)!);
  });

  it('Traffic: the bottom of the traffic shows nothing, and the curve is steep so the busiest stretches stand out', () => {
    expect(trafficCurve(QUIET)).toBe(0);
    expect(trafficCurve(0.2)).toBe(0);
    expect(trafficCurve(1)).toBeCloseTo(1, 10);
    // a middling stretch (half the busiest one's sends) prints faint, well under half as hot; the top quarter pulls away
    expect(trafficCurve(0.5)).toBeGreaterThan(0.1);
    expect(trafficCurve(0.5)).toBeLessThan(0.3);
    expect(trafficCurve(1) - trafficCurve(0.75)).toBeGreaterThan(trafficCurve(0.5) - trafficCurve(0.3));
  });

  it('Traffic: a wall at a fifth of the busiest one is left out', () => {
    const wall = (id: string) => gym.climbs.filter((c) => c.wallId === id && c.gradeNumeric !== null).map((c) => c.id);
    const busy = wall('sst-w4493');
    const quiet = wall('sst-w4494');
    const counts: Record<string, number> = Object.fromEntries([...busy.map((id) => [id, 30]), ...quiet.map((id) => [id, 6])]);
    const h = stretchHeat(gym, (c) => counts[c.id] ?? 0, true);
    expect(h.get(busy[5]!)).toBeCloseTo(1, 5);
    expect(quiet.some((id) => h.has(id))).toBe(false);
  });

  it('Traffic on a quiet week still shows where the sends were (live SST 2026-12-16: five climbs, one send each)', () => {
    const ids = gym.climbs.filter((c) => c.gradeNumeric !== null).map((c) => c.id);
    const sent = new Set([ids[0]!, ids[40]!, ids[80]!]);
    const h = stretchHeat(gym, (c) => (sent.has(c.id) ? 1 : 0), true);
    for (const id of sent) expect(h.get(id)).toBeGreaterThan(0);
  });

  it('Mine keeps every sent stretch, however few', () => {
    const one = gym.climbs.find((c) => c.gradeNumeric !== null)!.id;
    expect(stretchHeat(gym, (c) => (c.id === one ? 0.8 : 0), false).get(one)).toBeCloseTo(1, 5);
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
