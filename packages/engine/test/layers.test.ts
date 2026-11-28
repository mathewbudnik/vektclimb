import { describe, it, expect } from 'vitest';
import { DEFAULT_CONFIG as cfg, fadeMultiplier, scoreLayers, scoreSends } from '../src/index';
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

  it('no pooling: a wall with 1 climb at a tier is its own layer', () => {
    const apex = climb('a1', 'A', 8);
    const out = run([asc('1', 'u', apex, 'APEX', T0), asc('2', 'u', core[0], 'CORE', T0)], T0 + H, [...core, apex]);
    expect([...out.keys()].sort()).toEqual(['A:APEX', 'A:CORE']);
    expect(out.get('A:APEX')!.unit).toBe('A');
  });

  it('one send never takes more than one wall', () => {
    const wallsR = ['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7'].map((id) => ({ id, regionId: 'r1' }));
    const baseClimbs = wallsR.map((w) => climb(`b-${w.id}`, w.id, 1));
    const out = scoreLayers({
      ascents: [asc('1', 'u1', baseClimbs[0], 'BASE', T0)],
      climbs: baseClimbs, walls: wallsR, cfg, now: T0 + H, turfStartAt: {},
    });
    expect([...out.values()].filter((l) => l.holder === 'u1')).toHaveLength(1);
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

  it('a tie stays with whoever reached the score first, regardless of input order', () => {
    const first = asc('1', 'A', core[0], 'CORE', T0);
    const second = asc('2', 'B', core[1], 'CORE', T0 + 10 * H);
    for (const input of [[first, second], [second, first]]) {
      const l = run(input, T0 + 50 * H).get('A:CORE')!;
      expect(l.standings.map((s) => s.live)).toEqual([100, 100]);
      expect(l.holder).toBe('A');
      expect(l.contested).toBe(true);
    }
  });

  it('a repeat does not move reachedAt', () => {
    const a = asc('1', 'A', core[0], 'CORE', T0);
    const b = asc('2', 'B', core[1], 'CORE', T0 + 10 * H);
    const repeat = asc('3', 'A', core[0], 'CORE', T0 + 20 * H, { isRepeat: true });
    const l = run([a, b, repeat], T0 + 50 * H).get('A:CORE')!;
    expect(l.holder).toBe('A');
    expect(l.standings.find((s) => s.userId === 'A')!.reachedAt).toBe(T0);
  });

  it('equal effectiveAt results do not depend on input order', () => {
    const base = [climb('b1', 'A', 1), climb('b2', 'A', 1), climb('b3', 'A', 1)];
    const as = base.map((c, i) => asc(`w${i}`, 'u', c, 'CORE', T0));
    const a = run(as, T0 + H, [...core, ...base]).get('A:CORE')!;
    const b = run([...as].reverse(), T0 + H, [...core, ...base]).get('A:CORE')!;
    expect(a).toEqual(b);
  });

  describe('contested: within 100 live points and a scoring send in the last 48h', () => {
    // u scores 300 (3 sends at tier); v scores 100 + a warm-up of w points on a Base climb
    const contested = (w: number, vAt: number, now: number, extra: Ascent[] = []) => {
      const cfg2 = { ...cfg, points: { ...cfg.points, warmup: w } };
      const base = climb('b1', 'A', 1);
      return scoreLayers({
        ascents: [
          asc('1', 'u', core[0], 'CORE', T0), asc('2', 'u', core[1], 'CORE', T0), asc('3', 'u', core[2], 'CORE', T0),
          asc('4', 'v', core[3], 'CORE', T0), asc('5', 'v', base, 'CORE', vAt),
          ...extra,
        ],
        climbs: [...core, base], walls, cfg: cfg2, now, turfStartAt: {},
      }).get('A:CORE')!;
    };

    it('challenger within 100 who scored 47h ago', () => {
      expect(contested(100, T0 + 1 * H, T0 + 48 * H).contested).toBe(true);
    });
    it.each([[100, true], [99, false]])('gap boundary: 300 vs 100+%i', (w, expected) => {
      expect(contested(w, T0, T0 + H).contested).toBe(expected);
    });
    it('not contested once 48h pass since the challenger\'s last scoring send', () => {
      expect(contested(100, T0 + 1 * H, T0 + 50 * H).contested).toBe(false);
    });
    it('a repeat does not keep a wall contested', () => {
      const repeat = asc('6', 'v', core[3], 'CORE', T0 + 49 * H, { isRepeat: true });
      const l = contested(100, T0 + 1 * H, T0 + 50 * H, [repeat]);
      expect(l.standings.find((s) => s.userId === 'v')!.lastActivityAt).toBe(T0 + 49 * H);
      expect(l.contested).toBe(false);
    });
  });

  it('a repeat refreshes fade at most once per 7 days', () => {
    const first = asc('1', 'u', core[0], 'CORE', T0);
    const r5 = asc('2', 'u', core[0], 'CORE', T0 + 5 * D, { isRepeat: true });
    const r8 = asc('3', 'u', core[0], 'CORE', T0 + 8 * D, { isRepeat: true });
    const standing = run([first, r5, r8], T0 + 12 * D).get('A:CORE')!.standings[0];
    expect(standing.lastActivityAt).toBe(T0 + 5 * D);
  });

  it('heldPct is top live over the sum', () => {
    const l = run([
      asc('1', 'u', core[0], 'CORE', T0), asc('2', 'u', core[1], 'CORE', T0),
      asc('3', 'v', core[2], 'CORE', T0), asc('4', 'v', core[3], 'CORE', T0, { isFlash: true }),
    ]).get('A:CORE')!;
    expect(l.heldPct).toBeCloseTo(220 / 420);
  });

  it('fading flag set after shield', () => {
    expect(run([asc('1', 'u', core[0], 'CORE', T0)], T0 + 100 * H).get('A:CORE')!.fading).toBe(true);
    expect(run([asc('1', 'u', core[0], 'CORE', T0)], T0 + 90 * H).get('A:CORE')!.fading).toBe(false);
  });
});

