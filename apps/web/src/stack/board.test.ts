import { describe, expect, it } from 'vitest';
import { daysLeftStat, endsLine } from './Board';

const H = 3_600_000;
const DAY = 24 * H;

describe('daysLeftStat', () => {
  it('counts days, then hours, then says tonight', () => {
    expect(daysLeftStat(3.2 * DAY)).toEqual({ label: 'Days left', value: '3' });
    expect(daysLeftStat(1 * DAY)).toEqual({ label: 'Days left', value: '1' });
    expect(daysLeftStat(20 * H)).toEqual({ label: 'Hours left', value: '20' });
    expect(daysLeftStat(19.2 * H)).toEqual({ label: 'Hours left', value: '20' });
    expect(daysLeftStat(3 * H)).toEqual({ label: 'Ends', value: 'Tonight' });
  });
});

describe('endsLine', () => {
  it('names the last day of the week, or tonight', () => {
    const friday = new Date(2026, 11, 11, 0, 0, 0).getTime(); // Fri 11 Dec 2026, local midnight
    expect(endsLine(friday, friday - 3 * DAY)).toBe('ends Thursday');
    expect(endsLine(friday, friday - 3 * H)).toBe('ends tonight');
  });
});
