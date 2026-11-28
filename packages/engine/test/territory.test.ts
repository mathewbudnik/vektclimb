import { describe, expect, it, vi } from 'vitest';
import { monthOf, sectionPodium, territorySummary } from '../src/index';
import type { Ascent, LayerState, ScoredSend, Tier, Wall } from '../src/index';

const T0 = Date.UTC(2026, 10, 1, 12);
const END = Date.UTC(2026, 11, 1);

/** A layer held by `holder` since `at` (the holder's reachedAt). */
const layer = (unit: string, holder: string | null, at = T0, tier: Tier = 'BASE'): LayerState => ({
  key: `${unit}:${tier}`,
  unit,
  tier,
  standings: holder ? [{ userId: holder, raw: 100, live: 100, multiplier: 1, lastActivityAt: at, reachedAt: at }] : [],
  holder,
  heldPct: holder ? 1 : 0,
  contested: false,
  fading: false,
});

const walls: Wall[] = [
  { id: 'w1', regionId: 'R1' },
  { id: 'w2', regionId: 'R1' },
  { id: 'w3', regionId: 'R1' },
  { id: 'w4', regionId: 'R2' },
];
const regions = [
  { id: 'R1', name: 'Middle island', wallIds: ['w1', 'w2', 'w3'] },
  { id: 'R2', name: 'Corner', wallIds: ['w4'] },
];
const sideOf = (u: string) => ({ ana: 'crewA', bo: 'crewA', cy: 'crewB' })[u] ?? u;

const run = (layers: LayerState[], prev = new Map<string, string>(), tier: Tier = 'BASE') =>
  territorySummary({ layers, walls, regions, sideOf, prev, tier, month: '2026-11', monthEndsAt: END });

describe('territorySummary', () => {
  it('the side with the most walls holds the area and the gym', () => {
    const t = run([layer('w1', 'ana'), layer('w2', 'bo'), layer('w3', 'cy'), layer('w4', 'cy')]);
    const a = t.areas.find((x) => x.regionId === 'R1')!;
    expect(a).toEqual({ regionId: 'R1', name: 'Middle island', holder: 'crewA', ranked: ['crewA', 'crewB'], counts: { crewA: 2, crewB: 1 }, open: 0 });
    expect(t.gym.holder).toBe('crewA'); // 2 to 2, same time: the lower id, so it is stable
    expect(t.gym.counts).toEqual({ crewA: 2, crewB: 2 });
    expect(t.gym.endsAt).toBe(END);
    expect(t.tier).toBe('BASE');
  });

  it('an exact tie keeps the previous holder when it is among the tied sides', () => {
    const layers = [layer('w1', 'ana', T0 + 5), layer('w2', 'cy', T0 + 1)];
    const kept = run(layers, new Map([['area:R1:BASE', 'crewA']]));
    expect(kept.areas[0]!.holder).toBe('crewA');
    const other = run(layers, new Map([['area:R1:BASE', 'crewB']]));
    expect(other.areas[0]!.holder).toBe('crewB');
  });

  it('a tie with no usable previous holder goes to the earliest reachedAt', () => {
    const layers = [layer('w1', 'ana', T0 + 5), layer('w2', 'cy', T0 + 1)];
    expect(run(layers).areas[0]!.holder).toBe('crewB');
    expect(run(layers, new Map([['area:R1:BASE', 'ghost']])).areas[0]!.holder).toBe('crewB');
  });

  it('the earliest-held wall of a side is the one that counts', () => {
    const layers = [layer('w1', 'ana', T0 + 9), layer('w2', 'bo', T0 + 2), layer('w3', 'cy', T0 + 3), layer('w4', 'cy', T0 + 4)];
    const t = run(layers);
    expect(t.gym.counts).toEqual({ crewA: 2, crewB: 2 });
    expect(t.gym.holder).toBe('crewA');
  });

  it('the gym tie reads its own prev key, by tier and month', () => {
    const layers = [layer('w1', 'ana', T0 + 5), layer('w4', 'cy', T0 + 1)];
    const prev = new Map([['gym:BASE:2026-11', 'crewA']]);
    expect(run(layers, prev).gym.holder).toBe('crewA');
    expect(run(layers, new Map([['gym:BASE:2026-10', 'crewA']])).gym.holder).toBe('crewB');
  });

  it('a region layer holds nothing: walls count only for their own layer', () => {
    const t = run([layer('R1', 'ana')]);
    const a = t.areas.find((x) => x.regionId === 'R1')!;
    expect(a.counts).toEqual({});
    expect(a.holder).toBeNull();
    expect(a.open).toBe(3);
  });

  it('a crewless player is a side of one', () => {
    const t = run([layer('w1', 'dee'), layer('w2', 'dee'), layer('w3', 'ana')]);
    expect(t.areas[0]!.counts).toEqual({ dee: 2, crewA: 1 });
    expect(t.areas[0]!.holder).toBe('dee');
  });

  it('only the asked tier counts', () => {
    const t = run([layer('w1', 'ana', T0, 'CORE')]);
    expect(t.areas.every((a) => a.holder === null)).toBe(true);
  });

  it('an empty month gives every area no holder and all walls open', () => {
    const t = run([]);
    expect(t.areas.map((a) => [a.holder, a.open])).toEqual([[null, 3], [null, 1]]);
    expect(t.gym).toEqual({ holder: null, counts: {}, endsAt: END });
  });

  it('a layer with no holder leaves its wall open', () => {
    const t = run([layer('w1', null), layer('w2', 'ana')]);
    expect(t.areas[0]!.open).toBe(2);
  });
});