describe('scoreLayers: stand-in tier', () => {
  const apexLayer = (ls: ReturnType<typeof run>) => [...ls.values()].find((l) => l.tier === 'APEX')!;
  it('an Apex player on an all-Prime wall: 100 a send, no warm-up cap', () => {
    const prime = [1, 2, 3, 4].map((i) => climb(`p${i}`, 'A', 6));
    // No Apex climbs on A, so A:APEX is its own layer, scored on the Prime climbs standing in.
    const l = run(prime.map((c, i) => asc(`${i}`, 'u', c, 'APEX', T0)), T0 + H, prime).get('A:APEX')!;
    expect(l.standings[0]!.raw).toBe(400);
  });
  it('a stripped Apex climb does not count as one on the wall: Prime still stands in', () => {
    const cs = [{ ...climb('x', 'A', 9), removed: true }, ...[1, 2, 3].map((i) => climb(`p${i}`, 'A', 6))];
    expect(apexLayer(run(cs.slice(1).map((c, i) => asc(`${i}`, 'u', c, 'APEX', T0)), T0 + H, cs)).standings[0]!.raw).toBe(300);
  });
  it('one Apex climb on the wall: Prime sends stay warm-ups (25, cap 2)', () => {
    const cs = [climb('x', 'A', 9), ...[1, 2, 3].map((i) => climb(`p${i}`, 'A', 6))];
    expect(apexLayer(run(cs.slice(1).map((c, i) => asc(`${i}`, 'u', c, 'APEX', T0)), T0 + H, cs)).standings[0]!.raw).toBe(50);
  });
  it('Base climbs below a Prime stand-in stay warm-ups', () => {
    const cs = [climb('p', 'A', 6), climb('b1', 'A', 1), climb('b2', 'A', 1), climb('b3', 'A', 1)];
    const ascents = ['b1', 'b2', 'b3'].map((id, i) => asc(`${i}`, 'u', cs.find((c) => c.id === id)!, 'APEX', T0));
    expect(apexLayer(run(ascents, T0 + H, cs)).standings[0]!.raw).toBe(50);
  });
  it('a repeat of a stand-in climb scores 0', () => {
    const prime = [1, 2, 3].map((i) => climb(`p${i}`, 'A', 6));
    const ls = run([asc('1', 'u', prime[0]!, 'APEX', T0), asc('2', 'u', prime[0]!, 'APEX', T0 + 1, { isRepeat: true })], T0 + H, prime);
    expect(apexLayer(ls).standings[0]!.raw).toBe(100);
  });
  it('the stand-in is per set: an old set\'s Apex climb does not block a new set', () => {
    const cs = [climb('old', 'A', 9, 's0'), climb('p1', 'A', 6, 's1')];
    expect(apexLayer(run([asc('1', 'u', cs[1]!, 'APEX', T0)], T0 + H, cs)).standings[0]!.raw).toBe(100);
  });
});

describe('scoreSends', () => {
  it('a repeat carries the first send\'s points', () => {
    const sends = scoreSends({
      ascents: [asc('1', 'u', core[0], 'CORE', T0, { isFlash: true }), asc('2', 'u', core[0], 'CORE', T0 + D, { isRepeat: true })],
      climbs: core, cfg, turfStartAt: {},
    });
    expect(sends.map((s) => [s.kind, s.points, s.firstPoints])).toEqual([['first', 120, 120], ['repeat', 0, 120]]);
  });
});
