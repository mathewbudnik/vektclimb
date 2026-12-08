// Weekly goal and streak: the weeks behind GET /api/me/weeks, derived from the player's ascents and goal rows. Pure; no database.
import type { GymSlug, Week, Weeks } from '@vekt/shared';
import { dayNumber, dayString, localDay, mondayOf } from './progress';

const WEEKS = 12;

export type WeekRow = { id: string; at: number; flash: boolean; grade: number | null; wall: string; slug: GymSlug; tz: string };
export type GoalRow = { weekStart: string; sessions: number | null };

const thisMondayOf = (now: number, homeTz: string) => mondayOf(localDay(homeTz, now));

/**
 * The Monday a goal change is written for: this Monday when no goal is in force and no change is pending
 * (a week with no goal is already met at 1 session, so a new goal can only raise the bar), else next Monday.
 */
export function goalRowWeek(goalInForce: number | null, changePending: boolean, now: number, homeTz: string): string {
  const monday = thisMondayOf(now, homeTz);
  return goalInForce === null && !changePending ? monday : dayString(dayNumber(monday) + 7);
}

type Day = { day: string; gym: GymSlug; rows: WeekRow[] };

export function weeksOf(rows: WeekRow[], goals: GoalRow[], now: number, homeTz: string): Weeks {
  const sorted = [...rows].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const goalRows = [...goals].sort((a, b) => (a.weekStart < b.weekStart ? -1 : a.weekStart > b.weekStart ? 1 : 0));
  const thisMonday = thisMondayOf(now, homeTz);

  const sessionsByWeek = new Map<string, Map<string, Day>>();
  for (const r of sorted) {
    const day = localDay(r.tz, r.at);
    const week = mondayOf(day);
    const days = sessionsByWeek.get(week) ?? new Map<string, Day>();
    sessionsByWeek.set(week, days);
    const key = `${r.slug}|${day}`;
    const s = days.get(key);
    if (s) s.rows.push(r);
    else days.set(key, { day, gym: r.slug, rows: [r] });
  }

  const goalFor = (week: string): number | null => {
    let goal: number | null = null;
    for (const g of goalRows) {
      if (g.weekStart > week) break;
      goal = g.sessions;
    }
    return goal;
  };

  const weekOf = (weekStart: string): Week => {
    const sessionDays = [...(sessionsByWeek.get(weekStart)?.values() ?? [])]
      .sort((a, b) => a.rows[0]!.at - b.rows[0]!.at || (a.rows[0]!.id < b.rows[0]!.id ? -1 : 1))
      .map((s) => ({ day: s.day, gym: s.gym, ascentIds: s.rows.map((r) => r.id) }));
    const all = [...(sessionsByWeek.get(weekStart)?.values() ?? [])].flatMap((s) => s.rows).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
    let hardest: Week['hardest'] = null;
    for (const r of all) {
      if (r.grade !== null && (hardest === null || r.grade > hardest.grade)) hardest = { grade: r.grade, wall: r.wall, day: localDay(r.tz, r.at) };
    }
    const goal = goalFor(weekStart);
    return {
      weekStart,
      goal,
      sessions: sessionDays.length,
      met: sessionDays.length > 0 && sessionDays.length >= (goal ?? 1),
      sessionDays,
      sends: all.length,
      flashes: all.filter((r) => r.flash).length,
      hardest,
    };
  };

  const earliest = dayString(dayNumber(thisMonday) - 7 * (WEEKS - 1));
  const firstWeek = [earliest, ...sessionsByWeek.keys(), ...goalRows.map((g) => g.weekStart)].sort()[0]!;
  const walked: Week[] = [];
  for (let n = dayNumber(firstWeek); n <= dayNumber(thisMonday); n += 7) walked.push(weekOf(dayString(n)));

  let best = 0;
  let run = 0;
  let beforeLast = 0;
  for (const w of walked) {
    beforeLast = run;
    run = w.met ? run + 1 : 0;
    best = Math.max(best, run);
  }
  const streak = run > 0 ? run : beforeLast;

  const next = goalRows.find((g) => g.weekStart > thisMonday);
  return {
    goal: goalFor(thisMonday),
    nextGoal: next ? { sessions: next.sessions, from: next.weekStart } : null,
    streak,
    bestStreak: best,
    weeks: walked.slice(-WEEKS),
  };
}
