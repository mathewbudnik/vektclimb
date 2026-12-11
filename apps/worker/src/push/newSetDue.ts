// When a published wall's new-set push may go (K15, on Kaya's rule): the next full hour once every climb is up,
// or 18:00 gym time on its publish day as the fallback. Pure: the sweep and the inbox both read it.
import { localMidnight } from '@vekt/engine';

const HOUR = 3_600_000;
export const EVENING_HOUR = 18;
export const PUT_BACK_MAX_DAYS = 7;
/**
 * SQL for "this live set was put back up": a setter climb of its setter set already has a live row in an older game set
 * (publishSet's wasLive reuses the setter set). Needs the aliases `s` (sets) and `ss` (setter_sets).
 */
export const PUT_BACK_SQL = `EXISTS (SELECT 1 FROM setter_climbs sc2 JOIN climbs c2 ON c2.source_id = sc2.id JOIN sets s2 ON s2.id = c2.set_id
    WHERE sc2.set_id = ss.id AND s2.id != s.id AND s2.started_at < s.started_at)`;
export const FALLBACK_TIME_ZONE = 'America/Chicago';

/** `timeZone` if Intl knows it, else Chicago: a bad gyms.timezone must not stop a sweep (as monthOf and weekOf fall back). */
export const safeZone = (timeZone: string): string => {
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone });
    return timeZone;
  } catch {
    return FALLBACK_TIME_ZONE;
  }
};

const ceilHour = (t: number) => Math.ceil(t / HOUR) * HOUR;

/** 'YYYY-MM-DD' of `t` in `timeZone`. */
export const localDayOf = (t: number, timeZone: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: safeZone(timeZone), year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);

const localHour = (t: number, timeZone: string) =>
  Number(new Intl.DateTimeFormat('en-GB', { timeZone: safeZone(timeZone), hour: 'numeric', hourCycle: 'h23' }).format(t));

/** 18:00 on gym-local `day`. Of midnight +17/+18/+19 h, the one that reads 18 locally, so a clock-change day stays right. */
const eveningOf = (day: string, timeZone: string): number => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const midnight = localMidnight(y, m, d, safeZone(timeZone));
  return [17, 18, 19].map((h) => midnight + h * HOUR).find((t) => localHour(t, timeZone) === EVENING_HOUR) ?? midnight + EVENING_HOUR * HOUR;
};

/** A live set may get a ready record: complete (no held-back climb) and dated on its publish day. Plastic sets (setDate null) always are. */
export function canBeReady(f: { startedAt: number; setDate: number | null; pending: number; timeZone: string; putBack?: boolean }): boolean {
  if (f.pending > 0 || f.putBack) return false;
  return f.setDate == null || localDayOf(f.setDate, f.timeZone) === localDayOf(f.startedAt, f.timeZone);
}

/**
 * The gym-local publish day and when the push may go; null = never: a set put back up (`putBack`, or dated over 7 days
 * earlier) and a set dated after its publish day are not new today.
 */
export function newSetDue(f: { startedAt: number; setDate: number | null; readyAt: number | null; timeZone: string; putBack?: boolean }): { day: string; due: number } | null {
  const day = localDayOf(f.startedAt, f.timeZone);
  if (f.putBack) return null;
  if (f.setDate != null && f.setDate < f.startedAt - PUT_BACK_MAX_DAYS * 24 * HOUR) return null;
  if (f.setDate != null && localDayOf(f.setDate, f.timeZone) > day) return null;
  const evening = eveningOf(day, f.timeZone);
  const fallback = f.startedAt < evening ? evening : ceilHour(f.startedAt);
  return { day, due: f.readyAt == null ? fallback : Math.min(ceilHour(f.readyAt), fallback) };
}
