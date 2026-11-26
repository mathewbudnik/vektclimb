import { describe, expect, it } from 'vitest';
import { podiumLines } from './model';
import { zoneOf } from './model';

describe('zoneOf', () => {
  it('places a rank in the up, safe or down zone of its group', () => {
    expect(zoneOf(3, 30, 10, 7)).toBe('up');
    expect(zoneOf(10, 30, 10, 7)).toBe('up');
    expect(zoneOf(11, 30, 10, 7)).toBe('safe');
    expect(zoneOf(23, 30, 10, 7)).toBe('safe');
    expect(zoneOf(24, 30, 10, 7)).toBe('down');
    expect(zoneOf(1, 1, 0, 0)).toBe('safe');
  });
});

describe('podiumLines', () => {
  const p = (place: 1 | 2 | 3, area: string, xp: number) => ({ place, area, xp });
  it('says place, area and xp, with ordinals', () => {
    expect(podiumLines([p(1, 'Arch', 30), p(2, 'Portside', 20), p(3, 'Cave', 10)])).toEqual(['1st at Arch +30', '2nd at Portside +20', '3rd at Cave +10']);
  });
  it('keeps three lines and counts the rest', () => {
    expect(podiumLines([p(1, 'A', 30), p(1, 'B', 30), p(2, 'C', 20), p(3, 'D', 10)])).toEqual(['1st at A +30', '1st at B +30', '2nd at C +20', '+1 more']);
  });
  it('keeps two identical podiums as two lines', () => {
    expect(podiumLines([p(1, 'Arch', 30), p(1, 'Arch', 30)])).toEqual(['1st at Arch +30', '1st at Arch +30']);
  });
  it('is empty with none', () => expect(podiumLines([])).toEqual([]));
});
