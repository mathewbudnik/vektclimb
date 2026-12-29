import { describe, it, expect } from 'vitest';
import { DEFAULT_CONFIG as cfg, fadeMultiplier, latestTierOn, scoreLayers, scoreSends } from '../src/index';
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
const run = (ascents: Ascent[], now = T0 + H, climbs: Climb[] = core, turf: Record<string, number | null> = {}, c = cfg) =>
  scoreLayers({ ascents, climbs, walls, cfg: c, now, turfStartAt: turf });
/** The fade is off by default (a capture lasts until the strip); a gym's config can still set one. */
const fades = { ...cfg, fadePerDay: 0.1 };
const runFading = (ascents: Ascent[], now: number) => run(ascents, now, core, {}, fades);

describe('fadeMultiplier', () => {
  it('shield then linear fade to 0, for a gym that sets a fade', () => {
    expect(fadeMultiplier(T0, T0 + 96 * H, fades)).toBe(1);
    expect(fadeMultiplier(T0, T0 + 96 * H + 2 * D, fades)).toBeCloseTo(0.8);
    expect(fadeMultiplier(T0, T0 + 96 * H + 12 * D, fades)).toBe(0);
  });
  it('by default a capture never fades', () => {
    expect(fadeMultiplier(T0, T0 + 400 * D, cfg)).toBe(1);
  });
});

