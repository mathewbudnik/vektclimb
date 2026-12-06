// Reaction tallies on feed targets, read from the shared reactions table. Reactors the viewer is blocked with are left out.
import { REACTION_KINDS, type ReactionKind, type ReactionTally } from '@vekt/shared';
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
