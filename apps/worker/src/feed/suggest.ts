// Who to follow when Following is empty (spec call 5): climbers on the same walls as you, else the busiest at your home gym this week.
import { weekOf } from '@vekt/engine';
import type { FeedPerson } from '@vekt/shared';
import { feedPeople, relationsOf, type Relations } from './person';
import { NOT_VOID } from '../voids';

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 28;
const MAX = 5;

const SCORED = `(a.counts_for_territory = 1 OR a.reason = 'game_off') AND (a.hold_until IS NULL OR a.hold_until <= ?) AND ${NOT_VOID}`;
const REAL = 'JOIN players p ON p.id = a.user_id AND p.is_character = 0 AND p.deleted_at IS NULL';

/**
 * At most five climbers, best first. Ranked by how many walls their scored sends in the last 28 days share with the
 * viewer's; with no shared walls (or no sends of the viewer's own), by scored sends at the home gym this league week.
 * Never the viewer, someone they follow, their crew, a block either way, a hidden or held name, a private account, a character or a
 * deleted account.
 */
export async function suggestions(db: D1Database, viewerId: string, homeGymId: string, now: number): Promise<FeedPerson[]> {
  const rel = await relationsOf(db, viewerId);
  const skip = (id: string) => id === viewerId || rel.follows.has(id) || rel.crew.has(id) || rel.blocked.has(id);
  const since = now - WINDOW_DAYS * DAY_MS;

  const { results: shared } = await db
    .prepare(
      `SELECT a.user_id FROM ascents a ${REAL}
       WHERE ${SCORED} AND a.logged_at > ? AND a.logged_at <= ? AND a.user_id != ?
         AND a.wall_id IN (SELECT a.wall_id FROM ascents a WHERE a.user_id = ? AND ${SCORED} AND a.logged_at > ? AND a.logged_at <= ?)
       GROUP BY a.user_id ORDER BY COUNT(DISTINCT a.wall_id) DESC, MAX(a.logged_at) DESC, a.user_id`,
    )
    .bind(now, since, now, viewerId, viewerId, now, since, now)
    .all<{ user_id: string }>();
  const picked = await pick(db, rel, shared.map((r) => r.user_id).filter((id) => !skip(id)));
  if (picked.length > 0) return picked;

  const gym = await db.prepare('SELECT timezone FROM gyms WHERE id = ?').bind(homeGymId).first<{ timezone: string }>();
  if (!gym) return [];
  const { results: busy } = await db
    .prepare(
      `SELECT a.user_id FROM ascents a ${REAL}
       WHERE a.gym_id = ? AND ${SCORED} AND a.logged_at >= ? AND a.logged_at <= ? AND a.user_id != ?
       GROUP BY a.user_id ORDER BY COUNT(*) DESC, MAX(a.logged_at) DESC, a.user_id`,
    )
    .bind(homeGymId, now, weekOf(now, gym.timezone).start, now, viewerId)
    .all<{ user_id: string }>();
  return pick(db, rel, busy.map((r) => r.user_id).filter((id) => !skip(id)));
}

/** The first five, in order, who are neither hidden, private nor gone. */
async function pick(db: D1Database, rel: Relations, ranked: string[]): Promise<FeedPerson[]> {
  const out: FeedPerson[] = [];
  for (let i = 0; i < ranked.length && out.length < MAX; i += MAX * 4) {
    const batch = ranked.slice(i, i + MAX * 4);
    const { people, hidden, closed, gone } = await feedPeople(db, rel, batch);
    for (const id of batch) if (!hidden.has(id) && !closed.has(id) && !gone.has(id) && out.length < MAX) out.push(people.get(id)!);
  }
  return out;
}
