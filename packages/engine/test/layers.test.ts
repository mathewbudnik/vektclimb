import { describe, it, expect } from 'vitest';
import { DEFAULT_CONFIG as cfg, fadeMultiplier, layerUnitFor, scoreLayers } from '../src/index';
import type { Ascent, Climb, Wall, Tier } from '../src/index';

const H = 3_600_000;
const D = 24 * H;
const T0 = Date.UTC(2026, 10, 1, 12);

const climb = (id: string, wallId: string, grade: number, setId = 's1'): Climb => ({
  id, wallId, setId, grade, spatialIndex: 0, holdColor: 'red', styleTags: [],
});
const asc = (id: string, userId: string, c: Climb, tier: Tier, at: number, o: Partial<Ascent> = {}): Ascent => ({
  id, userId, climbId: c.id, wallId: c.wallId, setId: c.setId, tierAtSend: tier,
  isFlash: false, isRepeat: false, effectiveAt: at, countsForTerritory: true, ...o,
});
const walls: Wall[] = [{ id: 'A', regionId: 'R' }, { id: 'B', regionId: 'R' }];
const core = [1, 2, 3, 4, 5].map((i) => climb(`c${i}`, 'A', 3));
const run = (ascents: Ascent[], now = T0 + H, climbs: Climb[] = core, turf: Record<string, number | null> = {}) =>
  scoreLayers({ ascents, climbs, walls, cfg, now, turfStartAt: turf });

describe('fadeMultiplier', () => {
  it('shield then linear fade to 0', () => {
    expect(fadeMultiplier(T0, T0 + 96 * H, cfg)).toBe(1);
    expect(fadeMultiplier(T0, T0 + 96 * H + 2 * D, cfg)).toBeCloseTo(0.8);
    expect(fadeMultiplier(T0, T0 + 96 * H + 12 * D, cfg)).toBe(0);
  });
});

describe('scoreLayers', () => {
  it('empty input', () => expect(run([]).size).toBe(0));

  it('single player holds', () => {
    const l = run([asc('1', 'u', core[0], 'CORE', T0), asc('2', 'u', core[1], 'CORE', T0)]).get('A:CORE')!;
    expect(l.holder).toBe('u');
    expect(l.standings[0].raw).toBe(200);
    expect(l.heldPct).toBe(1);
    expect(l.contested).toBe(false);
    expect(l.fading).toBe(false);
  });

  it('200 vs 220 is contested and the leader holds', () => {
    const m = run([
      asc('1', 'u', core[0], 'CORE', T0), asc('2', 'u', core[1], 'CORE', T0),
      asc('3', 'v', core[2], 'CORE', T0), asc('4', 'v', core[3], 'CORE', T0, { isFlash: true }),
    ]).get('A:CORE')!;
    expect(m.holder).toBe('v');
    expect(m.contested).toBe(true);
  });

  it('200 vs 190 is contested', () => {
    const cfg2 = { ...cfg, points: { ...cfg.points, atTier: 100, warmup: 90 } };
    const base = [climb('b1', 'A', 0), ...core];
    const l = scoreLayers({
      ascents: [
        asc('1', 'u', core[0], 'CORE', T0), asc('2', 'u', core[1], 'CORE', T0),
        asc('3', 'v', core[2], 'CORE', T0), asc('4', 'v', base[0], 'CORE', T0),
      ],
      climbs: base, walls, cfg: cfg2, now: T0 + H, turfStartAt: {},
    }).get('A:CORE')!;
    expect(l.standings.map((s) => s.raw)).toEqual([200, 190]);
    expect(l.contested).toBe(true);
  });

  it('a repeat resets the shield', () => {
    const a = asc('1', 'u', core[0], 'CORE', T0);
    const r = asc('2', 'u', core[0], 'CORE', T0 + 5 * D, { isRepeat: true });
    expect(run([a], T0 + 7 * D).get('A:CORE')!.standings[0].multiplier).toBeLessThan(1);
    const s = run([a, r], T0 + 7 * D).get('A:CORE')!.standings[0];
    expect(s.multiplier).toBe(1);
    expect(s.raw).toBe(100);
  });

  it('a repeat without a standing does nothing', () => {
    expect(run([asc('1', 'u', core[0], 'CORE', T0, { isRepeat: true })]).size).toBe(0);
  });

  it('duplicate non-repeat sends are treated as repeats', () => {
    const l = run([asc('1', 'u', core[0], 'CORE', T0), asc('2', 'u', core[0], 'CORE', T0 + D)], T0 + 2 * D).get('A:CORE')!;
    expect(l.standings[0].raw).toBe(100);
    expect(l.standings[0].lastActivityAt).toBe(T0 + D);
  });

  it('warm-up cap: 3 BASE sends by a CORE player = 50', () => {
    const base = [1, 2, 3].map((i) => climb(`b${i}`, 'A', 1));
    const l = run(base.map((c, i) => asc(`w${i}`, 'u', c, 'CORE', T0 + i)), T0 + H, [...core, ...base]).get('A:CORE')!;
    expect(l.standings[0].raw).toBe(50);
    expect(l.standings[0].lastActivityAt).toBe(T0 + 2);
  });

  it('thin layers pool into the region', () => {
    const apex = [climb('a1', 'A', 8), climb('a2', 'A', 9)];
    expect(layerUnitFor('A', 'APEX', [...core, ...apex], walls, cfg)).toBe('R');
    expect(layerUnitFor('A', 'CORE', [...core, ...apex], walls, cfg)).toBe('A');
    expect(layerUnitFor('A', 'APEX', apex, [{ id: 'A', regionId: null }], cfg)).toBe('A');
    const out = run([asc('1', 'u', apex[0], 'APEX', T0), asc('2', 'u', core[0], 'CORE', T0)], T0 + H, [...core, ...apex]);
    expect([...out.keys()].sort()).toEqual(['A:CORE', 'R:APEX']);
  });

  it('fresh set is excluded until flipped, then activity is max(effectiveAt, flip)', () => {
    const a = asc('1', 'u', core[0], 'CORE', T0);
    expect(run([a], T0 + H, core, { s1: null }).size).toBe(0);
    const flip = T0 + 10 * H;
    const l = run([a], flip + H, core, { s1: flip }).get('A:CORE')!;
    expect(l.standings[0].lastActivityAt).toBe(flip);
    expect(l.standings[0].raw).toBe(100);
  });

  it('ignores non-territory and future ascents, and unknown climbs', () => {
    const out = run([
      asc('1', 'u', core[0], 'CORE', T0, { countsForTerritory: false }),
      asc('2', 'u', core[1], 'CORE', T0 + 5 * H),
      { ...asc('3', 'u', core[2], 'CORE', T0), climbId: 'nope' },
    ]);
    expect(out.size).toBe(0);
  });

  it('zero-live layer has no holder and heldPct 0', () => {
    const l = run([asc('1', 'u', core[0], 'CORE', T0)], T0 + 96 * H + 20 * D).get('A:CORE')!;
    expect(l.holder).toBeNull();
    expect(l.heldPct).toBe(0);
    expect(l.contested).toBe(false);
  });

  it('ties go to the later activity; fading flag set after shield', () => {
    const l = run([asc('1', 'u', core[0], 'CORE', T0), asc('2', 'v', core[0], 'CORE', T0 + 10 * H)], T0 + 100 * H).get('A:CORE')!;
    expect(l.holder).toBe('v');
    expect(l.contested).toBe(true);
    expect(l.fading).toBe(false);
    expect(run([asc('1', 'u', core[0], 'CORE', T0)], T0 + 100 * H).get('A:CORE')!.fading).toBe(true);
  });
});
