// Who a climber's feed draws from, and which sessions are kept private.
import { isCharacterId, sessionId, isGymSlug } from '@vekt/shared';
import { blockedWith } from '../blocks';
import { NAME_CHUNK, isHeld } from '../names';

/** The other members of the player's crew. */
export async function crewOf(db: D1Database, userId: string): Promise<Set<string>> {
  const { results } = await db
    .prepare('SELECT m.user_id FROM crew_members m JOIN crew_members mine ON mine.crew_id = m.crew_id WHERE mine.user_id = ? AND m.user_id != mine.user_id')
    .bind(userId)
    .all<{ user_id: string }>();
  return new Set(results.map((r) => r.user_id));
}

/** Everyone whose posts the player sees: who they follow plus their crew, never themselves. */
export async function followingOf(db: D1Database, userId: string): Promise<Set<string>> {
  const [{ results }, crew] = await Promise.all([
    db.prepare('SELECT followee_id FROM follows WHERE follower_id = ?').bind(userId).all<{ followee_id: string }>(),
    crewOf(db, userId),
  ]);
  const out = new Set([...results.map((r) => r.followee_id), ...crew]);
  out.delete(userId);
  return out;
}

/**
 * False for: self, a character, a deleted or missing account, a block either way, or a hidden or held name or a private
 * account outside the viewer's crew.
 */
export async function canFollow(db: D1Database, viewerId: string, targetId: string): Promise<boolean> {
  if (viewerId === targetId || isCharacterId(targetId)) return false;
  const row = await db
    .prepare('SELECT show_name, private_account, deleted_at, is_character FROM players WHERE id = ?')
    .bind(targetId)
    .first<{ show_name: number; private_account: number; deleted_at: number | null; is_character: number }>();
  if (!row || row.deleted_at != null || row.is_character === 1) return false;
  if ((await blockedWith(db, viewerId)).has(targetId)) return false;
  // A name switched off or under a moderation hold (Ruling E), or a private account, takes new followers from its crew only.
  const closed = row.show_name === 0 || row.private_account === 1 || (await isHeld(db, 'player', targetId));
  if (closed && !(await crewOf(db, viewerId)).has(targetId)) return false;
  return true;
}

/**
 * SQL, the private-account rule for paths that read in one statement (personVisible holds it for the feed): the players row
 * `p` is open to the viewer `v` (a numbered parameter) when it is not a private account, or it is the viewer, a crewmate, or
 * someone the viewer already follows. Blocks, suspensions and deleted accounts are each path's own check.
 */
export const accountOpenSql = (p: string, v: string) =>
  `(${p}.private_account = 0 OR ${p}.id = ${v}
    OR EXISTS (SELECT 1 FROM follows fo WHERE fo.follower_id = ${v} AND fo.followee_id = ${p}.id)
    OR EXISTS (SELECT 1 FROM crew_members cm JOIN crew_members cv ON cv.crew_id = cm.crew_id WHERE cv.user_id = ${v} AND cm.user_id = ${p}.id))`;

/** Ids of the private sessions these players kept, from `sinceDay` (gym-local YYYY-MM-DD) on. */
export async function privateSessions(db: D1Database, userIds: string[], sinceDay: string): Promise<Set<string>> {
  const out = new Set<string>();
  for (let i = 0; i < userIds.length; i += NAME_CHUNK) {
    const chunk = userIds.slice(i, i + NAME_CHUNK);
    const { results } = await db
      .prepare(
        `SELECT user_id, gym_slug, day FROM session_privacy WHERE private = 1 AND day >= ? AND user_id IN (${chunk.map(() => '?').join(', ')})`,
      )
      .bind(sinceDay, ...chunk)
      .all<{ user_id: string; gym_slug: string; day: string }>();
    for (const r of results) if (isGymSlug(r.gym_slug)) out.add(sessionId(r.user_id, r.gym_slug, r.day));
  }
  return out;
}
