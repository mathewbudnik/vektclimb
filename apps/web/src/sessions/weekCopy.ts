// The weekly module's words: date labels, the hero line, week-on-week deltas, the goal sheet's hint
// and which bars the streak bracket covers. Days are gym-local YYYY-MM-DD, so they're read in UTC.
import type { Week } from '@vekt/shared';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const addDays = (day: string, n: number) => {
  const d = utc(day);
  d.setUTCDate(d.getUTCDate() + n);
  return d;
};

/** The week's seven days, Monday first, as YYYY-MM-DD. */
export const weekDays = (weekStart: string) => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i).toISOString().slice(0, 10));

/** "13 Oct". */
export const dayMonth = (day: string) => {
  const d = utc(day);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};

/** "Wed". */
export const weekdayShort = (day: string) => WEEKDAYS[utc(day).getUTCDay()]!;

/** "Mon 1 – Sun 7 Dec", or "Mon 27 Oct – Sun 2 Nov" across a month end. */
export function rangeLabel(weekStart: string): string {
  const mon = utc(weekStart);
  const sun = addDays(weekStart, 6);
  const sameMonth = mon.getUTCMonth() === sun.getUTCMonth();
  const start = sameMonth ? `${mon.getUTCDate()}` : `${mon.getUTCDate()} ${MONTHS[mon.getUTCMonth()]}`;
  return `Mon ${start} – Sun ${sun.getUTCDate()} ${MONTHS[sun.getUTCMonth()]}`;
}

/** "Monday 8 Dec": the Monday after the week starting `weekStart`. */
export const nextMondayLabel = (weekStart: string) => `Monday ${dayMonth(addDays(weekStart, 7).toISOString().slice(0, 10))}`;

/** "Goal 4 from Mon 7 Dec", or "No goal from Mon 7 Dec" when the waiting change removes the goal. */
export const pendingLabel = (next: { sessions: number | null; from: string }) =>
  `${next.sessions === null ? 'No goal' : `Goal ${next.sessions}`} from Mon ${dayMonth(next.from)}`;

/** `day` held inside the week starting `weekStart`: before Monday gives Monday, after Sunday gives Sunday. */
export function clampToWeek(day: string, weekStart: string): string {
  const days = weekDays(weekStart);
  return day < days[0]! ? days[0]! : day > days[6]! ? days[6]! : day;
}

/** "Week of 13 Oct". */
export const weekOfLabel = (weekStart: string) => `Week of ${dayMonth(weekStart)}`;

const sessionsWord = (n: number) => `${n} ${n === 1 ? 'session' : 'sessions'}`;

/** The hero's two lines. The streak shows only for this week (`picked` false) and only when above 0. */
export function heroLine(w: Week, streak: number, picked: boolean): { title: string; sub: string } {
  const showStreak = !picked && streak > 0;
  if (w.goal === null) {
    const sub = showStreak ? `Climbed ${streak} ${streak === 1 ? 'week' : 'weeks'} in a row` : '';
    return { title: sessionsWord(w.sessions), sub };
  }
  const title = `${w.sessions} of ${w.goal} sessions`;
  const parts = [w.met ? 'Goal met' : '', showStreak ? `${streak}-week streak` : ''].filter(Boolean);
  return { title, sub: parts.join(' · ') };
}

/** "+3 vs last week", "−2 vs last week" (U+2212), "same as last week"; "week before" for a picked past week. */
export function delta(now: number, before: number, picked: boolean): string {
  const than = picked ? 'week before' : 'last week';
  const d = now - before;
  if (d === 0) return `same as ${than}`;
  return `${d > 0 ? '+' : '−'}${Math.abs(d)} vs ${than}`;
}

/** The goal sheet's line for a pick of `n`: how many of the shown weeks reached it. */
export function sheetHint(weeks: Week[], n: number): string {
  const hit = weeks.filter((w) => w.sessions >= n).length;
  const what = n === 1 ? 'at least once' : `${n} or more times`;
  return `You climbed ${what} in ${hit} of the last ${weeks.length} weeks.`;
}

/** The bar indexes the streak bracket covers: ending at this week when it's met, else last week. Null with no streak. */
export function streakRun(weeks: Week[], streak: number): [from: number, to: number] | null {
  if (streak <= 0 || weeks.length === 0) return null;
  const last = weeks.length - 1;
  const to = weeks[last]!.met ? last : last - 1;
  if (to < 0) return null;
  return [Math.max(0, to - streak + 1), to];
}
