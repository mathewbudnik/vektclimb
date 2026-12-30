// Which gym-local calendar days climbers climbed: a send that was not deleted, a try, or a spray log (send or attempt). One read for the
// streak, the calendar and the crew's month, so the three count the same days.
import { DEFAULT_GYM, isGymSlug, type GymSlug } from '@vekt/shared';
import { marks } from './names';
import { SPRAY_SEND_FROM } from './spray/history';
import { localDay } from './visits';
import { NOT_VOID } from './voids';

const FALLBACK_TZ = 'America/Chicago';
export const DAY_MS = 86_400_000;

/** Today on the default gym's clock. */
export async function homeToday(db: D1Database, now: number): Promise<string> {
  const home = await db.prepare('SELECT timezone FROM gyms WHERE slug = ?').bind(DEFAULT_GYM).first<{ timezone: string }>();
  return localDay(now, home?.timezone ?? FALLBACK_TZ);
}

/** Send times that can fall on the days `from`..`to` in any timezone: a day of slack each side. Filter by the gym-local day after. */
export const sendWindow = (from: string, to: string) => ({ since: Date.parse(`${from}T00:00:00Z`) - DAY_MS, until: Date.parse(`${to}T00:00:00Z`) + 2 * DAY_MS });

export type ClimbDay = { userId: string; gym: GymSlug; tz: string; day: string };

/** One row per climber, gym and day, from `from` to `to` (YYYY-MM-DD, both counted). For one climber or a crew: ids are bound, so under 90.
 *  `sendsOnly`: for other people's eyes. A day of tries only is the climber's own and cannot be made private, so nobody else is told of it. */
export async function climbDays(db: D1Database, userIds: string[], from: string, to: string, sendsOnly = false): Promise<ClimbDay[]> {
  if (userIds.length === 0) return [];
  const ids = marks(userIds.length);
  const { since, until } = sendWindow(from, to);
  type Row = { userId: string; slug: string; tz: string; day: string };
  const [sends, tries, spray] = await Promise.all([
    db
      .prepare(
        `SELECT a.user_id AS userId, a.effective_at AS at, g.slug AS slug, g.timezone AS tz FROM ascents a JOIN gyms g ON g.id = a.gym_id
         WHERE a.user_id IN (${ids}) AND a.effective_at > ? AND a.effective_at <= ? AND ${NOT_VOID}`,
      )
      .bind(...userIds, since, until)
      .all<Omit<Row, 'day'> & { at: number }>(),
    db
      .prepare(
        `SELECT DISTINCT t.user_id AS userId, g.slug AS slug, g.timezone AS tz, t.day AS day FROM climb_tries t JOIN gyms g ON g.id = t.gym_id
         WHERE t.user_id IN (${ids}) AND t.day >= ? AND t.day <= ? AND t.tries > 0${sendsOnly ? ' AND 0' : ''}`,
      )
      .bind(...userIds, from, to)
      .all<Row>(),
    db
      .prepare(
        `SELECT DISTINCT s.user_id AS userId, g.slug AS slug, g.timezone AS tz, s.day AS day ${SPRAY_SEND_FROM}
         WHERE s.user_id IN (${ids}) AND s.day >= ? AND s.day <= ? AND s.voided_at IS NULL${sendsOnly ? " AND s.result != 'attempt'" : ''}`,
      )
      .bind(...userIds, from, to)
      .all<Row>(),
  ]);
  const out = new Map<string, ClimbDay>();
  for (const r of [...sends.results.map(({ at, ...s }) => ({ ...s, day: localDay(at, s.tz) })), ...tries.results, ...spray.results]) {
    if (isGymSlug(r.slug) && r.day >= from && r.day <= to) out.set(`${r.userId}|${r.slug}|${r.day}`, { userId: r.userId, gym: r.slug, tz: r.tz, day: r.day });
  }
  return [...out.values()];
}
