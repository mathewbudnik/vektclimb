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

// ---------- rows ----------

/** The upsert as a statement: first sighting of the day inserts, later ones move `last_seen` only. */
export function visitStatement(db: D1Database, userId: string, gymId: string, day: string, now: number): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO visits (user_id, gym_id, local_day, first_seen, last_seen) VALUES (?1, ?2, ?3, ?4, ?4)
       ON CONFLICT (user_id, gym_id, local_day) DO UPDATE SET last_seen = excluded.last_seen`,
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
