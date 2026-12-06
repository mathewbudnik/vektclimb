import { describe, it, expect } from 'vitest';
import { DEFAULT_CONFIG as cfg, bankWall, controlIntegral, latestTierOn, scoreSends } from '../src/index';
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
const core = [1, 2, 3, 4].map((i) => climb(`c${i}`, 'A', 3));
const bank = (ascents: Ascent[], extra: Partial<Parameters<typeof bankWall>[0]> = {}) =>
  bankWall({
    wallId: 'A', setId: 's1', endedAt: T0 + 7 * D, ascents, climbs: core, walls, cfg,
    turfStartAt: { s1: T0 }, setStartedAt: T0, ...extra,
  });

describe('bankWall', () => {
  it('zero ascents -> []', () => expect(bank([])).toEqual([]));

  it('pool 400: only A eligible, A holds -> 280 + 120', () => {
    const ev = bank([
      asc('1', 'A1', core[0], 'CORE', T0 + H), asc('2', 'A1', core[1], 'CORE', T0 + H),
      asc('3', 'B1', core[2], 'CORE', T0 + 2 * H),
    ]);
    expect(ev).toContainEqual({ setId: 's1', tier: 'CORE', userId: 'A1', xp: 280, share: 'pool70' });
    expect(ev).toContainEqual({ setId: 's1', tier: 'CORE', userId: 'A1', xp: 120, share: 'champ30' });
    expect(ev).toHaveLength(2);
  });

  it('both eligible -> 140 each, champion by integral', () => {
    const ev = bank([
      asc('1', 'A1', core[0], 'CORE', T0 + H), asc('2', 'A1', core[1], 'CORE', T0 + H),
      asc('3', 'B1', core[2], 'CORE', T0 + 6 * D, { isFlash: true }), asc('4', 'B1', core[3], 'CORE', T0 + 6 * D),
    ]);
    const p = ev.filter((e) => e.share === 'pool70');
    expect(p.map((e) => [e.userId, e.xp]).sort()).toEqual([['A1', 140], ['B1', 140]]);
    const c = ev.filter((e) => e.share === 'champ30');
    expect(c).toEqual([{ setId: 's1', tier: 'CORE', userId: 'A1', xp: 120, share: 'champ30' }]);
  });

  it('sniping: B holds 7 days, A overtakes in the final hour -> B is champion', () => {
    const ev = bank([
      asc('1', 'B1', core[0], 'CORE', T0 + H), asc('2', 'B1', core[1], 'CORE', T0 + H),
      asc('3', 'A1', core[2], 'CORE', T0 + 7 * D - H), asc('4', 'A1', core[3], 'CORE', T0 + 7 * D - H, { isFlash: true }),
      asc('5', 'A1', core[0], 'CORE', T0 + 7 * D - H, { isFlash: true }),
    ]);
    expect(ev.find((e) => e.share === 'champ30')?.userId).toBe('B1');
  });

  it('warm-ups from higher-tier players do not make them eligible', () => {
    const ev = bank([
      asc('1', 'P1', core[0], 'PRIME', T0 + H), asc('2', 'P1', core[1], 'PRIME', T0 + H),
      asc('3', 'P1', core[2], 'PRIME', T0 + H),
      asc('4', 'A1', core[0], 'CORE', T0 + H), asc('5', 'A1', core[1], 'CORE', T0 + H),
    ]);
    expect(ev.filter((e) => e.share === 'pool70').map((e) => e.userId)).toEqual(['A1']);
  });

  it('pooled wall: champion is most points from this wall; tie -> first to reach', () => {
    const thin = [climb('t1', 'A', 3), climb('t2', 'A', 3)];
    const other = [climb('o1', 'B', 3), climb('o2', 'B', 3), climb('o3', 'B', 3)];
    const ev = bankWall({
      wallId: 'A', setId: 's1', endedAt: T0 + 7 * D,
      ascents: [
        asc('1', 'U', thin[0], 'CORE', T0 + 5 * H), asc('2', 'V', thin[0], 'CORE', T0 + 3 * H),
        asc('3', 'U', other[0], 'CORE', T0 + H), asc('4', 'U', other[1], 'CORE', T0 + H), asc('5', 'U', other[2], 'CORE', T0 + H),
      ],
      climbs: [...thin, ...other], walls, cfg, turfStartAt: { s1: T0 }, setStartedAt: T0,
    });
    // pool = 200; only U/V sent on A's climbs: 1 of 2 -> both eligible (>=50%); 70% = 140 / 2 = 70 each
    expect(ev.filter((e) => e.share === 'pool70').map((e) => [e.userId, e.xp]).sort()).toEqual([['U', 70], ['V', 70]]);
    // equal 100 pts each from wall A's climbs; V reached it first
    expect(ev.find((e) => e.share === 'champ30')).toMatchObject({ userId: 'V', xp: 60 });
  });
});

describe('one champion per wall', () => {
  it('one champion per wall across tiers', () => {
    const base = [climb('b1', 'A', 1), climb('b2', 'A', 1)];
    const all = [...core, ...base];
    const ascents = [
      asc('1', 'cc', core[0], 'CORE', T0 + H), asc('2', 'cc', core[1], 'CORE', T0 + H),
      asc('3', 'bb', base[0], 'BASE', T0 + 4 * D), asc('4', 'bb', base[1], 'BASE', T0 + 4 * D),
      asc('5', 'bb', core[2], 'CORE', T0 + 4 * D, { isFlash: true }), asc('6', 'bb', core[3], 'CORE', T0 + 4 * D),
    ];
    const ev = bank(ascents, { climbs: all });
    const champs = ev.filter((e) => e.share === 'champ30');
    expect(champs).toHaveLength(1);
    expect(champs[0]).toMatchObject({ userId: 'cc', xp: Math.floor(cfg.bank.poolPerClimb * all.length * cfg.bank.champPct) });
    const sends = scoreSends({ ascents, climbs: all, cfg, turfStartAt: { s1: T0 } });
    expect(champs[0]!.tier).toBe(latestTierOn(sends, 'cc', 'A'));
  });
});

describe('controlIntegral', () => {
  it('8 weeks, 50 ascents, under 500 ms', () => {
    const cl = Array.from({ length: 10 }, (_, i) => climb(`k${i}`, 'A', 3));
    const asc50: Ascent[] = Array.from({ length: 50 }, (_, i) =>
      asc(`a${i}`, `u${i % 5}`, cl[i % 10], 'CORE', T0 + i * 24 * H));
    const t = performance.now();
    const m = controlIntegral({
      ascents: asc50, climbs: cl, walls, cfg, now: T0, turfStartAt: { s1: T0 }, from: T0, to: T0 + 56 * D,
    });
    expect(performance.now() - t).toBeLessThan(500);
    expect(m.get('A')!.size).toBeGreaterThan(0);
  });
});
