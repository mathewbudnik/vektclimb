// Visits: one row per player, gym and local calendar day spent at the gym while it was open.
// A visit holds no position; the check-in route looks at the position and keeps nothing of it.

// ---------- open hours ----------

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
/** `{mon: ["06:00", "23:00"], …}` in the gym's local time; a missing day is closed. */
export type OpenHours = Partial<Record<(typeof DAYS)[number], [open: string, close: string]>>;

const fmtCache = new Map<string, Intl.DateTimeFormat>();

/** Is the gym open at `ms`, read on the gym's own wall clock (DST included)? Close is exclusive. */
export function isOpenAt(ms: number, timeZone: string, hours: OpenHours): boolean {
  let fmt = fmtCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    fmtCache.set(timeZone, fmt);
  }
  const parts = Object.fromEntries(fmt.formatToParts(ms).map((p) => [p.type, p.value]));
  const day = hours[parts.weekday!.toLowerCase() as (typeof DAYS)[number]];
  if (!day) return false;
  const hhmm = `${parts.hour}:${parts.minute}`;
  return hhmm >= day[0] && hhmm < day[1];
}

// ---------- days ----------

const dayFmtCache = new Map<string, Intl.DateTimeFormat>();

/** The calendar day at `ms` on the gym's own clock, `YYYY-MM-DD`. */
export function localDay(ms: number, timeZone: string): string {
  let fmt = dayFmtCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    dayFmtCache.set(timeZone, fmt);
  }
  const parts = Object.fromEntries(fmt.formatToParts(ms).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

const hourFmtCache = new Map<string, Intl.DateTimeFormat>();

/** Minutes the zone is ahead of UTC at the instant `ms`. */
function zoneOffsetMinutes(ms: number, timeZone: string): number {
  let fmt = hourFmtCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    hourFmtCache.set(timeZone, fmt);
  }
  const p = Object.fromEntries(fmt.formatToParts(ms).map((x) => [x.type, Number(x.value)]));
  const asUtc = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60_000);
}

/**
 * The instant of 12:00 on the calendar day `day` (`YYYY-MM-DD`) on the clock of `timeZone`. Noon sits
 * clear of every DST change, so the day stays the same either side of it. The offset is probed twice:
 * once at the naive instant, once at the corrected one.
 */
export function gymNoonMs(day: string, timeZone: string): number {
  const [y, m, d] = day.split('-').map(Number);
  const naive = Date.UTC(y!, m! - 1, d!, 12);
  const first = naive - zoneOffsetMinutes(naive, timeZone) * 60_000;
  return naive - zoneOffsetMinutes(first, timeZone) * 60_000;
}

/** How far back a send can be dated: the You window (`routes/sessions.ts`). */
export const SEND_DAY_MAX_BACK = 83;

/** `YYYY-MM-DD` minus `n` calendar days. */
export function dayMinus(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d! - n)).toISOString().slice(0, 10);
}

/**
 * The instant a send is filed at when it names a gym day other than today, or null when that day is refused:
 * in the future, more than SEND_DAY_MAX_BACK days back, before the climb's set started, or an impossible date
 * (30 Feb) or a set that ended before that day, where the clamped instant isn't on the named day.
 */
export function backdatedAt(
  day: string,
  tz: string,
  climb: { set_started_at: number; ended_at: number | null; removed_at: number | null },
  today: string,
): number | null {
  if (day > today || day < dayMinus(today, SEND_DAY_MAX_BACK) || day < localDay(climb.set_started_at, tz)) return null;
  const lastMs = Math.min(climb.ended_at ?? Infinity, climb.removed_at ?? Infinity) - 1;
  const at = Math.min(Math.max(gymNoonMs(day, tz), climb.set_started_at), lastMs);
  return localDay(at, tz) === day ? at : null;
}

// ---------- rows ----------

/** The upsert as a statement: first sighting of the day inserts, later ones move `last_seen` only, and never backwards (a late offline send replays an older time). */
export function visitStatement(db: D1Database, userId: string, gymId: string, day: string, now: number): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO visits (user_id, gym_id, local_day, first_seen, last_seen) VALUES (?1, ?2, ?3, ?4, ?4)
       ON CONFLICT (user_id, gym_id, local_day) DO UPDATE SET last_seen = MAX(last_seen, excluded.last_seen)`,
    )
    .bind(userId, gymId, day, now);
}

/** Records today's visit and returns true, or writes nothing and returns false while the gym is closed. */
export async function recordVisit(
  db: D1Database,
  userId: string,
  gym: { id: string; timezone: string },
  hours: OpenHours,
  now: number,
): Promise<boolean> {
  if (!isOpenAt(now, gym.timezone, hours)) return false;
  await visitStatement(db, userId, gym.id, localDay(now, gym.timezone), now).run();
  return true;
}

export async function hasVisit(db: D1Database, userId: string, gymId: string, day: string): Promise<boolean> {
  const row = await db
    .prepare('SELECT 1 AS found FROM visits WHERE user_id = ? AND gym_id = ? AND local_day = ?')
    .bind(userId, gymId, day)
    .first();
  return row !== null;
}
