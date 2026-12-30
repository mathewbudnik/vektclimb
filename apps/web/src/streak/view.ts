// What the streak page shows, worked out from the streak and the calendar's answer. Pure.
import { mondayOfDay, monthRows, plusDays, weekdayDate, weeksText, type CalendarSend, type Streak, type WeekMark } from '@vekt/shared';
import { holdLook } from '../map/holdLook';
import { ApiError } from '../session';

/** `open`: this week with no climbing yet. `none`: before the first climb, or a week ahead. */
export type WeekLook = 'counted' | 'saved' | 'paused' | 'missed' | 'open' | 'none';
export function weekLook(mark: WeekMark, week: string, today: string): WeekLook {
  if (mark === 'before') return 'none';
  if (mark !== 'empty') return mark;
  const now = mondayOfDay(today);
  return week < now ? 'missed' : week === now ? 'open' : 'none';
}
const holds = (l: WeekLook | undefined) => l === 'counted' || l === 'saved' || l === 'paused';
/** The band runs between two weeks that hold the run. */
export const joined = (a: WeekLook | undefined, b: WeekLook | undefined): boolean => holds(a) && holds(b);

/** No hold color, tries only, or the day's sends are still loading. */
export const PLAIN = '#66656E';
const BLACK = '#7D7B85'; // a black hold's own color can't be seen on the sheet
const MOST_PARTS = 8;
export type Part = { color: string; n: number };
/** One part per send in its hold color; past eight sends, one per color, sized by its sends. */
export function ringParts(sends: readonly Pick<CalendarSend, 'hold'>[]): Part[] {
  const colors = sends.map(({ hold }) => {
    if (!hold) return PLAIN;
    const look = holdLook(hold);
    return look.family === 'black' ? BLACK : look.background;
  });
  if (colors.length <= MOST_PARTS) return colors.map((color) => ({ color, n: 1 }));
  return [...new Set(colors)].map((color) => ({ color, n: colors.filter((c) => c === color).length }));
}

/** A climb the server has no grade for. */
export const gradeText = (s: CalendarSend) => s.grade || 'V?';
export const sendsText = (n: number) => `${n} ${n === 1 ? 'send' : 'sends'}`;
/** `sends`: undefined while they load. */
export function dayLabel(day: string, sends: readonly CalendarSend[] | undefined): string {
  const what = !sends ? 'climbed' : sends.length ? `${sendsText(sends.length)}${sends[0]!.grade && `, hardest ${sends[0]!.grade}`}` : 'tries only';
  return `${weekdayDate(day)}, ${what}`;
}

/** The server's refusals (routes/streak.ts) in plain words; anything else is a lost connection. */
export function pauseFailed(e: unknown): string {
  if (e instanceof ApiError && e.code === 'already_paused') return 'Your streak is already paused.';
  if (e instanceof ApiError && e.code === 'no_streak') return 'There is no streak to pause.';
  return "Couldn't pause your streak. Check your connection and try again.";
}

/** The day's walls, the one with the hardest send first. */
export function byWall(sends: readonly CalendarSend[]): { wall: string; sends: CalendarSend[] }[] {
  return [...new Set(sends.map((s) => s.wall))].map((wall) => ({ wall, sends: sends.filter((s) => s.wall === wall) }));
}

/** The one line under the grid. It explains the month on screen: a week that can still be saved, a saved one, a paused one, else where this week stands and the rule. With no streak: only the best one there was. */
export function sayMonth(month: string, today: string, { open, saves, count, best, pause, markOf }: Streak): string {
  const rows = monthRows(month), save = saves.filter((s) => rows.includes(s.week)).at(-1), now = mondayOfDay(today);
  const say = () => {
    if (open && (month === today.slice(0, 7) || rows.includes(open.week))) return `No climbing in the week of ${weekdayDate(open.week)}. Climb by ${weekdayDate(open.until)} and the streak stays.`;
    if (save) return `No climbing in the week of ${weekdayDate(save.week)}. Climbing on ${weekdayDate(save.by)} saved the streak.`;
    if (rows.some((w) => markOf(w) === 'paused')) return 'Paused weeks neither add to the streak nor break it. A paused week you climb in still counts.';
    if (!count) return best ? `Your best is ${weeksText(best)}.` : '';
    const last = saves.at(-1);
    const used = last && now < plusDays(last.week, 28); // this week, missed, could not be saved
    const rule = used ? `A missed week was saved on ${weekdayDate(last.by)}, so a miss before ${weekdayDate(plusDays(last.week, 28))} ends the streak.` : 'Miss a week and the next one can save it, once every four weeks.';
    if (!rows.includes(now)) return rule;
    return `${markOf(now) === 'counted' ? 'This week counts.' : `Climb by ${weekdayDate(plusDays(now, 6))} to make it ${weeksText(count + 1)}.`} ${rule}`;
  };
  return say() + (count > 0 && best > count && !pause ? ` Your best is ${weeksText(best).replace(' ', '\u00a0')}.` : '');
}
