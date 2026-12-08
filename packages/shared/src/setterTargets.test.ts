import { describe, expect, it } from 'vitest';
import { expected, gaps, GradeTargetsSchema } from './setterTargets';

describe('GradeTargetsSchema', () => {
  it('takes grades 0 to 17 with whole weights 0 to 99', () => {
    expect(GradeTargetsSchema.safeParse({ '0': 0, '17': 99 }).success).toBe(true);
    expect(GradeTargetsSchema.safeParse({ '18': 1 }).success).toBe(false);
    expect(GradeTargetsSchema.safeParse({ none: 1 }).success).toBe(false);
    expect(GradeTargetsSchema.safeParse({ '4': 100 }).success).toBe(false);
    expect(GradeTargetsSchema.safeParse({ '4': 1.5 }).success).toBe(false);
  });
});

describe('expected', () => {
  it('scales the weights to the total so the values add up to it (largest remainder, ties to the lower grade)', () => {
    expect(expected({ '2': 1, '4': 2, '6': 1 }, 8)).toEqual({ '2': 2, '4': 4, '6': 2 });
    expect(expected({ '1': 1, '2': 1, '3': 1 }, 10)).toEqual({ '1': 4, '2': 3, '3': 3 });
    const eight = Object.fromEntries(Array.from({ length: 8 }, (_, g) => [String(g), 1]));
    const twelve = expected(eight, 12)!;
    expect(Object.values(twelve).reduce((a, n) => a + n, 0)).toBe(12);
    expect(twelve).toEqual({ '0': 2, '1': 2, '2': 2, '3': 2, '4': 1, '5': 1, '6': 1, '7': 1 });
    expect(expected({ '3': 1, '9': 2 }, 4)).toEqual({ '3': 1, '9': 3 }); // 1.33 and 2.67: the bigger remainder takes the spare one
  });
  it('is null with no targets or all-zero weights', () => {
    expect(expected(null, 8)).toBeNull();
    expect(expected({}, 8)).toBeNull();
    expect(expected({ '2': 0, '4': 0 }, 8)).toBeNull();
  });
});

describe('gaps', () => {
  it('names grades two or more climbs off, sorted by grade', () => {
    const out = gaps({ '2': 1, '4': 2, '6': 1 }, { '2': 2, '4': 1, '6': 5 });
    expect(out).toEqual([
      { grade: 4, diff: -3, text: '3 short at V4' },
      { grade: 6, diff: 3, text: '3 over at V6' },
    ]);
  });
  it('stays quiet for a miss of one', () => {
    expect(gaps({ '2': 1, '4': 1 }, { '2': 3, '4': 5 })).toEqual([]);
  });
  it('reports grades with no weight as over, up to V17', () => {
    expect(gaps({ '4': 1 }, { '4': 2, '17': 3 })).toEqual([
      { grade: 4, diff: -3, text: '3 short at V4' },
      { grade: 17, diff: 3, text: '3 over at V17' },
    ]);
  });
  it('is empty with no targets, all-zero targets or an empty plan', () => {
    expect(gaps(null, { '4': 5 })).toEqual([]);
    expect(gaps({ '4': 0 }, { '4': 5 })).toEqual([]);
    expect(gaps({ '4': 1 }, {})).toEqual([]);
    expect(gaps({ '4': 1 }, { '4': 0 })).toEqual([]);
  });
  it('ignores climbs with no grade, in the comparison and the total', () => {
    expect(gaps({ '2': 1, '4': 1 }, { '2': 4, '4': 4, none: 50 })).toEqual([]);
    expect(gaps({ '2': 1 }, { none: 9 })).toEqual([]);
  });
});
