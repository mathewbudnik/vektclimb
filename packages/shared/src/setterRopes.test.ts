import { describe, expect, it } from 'vitest';
import { gradeLabelOf, MAX_GRADE } from './setter';
import {
  anchorFraction,
  MAX_BOULDER_GRADE,
  anchorLayout,
  anchorOfPlace,
  anchorsOfPlaces,
  anchorsOfStretch,
  anchorsText,
  defaultPlaces,
  placeCount,
  pointAlong,
  ROPE_GRADES,
} from './setterRopes';

describe('gradeLabelOf by kind', () => {
  it('keeps boulder labels as they were', () => {
    expect(gradeLabelOf(0, 'boulder')).toBe('V0');
    expect(gradeLabelOf(17, 'boulder')).toBe('V17');
    expect(gradeLabelOf(null, 'boulder')).toBe('V?');
  });
  it('labels a rope grade on the multi-gym ordinal scale', () => {
    expect(gradeLabelOf(0, 'rope')).toBe('5.Intro');
    expect(gradeLabelOf(1, 'rope')).toBe('5.4');
    expect(gradeLabelOf(6, 'rope')).toBe('5.9');
    expect(gradeLabelOf(7, 'rope')).toBe('5.10a');
    expect(gradeLabelOf(10, 'rope')).toBe('5.10d');
    expect(gradeLabelOf(17, 'rope')).toBe('5.12c');
    expect(gradeLabelOf(null, 'rope')).toBe('5.?');
    expect(gradeLabelOf(18, 'rope')).toBe('5.12d');
    expect(gradeLabelOf(19, 'rope')).toBe('5.13a');
    expect(gradeLabelOf(26, 'rope')).toBe('5.14d');
    expect(gradeLabelOf(27, 'rope')).toBe('5.?');
  });
  it('has one label per storable grade', () => {
    expect(ROPE_GRADES).toHaveLength(MAX_GRADE + 1);
    expect(new Set(ROPE_GRADES).size).toBe(MAX_GRADE + 1);
    expect(MAX_BOULDER_GRADE).toBe(17);
  });
});

describe('anchor layout', () => {
  const eight = anchorLayout(1, 8, null)!;
  it('defaults to 1, 2, 1, 2 from the first anchor', () => {
    expect(defaultPlaces(1, 8)).toEqual([1, 2, 1, 2, 1, 2, 1, 2]);
    expect(placeCount(eight)).toBe(12);
    expect(anchorsOfPlaces(eight)).toEqual([1, 2, 2, 3, 4, 4, 5, 6, 6, 7, 8, 8]);
  });
  it('pairs of places sit on one anchor or straddle two neighbours', () => {
    expect([0, 1, 2, 3, 4, 5].map((n) => anchorsOfStretch(eight, n, 2))).toEqual([[1, 2], [2, 3], [4], [5, 6], [6, 7], [8]]);
  });
  it('keeps stored counts only when they match the range', () => {
    expect(anchorLayout(1, 3, [2, 2, 1])!.places).toEqual([2, 2, 1]);
    expect(anchorLayout(1, 3, [2, 2])!.places).toEqual([1, 2, 1]);
    expect(anchorLayout(1, 3, [3, 1, 1])!.places).toEqual([1, 2, 1]);
    expect(anchorLayout(null, 3, null)).toBeNull();
    expect(anchorLayout(4, 3, null)).toBeNull();
  });
  it('a place past the last anchor has none', () => {
    expect(anchorOfPlace(eight, 11)).toBe(8);
    expect(anchorOfPlace(eight, 12)).toBeNull();
    expect(anchorsOfStretch(eight, 6, 2)).toEqual([]);
  });
  it('words anchors plainly', () => {
    expect(anchorsText([4])).toBe('anchor 4');
    expect(anchorsText([2, 3])).toBe('anchors 2 and 3');
  });
  it('spreads anchors evenly along the wall line', () => {
    expect(anchorFraction(anchorLayout(1, 4, null)!, 1)).toBe(0.125);
    expect(anchorFraction(anchorLayout(1, 4, null)!, 4)).toBe(0.875);
    expect(pointAlong([[0, 0], [100, 0], [100, 100]], 0.25)).toEqual([50, 0]);
    expect(pointAlong([[0, 0], [100, 0], [100, 100]], 0.75)).toEqual([100, 50]);
    expect(pointAlong([], 0.5)).toBeNull();
  });
});