describe('scoreLayers', () => {
  it('empty input', () => expect(run([]).size).toBe(0));

  it('single player holds', () => {
    const l = run([asc('1', 'u', core[0], 'CORE', T0), asc('2', 'u', core[1], 'CORE', T0)]).get('A')!;
    expect(l.holder).toBe('u');
    expect(l.standings[0].raw).toBe(200);
    expect(l.heldPct).toBe(1);
    expect(l.contested).toBe(false);
    expect(l.fading).toBe(false);
  });

  it('200 vs 220 is contested and the leader holds', () => {
    const m = run([
      asc('1', 'u', core[0], 'CORE', T0), asc('2', 'u', core[1], 'CORE', T0 + 1),
      asc('3', 'v', core[2], 'CORE', T0), asc('4', 'v', core[3], 'CORE', T0, { isFlash: true }),
    ]).get('A')!;
    expect(m.holder).toBe('v');
    expect(m.contested).toBe(true);
  });

  it('200 vs 190 is contested', () => {
    const cfg2 = { ...cfg, points: { ...cfg.points, atTier: 100, warmup: 90 } };
    const base = [climb('b1', 'A', 0), ...core];
    const l = scoreLayers({
      ascents: [
        asc('1', 'u', core[0], 'CORE', T0), asc('2', 'u', core[1], 'CORE', T0),
        asc('3', 'v', core[2], 'CORE', T0), asc('4', 'v', base[0], 'CORE', T0 + 1),
      ],
      climbs: base, walls, cfg: cfg2, now: T0 + H, turfStartAt: {},
    }).get('A')!;
    expect(l.standings.map((s) => s.raw)).toEqual([200, 190]);
    expect(l.contested).toBe(true);
  });

  it('a repeat resets the shield', () => {
    const a = asc('1', 'u', core[0], 'CORE', T0);
    const r = asc('2', 'u', core[0], 'CORE', T0 + 5 * D, { isRepeat: true });
    expect(runFading([a], T0 + 7 * D).get('A')!.standings[0].multiplier).toBeLessThan(1);
    const s = runFading([a, r], T0 + 7 * D).get('A')!.standings[0];
    expect(s.multiplier).toBe(1);
    expect(s.raw).toBe(100);
  });

  it('a repeat without a standing does nothing', () => {
    expect(run([asc('1', 'u', core[0], 'CORE', T0, { isRepeat: true })]).size).toBe(0);
  });

  it('duplicate non-repeat sends are treated as repeats', () => {
    const l = run([asc('1', 'u', core[0], 'CORE', T0), asc('2', 'u', core[0], 'CORE', T0 + D)], T0 + 2 * D).get('A')!;
    expect(l.standings[0].raw).toBe(100);
    expect(l.standings[0].lastActivityAt).toBe(T0 + D);
  });

  it('warm-up cap: 3 BASE sends by a CORE player = 50', () => {
    const base = [1, 2, 3].map((i) => climb(`b${i}`, 'A', 1));
    const l = run(base.map((c, i) => asc(`w${i}`, 'u', c, 'CORE', T0 + i)), T0 + H, [...core, ...base]).get('A')!;
    expect(l.standings[0].raw).toBe(50);
    expect(l.standings[0].lastActivityAt).toBe(T0 + 2);
  });

  it('a wall is one layer whatever tiers its climbs and climbers are in', () => {
    const apex = climb('a1', 'A', 8);
    const out = run([asc('1', 'u', apex, 'APEX', T0), asc('2', 'u', core[0], 'CORE', T0)], T0 + H, [...core, apex]);
    expect([...out.keys()]).toEqual(['A']);
    expect(out.get('A')!.unit).toBe('A');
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
    const l = run([a], flip + H, core, { s1: flip }).get('A')!;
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
    const l = runFading([asc('1', 'u', core[0], 'CORE', T0)], T0 + 96 * H + 20 * D).get('A')!;
    expect(l.holder).toBeNull();
    expect(l.heldPct).toBe(0);
    expect(l.contested).toBe(false);
  });

  it('a tie stays with whoever reached the score first, regardless of input order', () => {
    const first = asc('1', 'A', core[0], 'CORE', T0);
    const second = asc('2', 'B', core[1], 'CORE', T0 + 10 * H);
    for (const input of [[first, second], [second, first]]) {
      const l = run(input, T0 + 50 * H).get('A')!;
      expect(l.standings.map((s) => s.live)).toEqual([100, 100]);
      expect(l.holder).toBe('A');
      expect(l.contested).toBe(true);
    }
  });

  it('a repeat does not move reachedAt', () => {
    const a = asc('1', 'A', core[0], 'CORE', T0);
    const b = asc('2', 'B', core[1], 'CORE', T0 + 10 * H);
    const repeat = asc('3', 'A', core[0], 'CORE', T0 + 20 * H, { isRepeat: true });
    const l = run([a, b, repeat], T0 + 50 * H).get('A')!;
    expect(l.holder).toBe('A');
    expect(l.standings.find((s) => s.userId === 'A')!.reachedAt).toBe(T0);
  });

  it('equal effectiveAt results do not depend on input order', () => {
    const base = [climb('b1', 'A', 1), climb('b2', 'A', 1), climb('b3', 'A', 1)];
    const as = base.map((c, i) => asc(`w${i}`, 'u', c, 'CORE', T0));
    const a = run(as, T0 + H, [...core, ...base]).get('A')!;
    const b = run([...as].reverse(), T0 + H, [...core, ...base]).get('A')!;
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
      }).get('A')!;
    };

    it('challenger within 100 who scored 47h ago', () => {
      expect(contested(100, T0 + 1 * H, T0 + 48 * H).contested).toBe(true);
    });
    it.each([[100, true], [99, false]])('gap boundary: 300 vs 100+%i', (w, expected) => {
      expect(contested(w, T0 + 1, T0 + H).contested).toBe(expected);
    });
    it('quiet once the holder has climbed here since: a wall just defended, or just taken, is nobody else\'s fight', () => {
      expect(contested(100, T0 + 1 * H, T0 + 1.5 * H).contested).toBe(true);
      // Level on points at T0 + 1 h; the challenger's next send takes the wall, and the last holder has not answered yet.
      const take = [asc('1', 'u', core[0], 'CORE', T0), asc('2', 'v', core[1], 'CORE', T0 + H), asc('3', 'v', core[2], 'CORE', T0 + 2 * H)];
      const l = run(take, T0 + 3 * H).get('A')!;
      expect([l.holder, l.contested]).toEqual(['v', false]);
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
    const standing = run([first, r5, r8], T0 + 12 * D).get('A')!.standings[0];
    expect(standing.lastActivityAt).toBe(T0 + 5 * D);
  });

  it('heldPct is top live over the sum', () => {
    const l = run([
      asc('1', 'u', core[0], 'CORE', T0), asc('2', 'u', core[1], 'CORE', T0),
      asc('3', 'v', core[2], 'CORE', T0), asc('4', 'v', core[3], 'CORE', T0, { isFlash: true }),
    ]).get('A')!;
    expect(l.heldPct).toBeCloseTo(220 / 420);
  });

  it('fading flag set after shield', () => {
    expect(runFading([asc('1', 'u', core[0], 'CORE', T0)], T0 + 100 * H).get('A')!.fading).toBe(true);
    expect(runFading([asc('1', 'u', core[0], 'CORE', T0)], T0 + 90 * H).get('A')!.fading).toBe(false);
  });

  it('a capture lasts until the strip: months on, the holder still holds at full points', () => {
    const l = run([asc('1', 'u', core[0], 'CORE', T0)], T0 + 90 * D).get('A')!;
    expect(l.holder).toBe('u');
    expect(l.standings[0]!.live).toBe(100);
    expect(l.fading).toBe(false);
  });
});

