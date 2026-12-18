import { describe, expect, it } from 'vitest';
import { magTransform, nearestItem } from './lens';

const row = [0, 1, 2, 3].map((i) => ({ x: i * 70, y: 6, w: 70, h: 50 }));

describe('nearestItem', () => {
  it('picks the item under the point, and the nearest one past either end', () => {
    expect(nearestItem(row, 10, 30)).toBe(0);
    expect(nearestItem(row, 150, 30)).toBe(2);
    expect(nearestItem(row, -40, 30)).toBe(0);
    expect(nearestItem(row, 900, 0)).toBe(3);
  });
  it('works down a column too (a menu)', () => {
    const col = [0, 1, 2].map((i) => ({ x: 0, y: i * 44, w: 200, h: 44 }));
    expect(nearestItem(col, 100, 100)).toBe(2);
    expect(nearestItem(col, 100, 50)).toBe(1);
  });
  it('is -1 for no items', () => expect(nearestItem([], 0, 0)).toBe(-1));
});

describe('magTransform', () => {
  it('at 1x the copy sits exactly over the row', () => {
    expect(magTransform(1, 100, 30, 60, 5, { x: 0, y: 0 })).toBe('translate(-60.00px, -5.00px) scale(1.0000)');
  });
  it('keeps the point under the lens centre in place as it magnifies', () => {
    const m = 1.3;
    const [tx, ty] = /translate\(([-\d.]+)px, ([-\d.]+)px\)/.exec(magTransform(m, 100, 30, 60, 5, { x: 0, y: 0 }))!.slice(1).map(Number);
    // The row's point (100, 30) lands at the lens centre: 100 - 60 = 40 across, 30 - 5 = 25 down.
    expect(100 * m + tx!).toBeCloseTo(40, 1);
    expect(30 * m + ty!).toBeCloseTo(25, 1);
  });
});
