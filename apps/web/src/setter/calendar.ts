// Pure helpers for the Tasks and Calendar screens: the month grid, task order and lateness. Days are YYYY-MM-DD in the gym's zone.
import type { SetterTask } from '@vekt/shared';

const DAY_MS = 86_400_000;
const ms = (d: string) => Date.parse(`${d}T00:00:00Z`);
const ym = (month: string): [number, number] => [Number(month.slice(0, 4)), Number(month.slice(5, 7))];
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** The weeks of a month (`YYYY-MM`), Monday first, each seven `YYYY-MM-DD` days, padded with the neighbouring months' days. */
export function monthGrid(month: string): string[][] {
  const first = ms(`${month}-01`);
  const lead = (new Date(first).getUTCDay() + 6) % 7;
  const [y, m] = ym(month);
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const weeks = Math.ceil((lead + length) / 7);
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => iso(first + (w * 7 + d - lead) * DAY_MS)));
}

export const monthOf = (day: string): string => day.slice(0, 7);

/** The `YYYY-MM-DD` a set date (ms) falls on. VEKT stamps set dates at noon UTC, so the UTC day is the gym's day in any zone within 11 hours of UTC. */
export const dayOfMs = (ms: number): string => iso(ms);

export function shiftMonth(month: string, by: number): string {
  const [y, m] = ym(month);
  return iso(Date.UTC(y, m - 1 + by, 1)).slice(0, 7);
}

/** Whole days a due day is before today; 0 when it's today, later or empty. */
export const daysLate = (dueDay: string | null, today: string): number => (dueDay && dueDay < today ? Math.round((ms(today) - ms(dueDay)) / DAY_MS) : 0);

/** Open tasks first: overdue (most late first), then by due day, then no date; done ones last, latest tick first. */
export function taskOrder(tasks: SetterTask[], today: string): SetterTask[] {
  const rank = (t: SetterTask) => (t.doneAt != null ? 3 : t.dueDay == null ? 2 : t.dueDay < today ? 0 : 1);
  return [...tasks].sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (a.doneAt != null && b.doneAt != null) return b.doneAt - a.doneAt;
    return (a.dueDay ?? '').localeCompare(b.dueDay ?? '');
  });
}

/** How every setter screen writes a `YYYY-MM-DD` day: "7 Dec"; `weekday` "Mon 7 Dec"; `long` "Mon 7 Dec 2026". */
export const dayLabel = (d: string, form: 'short' | 'weekday' | 'long' = 'short'): string =>
  new Date(`${d}T12:00:00Z`)
    .toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', ...(form !== 'short' ? { weekday: 'short' } : {}), ...(form === 'long' ? { year: 'numeric' } : {}) })
    .replace(',', '');

/** How a task's due day reads on its row. */
export function dueText(dueDay: string | null, today: string): { text: string; over: boolean } {
  if (dueDay == null) return { text: 'No date', over: false };
  const late = daysLate(dueDay, today);
  if (late > 0) return { text: `${late} ${late === 1 ? 'day' : 'days'} late`, over: true };
  return { text: dueDay === today ? 'Today' : `Due ${dayLabel(dueDay)}`, over: false };
}
