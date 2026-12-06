// Reaction tallies on feed targets, read from the shared reactions table. Reactors the viewer is blocked with are left out.
import { REACTION_KINDS, parseSessionId, type ReactionKind, type ReactionTally } from '@vekt/shared';
import { inChunks, marks } from '../names';

export const emptyTally = (): ReactionTally => ({
  counts: Object.fromEntries(REACTION_KINDS.map((k) => [k, 0])) as Record<ReactionKind, number>,
  mine: [],
});

export async function reactionTallies(
  db: D1Database,
  viewerId: string,
  targetType: 'session' | 'milestone',
  ids: string[],
  blocked: Set<string>,
): Promise<Map<string, ReactionTally>> {
  const unique = [...new Set(ids)];
  const out = new Map(unique.map((id) => [id, emptyTally()]));
  const rows = await inChunks(unique, async (chunk) => {
    const { results } = await db
      .prepare(`SELECT target_id, kind, user_id FROM reactions WHERE target_type = ? AND target_id IN (${marks(chunk.length)})`)
      .bind(targetType, ...chunk)
      .all<{ target_id: string; kind: ReactionKind; user_id: string }>();
    return results;
  });
  for (const r of rows) {
    const tally = out.get(r.target_id);
    if (!tally || blocked.has(r.user_id) || !(r.kind in tally.counts)) continue;
    tally.counts[r.kind]++;
    if (r.user_id === viewerId) tally.mine.push(r.kind);
  }
  return out;
}

/**
 * How many comments the viewer would see on each session page: the same filters as the page's list (routes/sessionDetail.ts),
 * so "2 comments" never opens onto one. Comments by climbers blocked either way or by gone accounts (deleted, missing, game
 * characters), held comments (their author still counts them) and comments the viewer reported are left out.
 */
export async function commentCounts(db: D1Database, viewerId: string, ids: string[], blocked: Set<string>): Promise<Map<string, number>> {
  const unique = [...new Set(ids)];
  const out = new Map(unique.map((id) => [id, 0]));
  const targets = unique.map(parseSessionId).filter((t) => t !== null);
  if (targets.length === 0) return out;
  // By owner, so the (owner_id, gym_slug, day, created_at) index does the work; the day range trims each owner's rows,
  // and only the wanted sessions are counted below.
  const owners = [...new Set(targets.map((t) => t.userId))];
  const days = targets.map((t) => t.day).sort();
  const rows = await inChunks(owners, async (chunk) => {
    const { results } = await db
      .prepare(
        `SELECT c.owner_id, c.gym_slug, c.day, c.author_id FROM session_comments c
         JOIN players p ON p.id = c.author_id AND p.deleted_at IS NULL AND COALESCE(p.is_character, 0) = 0
         WHERE c.owner_id IN (${marks(chunk.length)}) AND c.day >= ? AND c.day <= ?
           AND (c.author_id = ? OR NOT EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'comment' AND h.target_id = c.id AND h.resolved_at IS NULL))
           AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = ? AND r.target_type = 'comment' AND r.target_id = c.id)`,
      )
      .bind(...chunk, days[0], days[days.length - 1], viewerId, viewerId)
      .all<{ owner_id: string; gym_slug: string; day: string; author_id: string }>();
    return results;
  });
  for (const r of rows) {
    const id = `${r.owner_id}:${r.gym_slug}:${r.day}`;
    if (!blocked.has(r.author_id) && out.has(id)) out.set(id, out.get(id)! + 1);
  }
  return out;
}