describe('territorySummary: a side id that changed', () => {
  it('a tie stored under a user id stays with the crew that user has since joined', () => {
    const layers = [layer('w1', 'ana', T0 + 5), layer('w2', 'cy', T0 + 1)];
    // Ana is crewA now; prev was written when she was a side of one.
    const t = run(layers, new Map([['area:R1:BASE', 'ana']]));
    expect(t.areas[0]!.holder).toBe('crewA');
    expect(run(layers, new Map([['gym:BASE:2026-11', 'ana']])).gym.holder).toBe('crewA');
  });
});

describe('territorySummary: ranked', () => {
  it('ranked lists every side holding a wall, most walls first; holder is ranked[0]', () => {
    const a = run([layer('w1', 'ana'), layer('w2', 'bo'), layer('w3', 'cy')]).areas[0]!;
    expect(a.ranked).toEqual(['crewA', 'crewB']);
    expect(a.holder).toBe('crewA');
    const three = run([layer('w1', 'ana'), layer('w2', 'bo'), layer('w3', 'dee')]).areas[0]!;
    expect(three.ranked).toEqual(['crewA', 'dee']);
  });
  // A bigger area, so there is room for a leader and a tie below it.
  const big = Array.from({ length: 6 }, (_, i) => ({ id: `b${i + 1}`, regionId: 'RB' }));
  const bigRun = (layers: LayerState[], prev = new Map<string, string>()) =>
    territorySummary({ layers, walls: big, regions: [{ id: 'RB', name: 'Big', wallIds: big.map((w) => w.id) }], sideOf, prev, tier: 'BASE', month: '2026-11', monthEndsAt: END }).areas[0]!;

  it('a tie for 2nd goes to the side whose earliest wall was reached first, then by id', () => {
    // dee leads with 3; zed and crewB (cy) tie on 1 wall each for 2nd.
    const byTime = bigRun([layer('b1', 'dee'), layer('b2', 'dee'), layer('b3', 'dee'), layer('b4', 'zed', T0 + 1), layer('b5', 'cy', T0 + 5)]);
    expect(byTime.ranked).toEqual(['dee', 'zed', 'crewB']); // zed's wall came first, though 'crewB' < 'zed' by id
    const byId = bigRun([layer('b1', 'dee'), layer('b2', 'dee'), layer('b3', 'dee'), layer('b4', 'zed', T0), layer('b5', 'cy', T0)]);
    expect(byId.ranked).toEqual(['dee', 'crewB', 'zed']); // same reachedAt: lower id first
  });
  it('a side holding no walls is not ranked', () => {
    expect(run([layer('w1', 'ana')]).areas[0]!.ranked).toEqual(['crewA']);
    expect(run([]).areas[0]!.ranked).toEqual([]);
  });
  it('the previous holder keeps 1st on a tie, and the rest follow by reachedAt', () => {
    const l = [layer('w1', 'ana', T0 + 5), layer('w2', 'cy', T0 + 1), layer('w3', 'dee', T0 + 3)];
    const prev = new Map([['area:R1:BASE', 'ana']]);
    // all three tie on one wall: ana (now crewA) keeps 1st, then cy (T0+1), then dee (T0+3)
    expect(run(l, prev).areas[0]!.ranked).toEqual(['crewA', 'crewB', 'dee']);
  });
  it('the previous holder gets no bonus below 1st', () => {
    // dee leads with 2; crewB (reached T0+1) and crewA (reached T0+9) tie below. crewA held it last week.
    const l = [layer('b1', 'dee'), layer('b2', 'dee'), layer('b3', 'cy', T0 + 1), layer('b4', 'ana', T0 + 9)];
    const a = bigRun(l, new Map([['area:RB:BASE', 'crewA']]));
    expect(a.ranked).toEqual(['dee', 'crewB', 'crewA']);
    expect(a.holder).toBe('dee');
  });
});

