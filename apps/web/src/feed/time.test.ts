import { describe, expect, it } from 'vitest';
import { when } from './time';

const TZ = 'America/Chicago';
// Fri 4 Dec 2026, 15:00 in Houston (CST, UTC-6).
const NOW = Date.UTC(2026, 11, 4, 21, 0);
const H = 3_600_000;

describe('when', () => {
  it('says Just now under a minute', () => {
    expect(when(NOW - 20_000, NOW, TZ)).toBe('Just now');
    expect(when(NOW, NOW, TZ)).toBe('Just now');
    expect(when(NOW - 60_000, NOW, TZ)).toBe('1m ago');
  });
  it('counts minutes under an hour', () => expect(when(NOW - 50 * 60_000, NOW, TZ)).toBe('50m ago'));
  it('counts hours today', () => expect(when(NOW - 3 * H, NOW, TZ)).toBe('3h ago'));
  it('says Yesterday for 22:00 the day before', () => expect(when(NOW - 17 * H, NOW, TZ)).toBe('Yesterday'));
  it('names the weekday within a week', () => expect(when(NOW - 4 * 24 * H, NOW, TZ)).toBe('Monday'));
  it('uses day and short month after that', () => expect(when(NOW - 10 * 24 * H, NOW, TZ)).toBe('24 Nov'));
});
