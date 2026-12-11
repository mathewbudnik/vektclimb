// Tries counted per (gym, gym-local day), with the walls tried and the first and last tap. A day with tries and no
// send is still a session on You and on its session page (owner only); these are what that session is built from.
import { isGymSlug, pieceName, type GymSlug } from '@vekt/shared';
import { sprayTriedRows } from './spray/history';

export type TriedDay = { gym: GymSlug; tz: string; day: string; tries: number; start: number; end: number; walls: string[] };

type Row = { slug: string; tz: string; day: string; n: number; at: number; wall: string | null };

/** The player's tried days from `since` (YYYY-MM-DD) on, or just one gym's day. Rows undone back to 0 don't count. */
export async function triedDays(db: D1Database, userId: string, since: string, only?: { gymId: string; day: string }): Promise<TriedDay[]> {
  const { results } = await db
    .prepare(
      `SELECT g.slug AS slug, g.timezone AS tz, t.day AS day, t.tries AS n, t.updated_at AS at, w.name AS wall
       FROM climb_tries t JOIN gyms g ON g.id = t.gym_id
       LEFT JOIN climbs c ON c.id = t.climb_id LEFT JOIN sets s ON s.id = c.set_id LEFT JOIN walls w ON w.id = s.wall_id
       WHERE t.user_id = ?1 AND t.day >= ?2 AND t.tries > 0 ${only ? 'AND t.gym_id = ?3 AND t.day = ?4' : ''}
       ORDER BY t.updated_at, t.climb_id`,
    )
    .bind(userId, since, ...(only ? [only.gymId, only.day] : []))
    .all<Row>();
  const byKey = new Map<string, TriedDay>();
  for (const r of results) {
    if (!isGymSlug(r.slug)) continue;
    const key = `${r.slug}|${r.day}`;
    let d = byKey.get(key);
    if (!d) byKey.set(key, (d = { gym: r.slug, tz: r.tz, day: r.day, tries: 0, start: r.at, end: r.at, walls: [] }));
    d.tries += r.n;
    d.start = Math.min(d.start, r.at);
    d.end = Math.max(d.end, r.at);
    const wall = r.wall === null ? null : pieceName(r.slug, r.wall);
    if (wall && !d.walls.includes(wall)) d.walls.push(wall);
  }
  // S5: attempts logged on a spray problem add to that day's tries.
  for (const t of await sprayTriedRows(db, userId, since, only)) {
    const d = byKey.get(`${t.gym}|${t.day}`);
    if (!d) {
      byKey.set(`${t.gym}|${t.day}`, t);
      continue;
    }
    d.tries += t.tries;
    d.start = Math.min(d.start, t.start);
    d.end = Math.max(d.end, t.end);
    for (const wall of t.walls) if (!d.walls.includes(wall)) d.walls.push(wall);
  }
  return [...byKey.values()];
}