describe('sectionPodium', () => {
  const WEEK = Date.UTC(2026, 10, 16);
  const ENDS = WEEK + 7 * 86_400_000;
  const sections = [{ id: 'r1', wallIds: ['w1', 'w2'] }];
  const send = (id: string, userId: string, wallId: string, points: number, at: number, kind: 'first' | 'repeat' = 'first', tier: Tier = 'CORE'): ScoredSend => ({
    ascent: { id, userId, climbId: id, wallId, setId: 's', tierAtSend: tier, isFlash: false, isRepeat: kind === 'repeat', effectiveAt: at, countsForTerritory: true } as Ascent,
    wallId, setId: 's', tier, kind, points, firstPoints: points, at,
  });
  const run = (sends: ScoredSend[], layers = new Map()) => sectionPodium({ sends, layers, regions: sections, tier: 'CORE', weekStart: WEEK, endsAt: ENDS });
  const day = (n: number) => WEEK + n * 86_400_000;

  it('ranks climbers by points that week, not crews by walls', () => {
    // Ann 100 + 130 across two walls, Bo 100, Cy 25. Ann and Cy share a crew: irrelevant.
    const podium = run([send('1', 'ann', 'w1', 100, day(1)), send('2', 'ann', 'w2', 130, day(2)), send('3', 'bo', 'w1', 100, day(1)), send('4', 'cy', 'w2', 25, day(1))]);
    expect(podium.map((p) => [p.userId, p.place, p.xp])).toEqual([['ann', 1, 30], ['bo', 2, 20], ['cy', 3, 10]]);
    expect(podium[0]).toMatchObject({ regionId: 'r1', points: 230 });
  });
  it('sends before weekStart do not count toward the podium', () => {
    const podium = run([send('1', 'old', 'w1', 500, WEEK - 1000), send('2', 'bo', 'w1', 10, day(1))]);
    expect(podium.find((p) => p.userId === 'old')).toBeUndefined();
    expect(podium.map((p) => p.userId)).toEqual(['bo']);
  });
  it('repeats never place a climber on the podium', () => {
    expect(run([send('1', 'ann', 'w1', 0, day(1), 'repeat')])).toEqual([]);
  });
  it('a send at or after endsAt, another tier or another section does not count', () => {
    expect(run([send('1', 'a', 'w1', 50, ENDS), send('2', 'b', 'w1', 50, day(1), 'first', 'BASE'), send('3', 'c', 'w9', 50, day(1))])).toEqual([]);
  });
  it('scales each send by the climber\'s fade multiplier on that wall at endsAt', () => {
    const standing = (userId: string, multiplier: number) => ({ userId, raw: 100, live: 100 * multiplier, multiplier, lastActivityAt: day(1), reachedAt: day(1) });
    const layers = new Map([['w1:CORE', { standings: [standing('ann', 0.5), standing('bo', 1)] }]]) as never;
    const podium = run([send('1', 'ann', 'w1', 100, day(1)), send('2', 'bo', 'w1', 60, day(1))], layers);
    expect(podium.map((p) => [p.userId, p.points])).toEqual([['bo', 60], ['ann', 50]]);
  });
  it('breaks a points tie by the earlier last scoring send, then the lower userId', () => {
    expect(run([send('1', 'zed', 'w1', 40, day(1)), send('2', 'amy', 'w1', 40, day(2)), send('3', 'bob', 'w1', 40, day(2))]).map((p) => p.userId)).toEqual(['zed', 'amy', 'bob']);
  });
  it('a climber with zero points does not place; at most three place', () => {
    const podium = run([send('1', 'a', 'w1', 0, day(1)), ...['b', 'c', 'd', 'e'].map((u, i) => send(`x${i}`, u, 'w1', 10 + i, day(1)))]);
    expect(podium.map((p) => p.userId)).toEqual(['e', 'd', 'c']);
  });
});

