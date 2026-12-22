// Pure helpers for the Assignment page: which days the date list holds, how a day reads, and which zone tabs a day has.
// Days are YYYY-MM-DD in the gym's zone.
import { gymInfo, isGymSlug, type Assignment } from '@vekt/shared';
import { dayLabel } from './calendar';

/** Plastic's date list shows five days, and five more for each "Load more". */
export const DAYS_PER_PAGE = 5;

/** The date list: days a set went up or was planned, before today, newest first. Today has its own row at the top. */
export const pastSetDays = (dates: string[], today: string): string[] =>
  [...new Set(dates)].filter((d) => d < today).sort().reverse();

/** How a day reads on the page and in the list: "Today", "Thu 3 Dec", or with the year when it isn't this year. */
export const dayTitle = (date: string, today: string): string =>
  date === today ? 'Today' : dayLabel(date, date.slice(0, 4) === today.slice(0, 4) ? 'weekday' : 'long');

export const emptyLine = (date: string, today: string): string => (date === today ? 'No sets today.' : `No sets on ${dayTitle(date, today)}.`);

export type ZoneTab = Assignment['sets'][number];

const RANK = { pending: 0, current: 1, past: 2 } as const;

/** One tab per wall, in the gym's wall order. A wall with two sets on the same day shows the planned one, else the one up now. */
export function zoneTabs(sets: ZoneTab[]): ZoneTab[] {
  const byWall = new Map<string, ZoneTab>();
  for (const row of sets) {
    const had = byWall.get(row.wall.id);
    if (!had || RANK[row.set.status] < RANK[had.set.status]) byWall.set(row.wall.id, row);
  }
  return [...byWall.values()];
}

/** The open tab: the wall in `?zone=`, else the first. */
export const shownTab = (tabs: ZoneTab[], zone: string | undefined): ZoneTab | null => tabs.find((t) => t.wall.id === zone) ?? tabs[0] ?? null;

/** What the zone page takes as its set: nothing for the set up now (any id would make it read as a past set), else the id. */
export const setParam = (set: ZoneTab['set']): string | undefined => (set.status === 'current' ? undefined : set.id);

/** The day the planning board opens on from a shown day: that day when it is still to come, else today. */
export const boardDay = (date: string, today: string): string => (date > today ? date : today);


/**
 * Whether the Assignment tab shows a day on the map board, where all of the day's zones show and are worked together
 * (owner 2026-12-16): today and the days to come, for a gym run by VEKT. A past day stays on the zone page, since the
 * board reads only planned and live sets.
 */
export const opensBoard = (date: string, today: string, runByVekt: boolean): boolean => runByVekt && date >= today;

/**
 * Whether Plan a day is offered for the day shown (2026-12-22). A boulder-only gym (gyms.ts disciplines: Silver Street,
 * Memorial) sets by strip-first jobs on the setting day's map, so there it is offered only for a day that already has a
 * plan (today or later: an earlier day's row would open today's planner), which keeps that plan reachable. A gym with
 * ropes keeps it. The /setter/$gym/plan page itself stays.
 */
export const offersPlanDay = (slug: string, runByVekt: boolean, date: string, today: string, sets: Assignment['sets'] | undefined): boolean =>
  runByVekt && (!isGymSlug(slug) || gymInfo(slug).disciplines.includes('rope') || (date >= today && (sets ?? []).some((s) => s.set.status === 'pending')));

/** "Plan this day" on a day with nothing planned (the calendar, an empty day's board): never at a boulder-only gym. */
export const offersPlanEmptyDay = (slug: string, runByVekt: boolean): boolean => offersPlanDay(slug, runByVekt, '', '', undefined);

/** The date list's days to come that have a plan, soonest first. */
export const upcomingSetDays = (dates: string[], today: string): string[] => [...new Set(dates)].filter((d) => d > today).sort();

/**
 * A plan's name as shown: an automatic name ends in the day the plan was made ("Hummingbird 7 2026-12-15"), and a plan
 * moved to another day kept it, so the date in it is put right. A name a setter typed is left alone.
 */
export const shownSetName = (name: string, setDay: string): string => name.replace(/ \d{4}-\d{2}-\d{2}$/, ` ${setDay}`);
