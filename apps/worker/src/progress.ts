// Progress on You: the grade pyramid, personal bests and week run, derived from the player's ascents at read time. Nothing stored.
import type { Best, GymSlug, Progress, Pyramid, WeekRun } from '@vekt/shared';

const DAY_MS = 86_400_000;

export type ProgressRow = { id: string; at: number; climbId: string; flash: boolean; repeat: boolean; grade: number | null; slug: GymSlug; tz: string };

const formatters = new Map<string, Intl.DateTimeFormat>();
export const localDay = (tz: string, ms: number) => {
  let fmt = formatters.get(tz);
  if (!fmt) formatters.set(tz, (fmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' })));
  return fmt.format(ms);
};
export const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / DAY_MS;
export const dayString = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);
/** Monday on or before the given local day. */
export const mondayOf = (day: string) => {
  const n = dayNumber(day);
  return dayString(n - ((new Date(n * DAY_MS).getUTCDay() + 6) % 7));
};

type Send = ProgressRow & { grade: number };

type Imported = { at: number; grade: number; flash: boolean };

const pyramidOf = (sends: Imported[], since: number): Pyramid => {
  const inRange = sends.filter((s) => s.at > since);
  if (inRange.length === 0) return { sends: 0, flashes: 0, hardest: null, rows: [] };
  const hardest = Math.max(...inRange.map((s) => s.grade));
  const rows = Array.from({ length: Math.max(hardest, 0) + 1 }, (_, i) => ({ grade: hardest - i, sends: 0, flashes: 0 }));
  for (const s of inRange) {
    const row = rows.find((r) => r.grade === s.grade);
    if (!row) continue;
    row.sends += 1;
    row.flashes += s.flash ? 1 : 0;
  }
  return { sends: inRange.length, flashes: inRange.filter((s) => s.flash).length, hardest, rows };
};

const bestOf = (value: number, previous: number | null, r: ProgressRow): Best => ({
  value, previous, ascentId: r.id, at: r.at, gym: r.slug, day: localDay(r.tz, r.at),
});

/** The first ascent to reach the hardest grade; `previous` is the hardest grade before it. */
const hardestOf = (sends: Send[]): Best | null => {
  let max: number | null = null;
  let holder: Send | null = null;
  let previous: number | null = null;
  for (const s of sends) {
    if (max === null || s.grade > max) {
      previous = max;
      max = s.grade;
      holder = s;
    }
  }
  return holder && max !== null ? bestOf(max, previous, holder) : null;
};

const sessionSendsOf = (rows: ProgressRow[]): Best | null => {
  const sessions = new Map<string, ProgressRow[]>();
  for (const r of rows) {
    const key = `${r.slug}|${localDay(r.tz, r.at)}`;
    const s = sessions.get(key);
    if (s) s.push(r);
    else sessions.set(key, [r]);
  }
  const ordered = [...sessions.values()].sort((a, b) => a[0]!.at - b[0]!.at || (a[0]!.id < b[0]!.id ? -1 : 1));
  let holderIdx = -1;
  ordered.forEach((s, i) => {
    if (holderIdx < 0 || s.length > ordered[holderIdx]!.length) holderIdx = i;
  });
  if (holderIdx < 0) return null;
  const holder = ordered[holderIdx]!;
  const earlier = ordered.slice(0, holderIdx);
  const previous = earlier.length ? Math.max(...earlier.map((s) => s.length)) : null;
  return bestOf(holder.length, previous, holder[previous ?? 0]!);
};

type Run = { weeks: string[] };

const runsOf = (mondays: string[]): Run[] => {
  const runs: Run[] = [];
  for (const m of mondays) {
    const last = runs[runs.length - 1];
    if (last && dayNumber(m) - dayNumber(last.weeks[last.weeks.length - 1]!) === 7) last.weeks.push(m);
    else runs.push({ weeks: [m] });
  }
  return runs;
};

/** `imported` (K24, climbs logged before VEKT) feeds the pyramid only: no best, run or session count reads it. */
export function progressOf(rows: ProgressRow[], now: number, homeTz: string, imported: Imported[] = []): Omit<Progress, 'wallsSent'> {
  const sorted = [...rows].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const seen = new Set<string>();
  const sends: Send[] = [];
  for (const r of sorted) {
    if (r.repeat || r.grade === null || seen.has(r.climbId)) continue;
    seen.add(r.climbId);
    sends.push({ ...r, grade: r.grade });
  }

  const shown: Imported[] = [...sends, ...imported];

  const byWeek = new Map<string, ProgressRow[]>();
  for (const r of sorted) {
    const monday = mondayOf(localDay(homeTz, r.at));
    const w = byWeek.get(monday);
    if (w) w.push(r);
    else byWeek.set(monday, [r]);
  }
  const runs = runsOf([...byWeek.keys()].sort());

  let weekRun: WeekRun | null = null;
  let holderIdx = -1;
  runs.forEach((run, i) => {
    if (holderIdx < 0 || run.weeks.length > runs[holderIdx]!.weeks.length) holderIdx = i;
  });
  if (holderIdx >= 0) {
    const run = runs[holderIdx]!;
    const earlier = runs.slice(0, holderIdx);
    const previous = earlier.length ? Math.max(...earlier.map((x) => x.weeks.length)) : null;
    const week = run.weeks[previous ?? 0]!;
    weekRun = { ...bestOf(run.weeks.length, previous, byWeek.get(week)![0]!), from: run.weeks[0]!, to: run.weeks[run.weeks.length - 1]! };
  }

  const thisMonday = mondayOf(localDay(homeTz, now));
  const lastMonday = dayString(dayNumber(thisMonday) - 7);
  const ending = runs.find((r) => r.weeks[r.weeks.length - 1] === thisMonday) ?? runs.find((r) => r.weeks[r.weeks.length - 1] === lastMonday);

  return {
    pyramid: {
      d30: pyramidOf(shown, now - 30 * DAY_MS),
      d90: pyramidOf(shown, now - 90 * DAY_MS),
      all: pyramidOf(shown, -Infinity),
    },
    bests: {
      hardestSend: hardestOf(sends),
      hardestFlash: hardestOf(sends.filter((s) => s.flash)),
      sessionSends: sessionSendsOf(sorted),
      weekRun,
    },
    currentRun: ending ? ending.weeks.length : 0,
  };
}
