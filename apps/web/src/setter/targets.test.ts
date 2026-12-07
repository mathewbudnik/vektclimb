import { describe, expect, it } from 'vitest';
import { expectedOf, targetsFor, targetsOf } from './targets';

describe('targetsOf', () => {
  it('keeps positive weights, clamped to 99', () => {
    expect(targetsOf({ '3': 4, '4': 0, '5': 120, '6': 2.6 })).toEqual({ '3': 4, '5': 99, '6': 3 });
  });
  it('is null when nothing is above zero', () => {
    expect(targetsOf({})).toBeNull();
    expect(targetsOf({ '2': 0 })).toBeNull();
  });
});

describe('targetsFor', () => {
  const gym = { '3': 1 };
  it('uses the wall own spread when it has weight, else the gym', () => {
    expect(targetsFor({ '5': 2 }, gym)).toEqual({ '5': 2 });
    expect(targetsFor(null, gym)).toEqual(gym);
    expect(targetsFor({ '5': 0 }, gym)).toEqual(gym);
    expect(targetsFor(null, null)).toBeNull();
    expect(targetsFor(null, { '1': 0 })).toBeNull();
  });
});

describe('expectedOf', () => {
  it('scales to the graded climbs and ignores no-grade ones', () => {
    expect(expectedOf({ '3': 1, '4': 1 }, { '3': 5, '4': 5, none: 4 })).toEqual({ '3': 5, '4': 5 });
  });
  it('is null with no targets or an empty plan', () => {
    expect(expectedOf(null, { '3': 5 })).toBeNull();
    expect(expectedOf({ '3': 1 }, {})).toBeNull();
    expect(expectedOf({ '3': 1 }, { none: 3 })).toBeNull();
  });
});