describe('scoreLayers: stand-in tier', () => {
  const apexLayer = (ls: ReturnType<typeof run>) => ls.get('A')!;
  it('an Apex player on an all-Prime wall: 100 a send, no warm-up cap', () => {
    const prime = [1, 2, 3, 4].map((i) => climb(`p${i}`, 'A', 6));
    // No Apex climbs on A, so the Apex player's sends are scored on the Prime climbs standing in.
    const l = run(prime.map((c, i) => asc(`${i}`, 'u', c, 'APEX', T0)), T0 + H, prime).get('A')!;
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

describe('comeback sends (owner, 2026-12-02): after three weeks, one re-send of a climb counts again', () => {
  const first = asc('1', 'u', core[0], 'CORE', T0, { isFlash: true });
  const again = (id: string, at: number) => asc(id, 'u', core[0], 'CORE', at, { isRepeat: true });
  const rawAt = (ascents: Ascent[], now: number) => run(ascents, now).get('A')!.standings[0]!.raw;

  it('a re-send 21 days on adds a plain send (never a flash)', () => {
    expect(rawAt([first, again('2', T0 + 21 * D)], T0 + 22 * D)).toBe(120 + 100);
  });

  it('a day short of three weeks, a re-send is still a repeat worth nothing', () => {
    expect(rawAt([first, again('2', T0 + 21 * D - 1)], T0 + 22 * D)).toBe(120);
  });

  it('only once: a second re-send, however late, adds nothing', () => {
    expect(rawAt([first, again('2', T0 + 21 * D), again('3', T0 + 60 * D)], T0 + 61 * D)).toBe(220);
  });

  it('an early repeat does not spend the comeback', () => {
    expect(rawAt([first, again('2', T0 + 2 * D), again('3', T0 + 25 * D)], T0 + 26 * D)).toBe(220);
  });

  it('it can take a piece back: 100 against a rival on 200 becomes 300 with the comeback and one new climb', () => {
    const rival = [asc('r1', 'v', core[1], 'CORE', T0 + D), asc('r2', 'v', core[2], 'CORE', T0 + D, { isRepeat: false })];
    const mine = asc('1', 'u', core[0], 'CORE', T0);
    expect(run([mine, ...rival], T0 + 2 * D).get('A')!.holder).toBe('v');
    const l = run([mine, ...rival, asc('2', 'u', core[0], 'CORE', T0 + 30 * D, { isRepeat: true }), asc('3', 'u', core[3], 'CORE', T0 + 30 * D)], T0 + 31 * D).get('A')!;
    expect(l.standings.map((x) => [x.userId, x.raw])).toEqual([['u', 300], ['v', 200]]);
  });

  it('is marked as a comeback in the per-send rows, and a re-send whose first send never counted stays a repeat', () => {
    const rows = scoreSends({ ascents: [first, again('2', T0 + 21 * D)], climbs: core, cfg, turfStartAt: {} });
    expect(rows.map((r) => [r.kind, r.comeback ?? false, r.points])).toEqual([['first', false, 120], ['first', true, 100]]);
    const lone = scoreSends({ ascents: [again('2', T0 + 30 * D)], climbs: core, cfg, turfStartAt: {} });
    expect(lone.map((r) => [r.kind, r.points])).toEqual([['repeat', 0]]);
  });
});

describe('one holder per wall', () => {
  // The wall has a V8 (climbs at the strong climber's grade), so no stand-in tier applies and easy sends stay warm-ups.
  const easy = [0, 1, 1, 2, 2, 8].map((g, i) => climb(`e${i}`, 'A', g));
  it('on a wall that has climbs at the strong climber\'s grade, a V8 on easy climbs cannot out-point a V2 at their own tier', () => {
    // APEX player on BASE climbs: warm-ups, 25 each, only 2 count. BASE player: at-tier, 100 each.
    const l = run([
      asc('1', 'strong', easy[0], 'APEX', T0), asc('2', 'strong', easy[1], 'APEX', T0 + 1), asc('3', 'strong', easy[2], 'APEX', T0 + 2),
      asc('4', 'new', easy[3], 'BASE', T0 + 3),
    ], T0 + H, easy).get('A')!;
    expect(l.holder).toBe('new');
    expect(l.standings.find((s) => s.userId === 'strong')!.raw).toBe(50);
    expect(l.standings.find((s) => s.userId === 'new')!.raw).toBe(100);
  });
  it('on an all-V0-V2 wall, stand-in tiers score an APEX climber at-tier, so 3 APEX sends out-point 2 BASE sends', () => {
    // Pins current behaviour: with no climb at APEX grade the wall stands in, so APEX sends are not warm-ups here.
    const allEasy = [0, 1, 1, 2, 2].map((g, i) => climb(`z${i}`, 'A', g));
    const l = run([
      asc('1', 'strong', allEasy[0], 'APEX', T0), asc('2', 'strong', allEasy[1], 'APEX', T0 + 1), asc('3', 'strong', allEasy[2], 'APEX', T0 + 2),
      asc('4', 'new', allEasy[3], 'BASE', T0 + 3), asc('5', 'new', allEasy[4], 'BASE', T0 + 4),
    ], T0 + H, allEasy).get('A')!;
    expect(l.standings.find((s) => s.userId === 'strong')!.raw).toBe(300);
    expect(l.standings.find((s) => s.userId === 'new')!.raw).toBe(200);
    expect(l.holder).toBe('strong');
  });
  it('climbers of different tiers share one layer per wall', () => {
    const m = run([asc('1', 'a', core[0], 'BASE', T0), asc('2', 'b', core[1], 'PRIME', T0 + 1)]);
    expect([...m.keys()]).toEqual(['A']);
    expect(m.get('A')!.standings.map((s) => s.userId).sort()).toEqual(['a', 'b']);
  });
  it('a stretch send scores 130 on the shared wall', () => {
    const hard = [climb('h1', 'A', 5)];
    const l = run([asc('1', 'new', hard[0], 'BASE', T0)], T0 + H, hard).get('A')!;
    expect(l.holder).toBe('new');
    expect(l.standings[0].raw).toBe(130);
  });
});

describe('latestTierOn', () => {
  const sendsFor = (ascents: Ascent[]) => scoreSends({ ascents, climbs: core, cfg, turfStartAt: {} });
  it("is the tier of the user's latest send on the wall", () => {
    const sends = sendsFor([asc('1', 'u', core[0], 'BASE', T0), asc('2', 'u', core[1], 'CORE', T0 + H), asc('3', 'v', core[2], 'APEX', T0 + 2 * H)]);
    expect(latestTierOn(sends, 'u', 'A')).toBe('CORE');
    expect(latestTierOn(sends, 'v', 'A')).toBe('APEX');
  });
  it('is null with no send on the wall', () => {
    expect(latestTierOn(sendsFor([asc('1', 'u', core[0], 'BASE', T0)]), 'u', 'B')).toBeNull();
    expect(latestTierOn(sendsFor([]), 'u', 'A')).toBeNull();
  });
});
