// Pure helpers for the glass profile and session sheets (mapfirst/sheets/ProfileSheet.tsx and SessionSheet.tsx).
import { gymInfo, levelBounds, sessionId, type Best, type ClimberSession, type GymSlug, type PlayerSession, type Progress, type Pyramid } from '@vekt/shared';
import { holdLook } from '../map/holdLook';
import { gradePath } from '../profile/progress/gradePath';
import { triesText } from '../projects/copy';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const count = (n: number) => n.toLocaleString('en-US');

/**
 * How far through the current level, 0 to 1, from the profile's own level and the XP still missing for the next one
 * (GET /api/me/profile). Read from these two rather than from the XP total, so the bar always agrees with its label.
 */
export function levelShare(level: number, xpToNext: number): number {
  const { start, end } = levelBounds(level);
  const span = end - start;
  if (span <= 0) return 0;
  return Math.min(1, Math.max(0, (span - xpToNext) / span));
}

/** "480 XP to level 8"; null at a level with nothing left to earn. */
export const xpToNextLabel = (level: number, xpToNext: number): string | null => (xpToNext > 0 ? `${count(xpToNext)} XP to level ${level + 1}` : null);

/** Sends in the calendar month `today` (YYYY-MM-DD, gym-local) falls in, from the sessions list. */
export const sendsThisMonth = (sessions: readonly { day: string; sends: number }[], today: string): number => {
  const month = today.slice(0, 7);
  return sessions.reduce((n, s) => (s.day.startsWith(month) ? n + s.sends : n), 0);
};

/** "V7", or a dash with no sends. */
export const gradeLabel = (n: number | null): string => (n === null ? '–' : `V${n}`);

/** One session row on a profile: mine come from GET /api/me/sessions, another climber's from GET /api/climbers/:id. */
export type SessionRowData = { id: string; day: string; gym: GymSlug; sends: number; flashes: number; tries: number; hardest: string | null };

/** The hardest V grade among labels such as "V5" and "V10"; null with none. */
export function hardestGrade(grades: readonly string[]): string | null {
  let best = -1;
  for (const g of grades) {
    const m = /^V(\d+)/.exec(g);
    if (m) best = Math.max(best, Number(m[1]));
  }
  return best < 0 ? null : `V${best}`;
}

export const mySessionRow = (userId: string, s: PlayerSession): SessionRowData => ({
  id: sessionId(userId, s.gym, s.day),
  day: s.day,
  gym: s.gym,
  sends: s.sends,
  flashes: s.flashes,
  tries: s.tries ?? 0,
  hardest: hardestGrade(s.climbs.map((c) => c.grade)),
});

export const climberSessionRow = (s: ClimberSession): SessionRowData => ({ id: s.id, day: s.day, gym: s.gym, sends: s.sends, flashes: s.flashes, tries: 0, hardest: s.hardest });

const dayFormat = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { ...opts, timeZone: 'UTC' });
const SHORT = dayFormat({ weekday: 'short', month: 'short', day: 'numeric' });
const LONG = dayFormat({ weekday: 'long', month: 'short', day: 'numeric' });
const MONTH_DAY = dayFormat({ month: 'short', day: 'numeric' });
/** A YYYY-MM-DD gym day is a calendar day: read it at noon UTC so it stays that day. */
const noon = (day: string) => Date.parse(`${day}T12:00:00Z`);
/** "Thu, Dec 10". */
export const shortDay = (day: string): string => SHORT.format(noon(day));
/** "Thursday, Dec 10". */
export const longDay = (day: string): string => LONG.format(noon(day));
/** "Dec 10". */
export const monthDay = (day: string): string => MONTH_DAY.format(noon(day));

/** "Silver Street · 4 sends, 1 flash"; a day of tries only reads "Silver Street · 6 tries". */
export function sessionSub(r: SessionRowData): string {
  const what = [r.sends > 0 ? plural(r.sends, 'send') : null, r.flashes > 0 ? plural(r.flashes, 'flash', 'flashes') : null].filter((p) => p !== null);
  const line = what.length > 0 ? what.join(', ') : r.tries > 0 ? triesText(r.tries) : plural(0, 'send');
  return `${gymInfo(r.gym).name} · ${line}`;
}

/** "1 fist bump", "12 fist bumps". */
export const fistBumps = (n: number): string => plural(n, 'fist bump');

/** "6:12 PM" in the gym's timezone. */
export const timeOfDay = (at: number, tz: string): string =>
  new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(at).replace(/\s/g, ' ');

/**
 * A grade squircle's fill and text: the hold colour's family on the map's palette, or a quiet glass grey with no colour
 * to read. A black hold gets the map mark's light edge, or it would sink into the dark sheet.
 */
export function squircleLook(hex: string | null | undefined): { background: string; color: string; boxShadow?: string } {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return { background: 'rgb(255 255 255 / 0.14)', color: '#F2F2F3' };
  const look = holdLook(hex);
  return look.family === 'black' ? { background: look.background, color: look.color, boxShadow: `inset 0 0 0 1px ${look.edge}` } : { background: look.background, color: look.color };
}

/** One plain stat row: a title, the value at the end, and where a best was set under the title. */
export type StatRow = { key: string; title: string; value: string; sub?: string };

/** The stats as rows (Strava's statistics): all-time sends and flashes, then each personal best with its day and gym. */
export function statRows(p: Progress): StatRow[] {
  const where = (b: Best) => `${monthDay(b.day)} · ${gymInfo(b.gym).name}`;
  const weeks = (n: number) => plural(n, 'week');
  const rows: StatRow[] = [
    { key: 'sends', title: 'Sends', value: count(p.pyramid.all.sends) },
    { key: 'flashes', title: 'Flashes', value: count(p.pyramid.all.flashes) },
  ];
  const { hardestSend, hardestFlash, sessionSends, weekRun } = p.bests;
  if (hardestSend) rows.push({ key: 'hardestSend', title: 'Hardest send', value: `V${hardestSend.value}`, sub: `First sent ${where(hardestSend)}` });
  if (hardestFlash) rows.push({ key: 'hardestFlash', title: 'Hardest flash', value: `V${hardestFlash.value}`, sub: `First flashed ${where(hardestFlash)}` });
  if (sessionSends) rows.push({ key: 'sessionSends', title: 'Most sends in a session', value: String(sessionSends.value), sub: where(sessionSends) });
  if (weekRun) {
    // As Progress says it: the current run only while it is still short of the longest.
    const now = p.currentRun > 0 && p.currentRun < weekRun.value ? ` · this run: ${weeks(p.currentRun)}` : '';
    rows.push({ key: 'weekRun', title: 'Longest run of weeks climbing', value: weeks(weekRun.value), sub: `${monthDay(weekRun.from)} to ${monthDay(weekRun.to)}${now}` });
  }
  return rows;
}

/** The grade path's one lit step ("V6", "3 of 5 sends"); null with no sends. */
export function nextStep(p: Pyramid): { grade: string; what: string } | null {
  const row = gradePath(p).find((r) => r.next !== null);
  return row?.next ? { grade: `V${row.grade}`, what: row.next } : null;
}