describe('monthOf', () => {
  it('is the calendar month in the zone, ending at its next midnight', () => {
    expect(monthOf(Date.UTC(2026, 10, 30, 23, 30), 'Europe/London')).toEqual({ key: '2026-11', endsAt: Date.UTC(2026, 11, 1), zone: 'Europe/London' });
  });
  it('a late-evening UTC instant is already tomorrow east of Greenwich', () => {
    const m = monthOf(Date.UTC(2026, 10, 30, 23, 30), 'Asia/Tokyo');
    expect(m.key).toBe('2026-12');
    expect(m.endsAt).toBe(Date.UTC(2026, 11, 31, 15));
  });
  it('Chicago: the month rolls over at local midnight, not UTC midnight', () => {
    const before = monthOf(Date.UTC(2026, 11, 1, 5, 59), 'America/Chicago'); // Nov 30, 11:59 pm CST
    expect(before.key).toBe('2026-11');
    expect(before.endsAt).toBe(Date.UTC(2026, 11, 1, 6));
    expect(monthOf(Date.UTC(2026, 11, 1, 6, 0), 'America/Chicago').key).toBe('2026-12');
  });
  it('Chicago across DST: March ends at CDT midnight, November at CST midnight', () => {
    const mar = monthOf(Date.UTC(2026, 2, 10, 12), 'America/Chicago'); // DST began Mar 8
    expect(mar.key).toBe('2026-03');
    expect(mar.endsAt).toBe(Date.UTC(2026, 3, 1, 5)); // Apr 1, 00:00 CDT
    const nov = monthOf(Date.UTC(2026, 10, 15, 12), 'America/Chicago'); // DST ended Nov 1
    expect(nov.endsAt).toBe(Date.UTC(2026, 11, 1, 6)); // Dec 1, 00:00 CST
    const oct = monthOf(Date.UTC(2026, 9, 15, 12), 'America/Chicago');
    expect(oct.endsAt).toBe(Date.UTC(2026, 10, 1, 5)); // Nov 1, 00:00 CDT, before the 2 am change
  });
  it('an unknown zone falls back to UTC and says so', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const m = monthOf(Date.UTC(2026, 6, 15), 'Nowhere/Land');
    expect(m.endsAt).toBe(Date.UTC(2026, 7, 1));
    expect(m.zone).toBe('UTC');
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
