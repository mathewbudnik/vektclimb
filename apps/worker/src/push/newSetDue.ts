// When a published wall's new-set push may go (K15, on Kaya's rule): the next full hour once every climb is up,
// or 18:00 gym time on its publish day as the fallback. Pure: the sweep and the inbox both read it.
import { localMidnight } from '@vekt/engine';

const HOUR = 3_600_000;
export const EVENING_HOUR = 18;
export const PUT_BACK_MAX_DAYS = 7;

const ceilHour = (t: number) => Math.ceil(t / HOUR) * HOUR;

/** 'YYYY-MM-DD' of `t` in `timeZone`. */
export const localDayOf = (t: number, timeZone: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);

const localHour = (t: number, timeZone: string) =>
  Number(new Intl.DateTimeFormat('en-GB', { timeZone, hour: 'numeric', hourCycle: 'h23' }).format(t));

/** 18:00 on gym-local `day`. Of midnight +17/+18/+19 h, the one that reads 18 locally, so a clock-change day stays right. */
const eveningOf = (day: string, timeZone: string): number => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const midnight = localMidnight(y, m, d, timeZone);
  return [17, 18, 19].map((h) => midnight + h * HOUR).find((t) => localHour(t, timeZone) === EVENING_HOUR) ?? midnight + EVENING_HOUR * HOUR;
};

/** A live set may get a ready record: complete (no held-back climb) and dated on its publish day. Plastic sets (setDate null) always are. */
export function canBeReady(f: { startedAt: number; setDate: number | null; pending: number; timeZone: string }): boolean {
  if (f.pending > 0) return false;
  return f.setDate == null || localDayOf(f.setDate, f.timeZone) === localDayOf(f.startedAt, f.timeZone);
}

/** The gym-local publish day and when the push may go; null = never (an old set put back up). */
export function newSetDue(f: { startedAt: number; setDate: number | null; readyAt: number | null; timeZone: string }): { day: string; due: number } | null {
  const day = localDayOf(f.startedAt, f.timeZone);
  if (f.setDate != null && f.setDate < f.startedAt - PUT_BACK_MAX_DAYS * 24 * HOUR) return null;
  const evening = eveningOf(day, f.timeZone);
  const fallback = f.startedAt < evening ? evening : ceilHour(f.startedAt);
  return { day, due: f.readyAt == null ? fallback : Math.min(ceilHour(f.readyAt), fallback) };
}
