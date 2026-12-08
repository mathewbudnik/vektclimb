// Calendar-day arithmetic shared by the setter routes. A day is "YYYY-MM-DD" in the gym's zone; the sums run on its UTC
// midnight, which is exact for whole days.
import { DayStringSchema } from '@vekt/shared';
import { fail, type C } from './access';
import { localDay } from './assignment';

export const DAY_MS = 86_400_000;

/** A day's UTC midnight, ms. */
export const dayMs = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** The day `n` days after `day` (before, for negative n). */
export const shiftDay = (day: string, n: number) => new Date(dayMs(day) + n * DAY_MS).toISOString().slice(0, 10);

/** Whole calendar days from one day to another. */
export const daysBetween = (from: string, to: string) => Math.round((dayMs(to) - dayMs(from)) / DAY_MS);

/**
 * The `from` and `to` query params: two real days, from <= to, at most `maxSpan` days apart; 400 `invalid` otherwise.
 * With `fallback`, a missing `to` is today in its zone and a missing `from` makes the range `days` long; without it both are required.
 */
export function dayRange(c: C, maxSpan: number, fallback?: { days: number; timeZone: string }): { from: string; to: string } {
  const read = (name: 'from' | 'to') => {
    const v = c.req.query(name);
    if (v === undefined) return undefined;
    const parsed = DayStringSchema.safeParse(v);
    return parsed.success ? parsed.data : fail(c, 400, 'invalid');
  };
  let from = read('from');
  let to = read('to');
  if (fallback) {
    to ??= localDay(Date.now(), fallback.timeZone);
    from ??= shiftDay(to, 1 - fallback.days);
  }
  if (from === undefined || to === undefined) return fail(c, 400, 'invalid');
  const span = daysBetween(from, to);
  if (span < 0 || span > maxSpan) return fail(c, 400, 'invalid');
  return { from, to };
}
