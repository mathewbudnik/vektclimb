import { describe, expect, it } from 'vitest';
import { bandLevel, bestTotal, climberLevel, DEFAULT_CONFIG, HANDICAP, handicapPoints, scoreLayers, scoreSends, type Ascent, type Climb, type GymConfig } from '../src/index';

const cfg: GymConfig = { ...DEFAULT_CONFIG, handicap: HANDICAP };
const DAY = 86_400_000;
const T0 = Date.UTC(2026, 10, 1, 12);
const pts = (grade: number, level: number, flash = false) => handicapPoints(grade, level, flash ? 1 : null, HANDICAP);

describe('handicapPoints (owner, 2026-12-29)', () => {
  it('pays by how hard the climb is for the climber', () => {
    expect([pts(3, 3), pts(3, 5), pts(3, 8)]).toEqual([110, 100, 70]);
    expect([pts(5, 5), pts(8, 8)]).toEqual([120, 120]);
  });
  it('a climb above your grade pays more, a flash 30 on top', () => {
    expect(pts(4, 3)).toBe(120);
    expect(pts(3, 3, true)).toBe(140);
  });
  it('a second try adds 20 and a third 10; later tries, and tries nobody counted, add nothing (owner, 2026-12-29)', () => {
    expect([1, 2, 3, 4, null].map((t) => handicapPoints(3, 3, t, HANDICAP))).toEqual([140, 130, 120, 110, 110]);
  });
  it('every score ends in 0 (owner, 2026-12-29)', () => {
    for (let g = 0; g <= 17; g++) for (let l = 0; l <= 17; l++) for (const t of [1, 2, 3, 4, null]) expect(handicapPoints(g, l, t, HANDICAP) % 10).toBe(0);
  });
  it('a harder climb never pays less', () => {
    for (let l = 0; l <= 17; l++) for (let g = 1; g <= 17; g++) expect(pts(g, l)).toBeGreaterThanOrEqual(pts(g - 1, l));
  });
  it('a climb far above your grade pays no more than if you climbed one grade below it: a new climber is not a jackpot', () => {
    expect(pts(8, 0)).toBe(pts(8, 7));
  });
  it('never falls under the floor', () => expect(pts(0, 17)).toBe(10));
});

describe('climberLevel', () => {
  const sends = (...grades: number[]) => grades.map((grade) => ({ grade, at: T0 }));
  it('is the fourth-hardest send of the window', () => expect(climberLevel(sends(7, 6, 6, 5, 2, 1), 'PRIME', T0, cfg)).toBe(5));
  it('with fewer than four sends it is the easiest of them, and 0 with none', () => {
    expect(climberLevel(sends(4, 2), 'BASE', T0, cfg)).toBe(2);
    expect(climberLevel([], 'BASE', T0, cfg)).toBe(0);
  });
  it('sends older than the window do not count', () => expect(climberLevel([{ grade: 5, at: T0 - 61 * DAY }], 'BASE', T0, cfg)).toBe(0));
  it('never under the band the climber is placed in', () => expect(climberLevel(sends(3, 3, 3, 3), 'PRIME', T0, cfg)).toBe(5));
  it('a send saved before levels were kept is read from its band', () => {
    expect((['BASE', 'CORE', 'PRIME', 'APEX'] as const).map((t) => bandLevel(t, cfg))).toEqual([1, 3, 6, 8]);
  });
});

describe('bestTotal', () => {
  it('adds the best three', () => expect(bestTotal([109, 40, 119, 129, 95], cfg)).toEqual({ total: 357, best: [129, 119, 109] }));
  it('adds everything without the handicap', () => expect(bestTotal([1, 2, 3, 4], DEFAULT_CONFIG).total).toBe(10));
});

describe('a wall under the handicap', () => {
  const climbs: Climb[] = [3, 3, 3, 3, 5, 5].map((grade, i) => ({ id: `c${i}`, wallId: 'A', setId: 's', grade, spatialIndex: i, holdColor: 'red', styleTags: [] }));
  let n = 0;
  const send = (userId: string, i: number, levelAtSend: number | null, o: Partial<Ascent> = {}): Ascent => ({
    id: `a${++n}`, userId, climbId: `c${i}`, wallId: 'A', setId: 's', tierAtSend: 'CORE', levelAtSend, isFlash: false, isRepeat: false, effectiveAt: T0 + n * 1000, countsForTerritory: true, ...o,
  });
  const wall = (ascents: Ascent[], c = cfg) => scoreLayers({ ascents, climbs, walls: [{ id: 'A', regionId: null }], cfg: c, now: T0 + DAY, turfStartAt: {} }).get('A')!;

  it('only the best three sends count', () => {
    const l = wall([send('v3', 0, 3), send('v3', 1, 3), send('v3', 2, 3), send('v3', 3, 3)]);
    expect(l.standings[0]).toMatchObject({ live: 330, best: [110, 110, 110] });
  });
  it('a send that does not better the best three does not renew the climb time', () => {
    const sends = [0, 1, 2, 3].map((i) => send('v3', i, 3));
    expect(wall(sends).standings[0]!.reachedAt).toBe(sends[2]!.effectiveAt);
  });
  it('a V3 climber who sends three takes the wall from a V5 climber who sent two', () => {
    const l = wall([send('v5', 4, 5), send('v5', 5, 5), send('v3', 0, 3), send('v3', 1, 3), send('v3', 2, 3)]);
    expect(l.holder).toBe('v3');
  });
  it('reads the try from what was counted before the send; a comeback send earns no bonus', () => {
    const first = send('u', 0, 3, { triesBefore: 1 });
    const back = send('u', 0, 3, { isRepeat: true, triesBefore: null, effectiveAt: T0 + 30 * DAY });
    expect(scoreSends({ ascents: [first, back], climbs, cfg, turfStartAt: {} }).map((x) => x.points)).toEqual([130, 110]);
  });
  it('the holder keeps a tie, and a second-try send breaks it (owner, 2026-12-29)', () => {
    const maya = [0, 1, 2].map((i) => send('maya', i, 3));
    expect(wall([...maya, ...[0, 1, 2].map((i) => send('me', i, 3))]).holder).toBe('maya');
    expect(wall([...maya, ...[0, 1, 2].map((i) => send('me', i, 3, i === 2 ? { triesBefore: 1 } : {}))]).holder).toBe('me');
  });
  it('a send with no saved level is scored from its band', () => {
    expect(scoreSends({ ascents: [send('u', 0, null)], climbs, cfg, turfStartAt: {} })[0]!.points).toBe(110);
  });
  it('a gym without the handicap scores as before', () => {
    const l = wall([0, 1, 2, 3].map((i) => send('v3', i, 3)), DEFAULT_CONFIG);
    expect(l.standings[0]!.live).toBe(400);
  });
});
