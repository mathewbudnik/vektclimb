// The weekly streak of the territory game (owner's yes 2026-12-30). One climbing day between Monday and Sunday counts the week, as on
// Strava. A pause holds the streak for one to four weeks (Apple's paused rings, Ergatta's paused goal). A missed week is saved by
// climbing the week after, once every four weeks. Pure, used by the server and the app. Days are YYYY-MM-DD; a week is named by its Monday.
// It leaves the older weekly goal (weeks.ts, GET /api/me/weeks) as it is.
const DAY = 864e5;
const num = (d: string) => Date.parse(`${d}T12:00:00Z`) / DAY;
const str = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
export const plusDays = (d: string, days: number) => str(num(d) + days);
export const mondayOfDay = (d: string) => plusDays(d, -((new Date(`${d}T12:00:00Z`).getUTCDay() + 6) % 7));
const fmt = (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat('en-US', { ...o, timeZone: 'UTC' }); return (d: string) => f.format(Date.parse(`${d}T12:00:00Z`)); };
export const weekdayDate = fmt({ weekday: 'short', month: 'short', day: 'numeric' }); // "Sun, Dec 27"
export const monthName = fmt({ month: 'long', year: 'numeric' });
export const weeksText = (n: number) => `${n} ${n === 1 ? 'week' : 'weeks'}`;

/** Both Mondays; `back` is the first week that counts again. */
export type StreakPause = { from: string; back: string };
export type WeekMark = 'counted' | 'paused' | 'saved' | 'empty' | 'before';
/** `paused` is every paused week by its Monday, past ones too: what the table keeps. */
export type StreakDays = { today: string; days: readonly string[]; paused: readonly string[] };

/** Every week from the first session on: its mark, and the runs. A paused or saved week holds the run and adds nothing to it. */
export function readStreak({ today, days, paused }: StreakDays) {
  const now = mondayOfDay(today), climbed = new Set(days.map(mondayOfDay)), off = new Set(paused), first = [...climbed].sort()[0] ?? now;
  const ahead = paused.filter((w) => w >= now).sort(), last = ahead.at(-1) ?? now;
  /** The pause that is on now, or the one that starts next week. */
  const pause: StreakPause | null = ahead.length ? { from: ahead[0]!, back: plusDays(last, 7) } : null;
  const firstFrom = (w: string) => [...days].sort().find((d) => d >= w)!;
  const marks = new Map<string, WeekMark>(), saves: { week: string; by: string }[] = [];
  let count = 0, best = 0, since: string | null = null, open: { week: string; until: string } | null = null;
  for (let w = first; w <= last; w = plusDays(w, 7)) {
    if (climbed.has(w)) { marks.set(w, 'counted'); if (count++ === 0) since = firstFrom(w); best = Math.max(best, count); continue; }
    if (off.has(w)) { marks.set(w, 'paused'); continue; }
    marks.set(w, 'empty');
    if (w >= now || count === 0) continue;
    // Missed. The week after saves the run (a pause in between puts it off), at most once every four weeks. Until that week is over, the run stands.
    let next = plusDays(w, 7);
    while (off.has(next) && !climbed.has(next)) next = plusDays(next, 7);
    const free = !saves.length || num(w) - num(saves.at(-1)!.week) >= 28;
    if (free && climbed.has(next)) { marks.set(w, 'saved'); saves.push({ week: w, by: firstFrom(next) }); }
    else if (free && next >= now) open = { week: w, until: plusDays(next, 6) };
    else { count = 0; since = null; }
  }
  return { count, best, since, saves, open, pause, last, markOf: (w: string): WeekMark => marks.get(w) ?? (w < first ? 'before' : 'empty') };
}
export type Streak = ReturnType<typeof readStreak>;

/** The Mondays of the rows of a month's grid; `month` is any day in it. */
export function monthRows(month: string): string[] {
  const m = month.slice(0, 7), rows: string[] = [];
  for (let w = mondayOfDay(`${m}-01`); w.slice(0, 7) <= m; w = plusDays(w, 7)) rows.push(w);
  return rows;
}
export const nextMonth = (month: string, by: 1 | -1) => { const d = new Date(`${month.slice(0, 7)}-01T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + by); return d.toISOString().slice(0, 10); };

/** Resume: this week and later ones are paused no more. The paused weeks behind stay, or the run would break on them. */
export const resumed = (s: StreakDays): StreakDays => ({ ...s, paused: s.paused.filter((w) => w < mondayOfDay(s.today)) });

/** Four choices. This week can still be paused only while nothing is logged in it. */
export function pauseChoices(today: string, streak: Streak) {
  const from = streak.markOf(mondayOfDay(today)) === 'counted' ? plusDays(mondayOfDay(today), 7) : mondayOfDay(today);
  return [1, 2, 3, 4].map((n) => ({ n, title: n > 1 ? `${n} weeks` : from > today ? 'Next week' : 'This week', weeks: Array.from({ length: n }, (_, i) => plusDays(from, 7 * i)), back: plusDays(from, 7 * n) }));
}
