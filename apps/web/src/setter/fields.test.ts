import { afterAll, describe, expect, it } from 'vitest';
import { fromDay, toDay } from './fields';

describe('toDay', () => {
  const tz = process.env.TZ;
  afterAll(() => {
    process.env.TZ = tz;
  });

  it('gives the local calendar day, not the UTC one, for a climb made in the evening', () => {
    process.env.TZ = 'America/Chicago';
    // 8:40 pm Dec 8 in Houston is 02:40 Dec 9 UTC.
    expect(toDay(Date.parse('2026-12-09T02:40:00Z'))).toBe('2026-12-08');
  });

  it('round-trips a picked day', () => {
    process.env.TZ = 'America/Chicago';
    expect(toDay(fromDay('2026-12-08'))).toBe('2026-12-08');
    expect(toDay(null)).toBe('');
  });
});
