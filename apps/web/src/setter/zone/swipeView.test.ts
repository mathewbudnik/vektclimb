import { describe, expect, it } from 'vitest';
import { PLASTIC_ANGLE } from '../GymFloorMap';
import { faceSpots, inWallOrder, seenAt, spread, turnFor } from './swipeView';

type Pt = [number, number];
const H = 40;
/** A thin wall 100 long and 4 thick, its climbing side toward +y. */
const thin = { polyline: [[0, 0], [100, 0], [100, 4], [0, 4]] as Pt[] };
/** A square island. */
const island = { polyline: [[0, 0], [60, 0], [60, 60], [0, 60]] as Pt[] };
const at = (id: string, x: number, y: number) => ({ id, pin: [x, y] as Pt });
const ids = (list: { id: string }[]) => list.map((c) => c.id).join('');

describe('spread', () => {
  it('leaves places with room alone', () => expect(spread([10, 40, 80], 14, 0, 100)).toEqual([10, 40, 80]));
  it('parts places that clash round their middle, in order', () => expect(spread([50, 50, 50], 10, 0, 100)).toEqual([40, 50, 60]));
  it('stays between the ends, and is even when there is no room', () => {
    expect(spread([0, 0], 10, 0, 100)).toEqual([5, 15]);
    expect(spread([100, 100, 100, 100], 50, 0, 100)).toEqual([12.5, 37.5, 62.5, 87.5]);
  });
});

describe('the climbs on the wall', () => {
  it('stands each on the face in front of its spot, half way up', () => {
    const [s] = faceSpots(thin, [at('a', 30, 20)], H);
    expect(s!.at).toEqual([30, 4, 20]);
    expect(s!.n![1]).toBeGreaterThan(0);
  });

  it('keeps every climb of a thin wall on the side it is climbed, even a spot just behind its line', () => {
    const spots = faceSpots(thin, [at('a', 20, 20), at('b', 50, 1), at('c', 80, 20)], H);
    expect(spots.every((s) => s.n![1] > 0)).toBe(true);
  });

  it('leaves out a climb with no spot, and lists it last', () => {
    const climbs = [{ id: 'x', pin: null }, at('a', 30, 20), at('b', 70, 20)];
    const spots = faceSpots(thin, climbs, H);
    expect(spots).toHaveLength(2);
    expect(inWallOrder(climbs, spots, thin, PLASTIC_ANGLE).at(-1)!.id).toBe('x');
  });

  it('turns a wall to show its climbs, and reads them left to right there, whichever way its outline is drawn', () => {
    for (const wall of [thin, { polyline: [...thin.polyline].reverse() }])
      for (const y of [20, -20]) {
        const climbs = [at('a', 10, y), at('b', 50, y), at('c', 90, y)];
        const spots = faceSpots(wall, climbs, H);
        const angle = turnFor(wall, spots, H, PLASTIC_ANGLE);
        expect(spots.every((s) => seenAt(s, angle))).toBe(true);
        // Plan y runs down the screen, so from the +y side +x is on the right.
        expect(ids(inWallOrder(climbs, spots, wall, angle))).toBe(y > 0 ? 'abc' : 'cba');
      }
  });

  it('turns an island to the climb picked, and goes round it once', () => {
    const climbs = [at('a', 30, -9), at('b', 69, 30), at('c', 30, 69), at('d', -9, 30)];
    const spots = faceSpots(island, climbs, H);
    for (const s of spots) expect(seenAt(s, turnFor(island, spots, H, PLASTIC_ANGLE, s.id))).toBe(true);
    const order = ids(inWallOrder(climbs, spots, island, PLASTIC_ANGLE));
    expect('abcdabcd' + 'dcbadcba').toContain(order);
  });
});
