import { describe, expect, it } from 'vitest';
import { gradePath } from './gradePath';

const pyr = (rows: [number, number, number][]) => {
  const sorted = rows.sort((a, b) => b[0] - a[0]);
  const hardest = sorted.find((r) => r[1] > 0)?.[0] ?? null;
  return { sends: 0, flashes: 0, hardest, rows: sorted.map(([grade, sends, flashes]) => ({ grade, sends, flashes })) };
};

describe('the grade path', () => {
  it('runs from one above your hardest down to your easiest send', () => {
    const p = gradePath(pyr([[5, 2, 0], [4, 6, 1], [3, 1, 0], [2, 0, 0], [1, 0, 0], [0, 0, 0]]));
    expect(p.map((r) => r.grade)).toEqual([6, 5, 4, 3]);
    expect(p.find((r) => r.grade === 4)?.marks).toEqual({ sent: true, five: true, flash: true });
    expect(p.find((r) => r.grade === 6)?.marks).toEqual({ sent: false, five: false, flash: false });
  });
  it('lights the grade below your hardest first, then your hardest, then a first send above', () => {
    expect(gradePath(pyr([[5, 2, 0], [4, 3, 0]])).filter((r) => r.next).map((r) => [r.grade, r.next])).toEqual([[4, '3 of 5 sends']]);
    expect(gradePath(pyr([[5, 2, 0], [4, 5, 0]])).filter((r) => r.next).map((r) => [r.grade, r.next])).toEqual([[5, '2 of 5 sends']]);
    expect(gradePath(pyr([[5, 7, 0], [4, 5, 0]])).filter((r) => r.next).map((r) => [r.grade, r.next])).toEqual([[6, 'First send']]);
  });
  it('one grade sent: that grade, then one above', () => {
    expect(gradePath(pyr([[3, 1, 1], [2, 0, 0]])).map((r) => [r.grade, r.next])).toEqual([[4, null], [3, '1 of 5 sends']]);
  });
  it('nothing with no sends', () => {
    expect(gradePath(pyr([[0, 0, 0]]))).toEqual([]);
  });
});
