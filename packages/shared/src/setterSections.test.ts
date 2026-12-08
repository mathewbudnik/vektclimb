import { describe, expect, it } from 'vitest';
import { isSectionSpot, placeInSections, sectionPlace, sectionsOf } from './setterSections';

type Pt = [number, number];
const straight: Pt[] = [[0, 0], [100, 0]];
// An L: 60 along, then 40 up. Length 100.
const bent: Pt[] = [[0, 0], [60, 0], [60, 40]];
// A wall outline: out along one face (100 long), back along the other.
const outline: Pt[] = [[0, 0], [100, 0], [100, 2], [0, 2], [0, 0.5]];
// A longer crooked line, like a real wall's.
const crooked: Pt[] = [[12, 40], [55.5, 38], [80, 61.3], [131, 60], [150.2, 22], [201, 25.5], [230, 70]];

describe('sectionsOf', () => {
  it('sections cover the line end to end in order', () => {
    const s = sectionsOf(bent, 4);
    expect(s.map((x) => x.stretch)).toEqual([0, 1, 2, 3]);
    expect(s[0]!.line[0]).toEqual([0, 0]);
    expect(s[3]!.line.at(-1)).toEqual([60, 40]);
    // each one starts where the last ended
    for (let i = 1; i < s.length; i++) expect(s[i]!.line[0]).toEqual(s[i - 1]!.line.at(-1));
    // the corner at 60 along is inside the third section (50 to 75), so that piece keeps the bend
    expect(s[2]!.line).toEqual([[50, 0], [60, 0], [60, 15]]);
    expect(s.map((x) => x.mid)).toEqual([[12.5, 0], [37.5, 0], [60, 2.5], [60, 27.5]]);
  });

  it('a closed outline uses its first half', () => {
    const s = sectionsOf(outline, 2);
    // half of the 203.5 loop is 101.75: the front face and a little round the end, never back along the other face
    expect(s[0]!.line[0]).toEqual([0, 0]);
    expect(s[1]!.line.at(-1)![0]).toBe(100);
    expect(s.every((x) => x.line.every((p) => p[1] <= 2 && p[0] >= 0))).toBe(true);
    expect(s[0]!.mid[1]).toBe(0);
  });

  it('gives nothing for no stretches or no line', () => {
    expect(sectionsOf(straight, 0)).toEqual([]);
    expect(sectionsOf([], 3)).toEqual([]);
  });
});

describe('placeInSections', () => {
  it('puts each climb at the middle of its place', () => {
    // 2 stretches of 4 on 100: places are 12.5 wide
    expect(placeInSections(straight, 2, 4, 0, 0)).toEqual([6.3, 0]);
    expect(placeInSections(straight, 2, 4, 1, 3)).toEqual([93.8, 0]);
  });

  it('on a wall outline the spot stands on the floor in front of the face, not in the wall', () => {
    // the outline's inside is y 0 to 2, so out from the front face is y below 0
    expect(placeInSections(outline, 2, 4, 0, 0)).toEqual([6.4, -5]);
    // a thick block drawn the other way round steps out the other way
    const block: Pt[] = [[0, 0], [0, 10], [100, 10], [100, 0], [0, 0]];
    expect(placeInSections(block, 1, 2, 0, 1)).toEqual([72.5, 15]); // on the y = 10 face, out is above it
    // an open line has no inside: the spot stays on it
    expect(placeInSections(bent, 2, 4, 0, 0)).toEqual([6.3, 0]);
  });

  it('places climbs of a short last stretch inside that stretch', () => {
    // 7 climbs in stretches of 4: the second stretch holds 3, but its piece of wall is still the second half
    const second = sectionsOf(straight, 2)[1]!;
    for (let pos = 0; pos < 4; pos++) {
      const [x] = placeInSections(straight, 2, 4, 1, pos);
      expect(x).toBeGreaterThan(second.line[0]![0]);
      expect(x).toBeLessThan(second.line.at(-1)![0]);
    }
    // and a stretch still held past the end of a plan that shrank gets its own piece
    const [x] = placeInSections(straight, 3, 4, 2, 0);
    expect(x).toBeGreaterThan(66.6);
  });

  it('no two places in one wall share a spot', () => {
    for (const line of [straight, bent, outline, crooked]) {
      const spots = new Set<string>();
      for (let s = 0; s < 20; s++) for (let p = 0; p < 4; p++) spots.add(placeInSections(line, 20, 4, s, p).join());
      expect(spots.size).toBe(80);
    }
  });
});

describe('isSectionSpot', () => {
  it('knows a spot the app worked out, whatever the stretch count was then', () => {
    expect(isSectionSpot(crooked, 4, 1, 2, placeInSections(crooked, 3, 4, 1, 2))).toBe(true);
    expect(isSectionSpot(crooked, 4, 1, 2, placeInSections(crooked, 9, 4, 1, 2))).toBe(true);
  });
  it('a tapped spot is not one', () => {
    expect(isSectionSpot(crooked, 4, 1, 2, [90, 12.4])).toBe(false);
  });
});

describe('sectionPlace', () => {
  it('names a stretch by where it is, not by a number', () => {
    expect([0, 1, 2, 3, 4].map((n) => sectionPlace(n, 5))).toEqual(['left', '2nd from left', 'middle', '2nd from right', 'right']);
    expect([0, 1, 2, 3].map((n) => sectionPlace(n, 4))).toEqual(['left', '2nd from left', '2nd from right', 'right']);
    expect(sectionPlace(0, 1)).toBe('whole wall');
    expect(sectionPlace(2, 8)).toBe('3rd from left');
    expect(sectionPlace(4, 9)).toBe('middle');
  });
});
