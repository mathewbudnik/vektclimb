// The purge (spec C1 safety and privacy): 30 days after a player deletes their account, every row of
// theirs goes. Finished league weeks keep their row (shown as "A climber"); the gym's history keeps its
// events with their id nulled. Runs from the cron; each player is one D1 batch, so one failure stops no one else.
// A player whose purge failed goes to the back of the queue, and a gym's rebuild is owed (gyms.rebuild_due_at,
// set in the same batch) until one succeeds, so both retry on the next tick.
import { weekOf } from '@vekt/engine';
import { deleteClipObjects, extFor } from './beta';
import { homeToday } from './climbDays';
import type { Env } from './index';
import { resizeGoals } from './routes/crew';
import { SPRAY_SEND_LIVE } from './spray/history';

/** Days a deleted account can still be restored by signing back in. */
export const RESTORE_DAYS = 30;
const DAY_MS = 86_400_000;
const PER_RUN = 50; // the cron runs every 10 minutes, so a backlog drains over a few ticks

type Gym = { id: string; slug: string; timezone: string };

/** Tables whose rows belong to one player, by `user_id`. */
const OWN_TABLES = [
  'ascent_voids', // before 'ascents': a void row names a send, and both go in the same batch in this order
  'ascents', 'bank_events', 'banners', 'xp_ledger', 'player_tiers', 'player_grades', 'log_requests', 'crew_attempts', 'export_requests', 'act_requests', 'kaya_links',
  'push_subscriptions', 'push_sent', 'push_throttle', 'visits', 'climb_tags', 'climb_ratings', 'climb_tries', 'try_requests', 'projects', 'session_privacy', 'beta_clips', 'weekly_goals', 'streak_pauses', 'gym_follows',
  'imported_sends', 'logbook_imports', 'spray_problem_saves', 'spray_logs', 'spray_likes', 'spray_votes', 'spray_acts', 'spray_bookmarks',
] as const;

/**
 * The setter's spray problems that are hard-deleted (?1 is the setter): a draft, or a deleted one that no other player has a live send of.
 * A deleted problem others sent (a moderation removal) is anonymised like a published one, so their history keeps its join.
 */
const SPRAY_GONE = `(status = 'draft' OR (deleted_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM spray_logs s WHERE s.problem_id = spray_problems.id AND s.user_id != ?1 AND ${SPRAY_SEND_LIVE})))`;
const SPRAY_GONE_IDS = `SELECT id FROM spray_problems WHERE setter_id = ?1 AND ${SPRAY_GONE}`;

export async function purgeDeleted(env: Env, now: number): Promise<{ purged: number }> {
  const db = env.DB;
  const { results: due } = await db
    .prepare(
      `SELECT id FROM players WHERE deleted_at IS NOT NULL AND deleted_at <= ?
       ORDER BY purge_failed_at IS NOT NULL, purge_failed_at, deleted_at LIMIT ?`,
    )
    .bind(now - RESTORE_DAYS * DAY_MS, PER_RUN)
    .all<{ id: string }>();

  let purged = 0;
  if (due.length > 0) {
    const { results: gyms } = await db.prepare('SELECT id, slug, timezone FROM gyms').all<Gym>();
    for (const { id } of due) {
      try {
        await purgeOne(env, id, gyms, now);
        purged++;
      } catch (err) {
        console.error(`purge failed for player ${id}`, err); // still deleted and hidden; retried after the others
        await db.prepare('UPDATE players SET purge_failed_at = ? WHERE id = ?').bind(now, id).run().catch(() => {});
      }
    }
  }
  await rebuildOwed(env);
  return { purged };
}

/** Territory without purged sends: one rebuild per gym that owes one, from this run or an earlier failed one. */
async function rebuildOwed(env: Env): Promise<void> {
  const { results: owed } = await env.DB.prepare('SELECT id, slug, rebuild_due_at FROM gyms WHERE rebuild_due_at IS NOT NULL').all<{
    id: string;
    slug: string;
    rebuild_due_at: number;
  }>();
  for (const g of owed) {
    try {
      await env.GYM_ROOM.get(env.GYM_ROOM.idFromName(g.slug)).rebuild(g.slug);
      // A purge that marked the gym again meanwhile keeps its mark.
      await env.DB.prepare('UPDATE gyms SET rebuild_due_at = NULL WHERE id = ? AND rebuild_due_at <= ?').bind(g.id, g.rebuild_due_at).run();
    } catch (err) {
      console.error(`rebuild after purge failed for gym ${g.id}`, err); // the other gyms still rebuild; this one retries next tick
    }
  }
}

/** Purge one player, and mark the gyms whose territory moved (their sends, or a crewmate's, since crews are sides). */
async function purgeOne(env: Env, id: string, gyms: Gym[], now: number): Promise<void> {
  const db = env.DB;
  // Read what the batch is about to remove.
  const [touched, cards, crew, today] = await Promise.all([
    db
      .prepare(
        `SELECT DISTINCT gym_id FROM ascents WHERE user_id = ?1
           OR user_id IN (SELECT m.user_id FROM crew_members m JOIN crew_members mine ON mine.crew_id = m.crew_id WHERE mine.user_id = ?1)`,
      )
      .bind(id)
      .all<{ gym_id: string }>(),
    // Recap cards are written for every player banked in a set (sets/lifecycle.ts), so look in both.
    db.prepare('SELECT set_id FROM banners WHERE user_id = ?1 UNION SELECT set_id FROM bank_events WHERE user_id = ?1').bind(id).all<{ set_id: string }>(),
    db.prepare('SELECT crew_id FROM crew_members WHERE user_id = ?').bind(id).first<{ crew_id: string }>(),
    homeToday(db, now),
  ]);

  // Cards first: if the batch then fails, the rows are still there to find them again next tick.
  for (const { set_id } of cards.results) await env.BLOBS.delete(`recap/${set_id}/${id}.svg`);

  // Their clips' objects too, in the same way: the rows stay until the batch commits.
  // Without the bucket (R2 off), main may run before migration 0033, so beta_clips is not touched at all.
  const beta = Boolean(env.BETA);
  if (beta) {
    const { results: clips } = await db.prepare('SELECT id, content_type FROM beta_clips WHERE user_id = ?').bind(id).all<{ id: string; content_type: string }>();
    for (const clip of clips) await deleteClipObjects(env, clip.id, extFor(clip.content_type));
  }

  const q = (sql: string, ...args: unknown[]) => db.prepare(sql).bind(...args);
  // Order matters: rows that point at their ascents, banners and FAs go before those do, and players goes last.
  await db.batch([
    q(
      `DELETE FROM reactions WHERE user_id = ?1
         OR (target_type = 'ascent' AND target_id IN (SELECT id FROM ascents WHERE user_id = ?1))
         OR (target_type = 'banner' AND target_id IN (SELECT id FROM banners WHERE user_id = ?1))
         OR (target_type = 'fa' AND target_id IN (SELECT id FROM climbs WHERE fa_user_id = ?1))
         OR (target_type IN ('session', 'milestone') AND target_id > ?1 || ':' AND target_id < ?1 || ';')`, // ids that start with the author's id
      id,
    ),
    // Comments they wrote or got on their sessions go, with the reports and holds on them.
    ...['reports', 'moderation_holds'].map((t) =>
      q(`DELETE FROM ${t} WHERE target_type = 'comment' AND target_id IN (SELECT id FROM session_comments WHERE author_id = ?1 OR owner_id = ?1)`, id),
    ),
    q('DELETE FROM session_comments WHERE author_id = ?1 OR owner_id = ?1', id),
    // Comments they wrote on climbs go too, with the reports and holds on them.
    ...['reports', 'moderation_holds'].map((t) =>
      q(`DELETE FROM ${t} WHERE target_type = 'climb_comment' AND target_id IN (SELECT id FROM climb_comments WHERE author_id = ?1)`, id),
    ),
    q('DELETE FROM climb_comments WHERE author_id = ?1', id),
    // Their gym posts go too, with the reports and holds on them.
    ...['reports', 'moderation_holds'].map((t) =>
      q(`DELETE FROM ${t} WHERE target_type = 'gym_post' AND target_id IN (SELECT id FROM gym_posts WHERE author_id = ?1)`, id),
    ),
    q('DELETE FROM gym_posts WHERE author_id = ?1', id),
    // Their lists go, with the reports and holds on them, then the climbs in them.
    ...['reports', 'moderation_holds'].map((t) =>
      q(`DELETE FROM ${t} WHERE target_type = 'list' AND target_id IN (SELECT id FROM lists WHERE owner_id = ?1)`, id),
    ),
    q('DELETE FROM list_items WHERE list_id IN (SELECT id FROM lists WHERE owner_id = ?1)', id),
    q('DELETE FROM lists WHERE owner_id = ?1', id),
    // S7: their personal spray lists go the same way. Gym lists carry a setter_staff id, never a player id, so they stay.
    ...['reports', 'moderation_holds'].map((t) =>
      q(`DELETE FROM ${t} WHERE target_type = 'spray_list' AND target_id IN (SELECT id FROM spray_lists WHERE owner_id = ?1)`, id),
    ),
    q('DELETE FROM spray_list_items WHERE list_id IN (SELECT id FROM spray_lists WHERE owner_id = ?1)', id),
    q('DELETE FROM spray_lists WHERE owner_id = ?1', id),
    // Comments they wrote on spray problems go, with the reports and holds on them.
    ...['reports', 'moderation_holds'].map((t) =>
      q(`DELETE FROM ${t} WHERE target_type = 'spray_comment' AND target_id IN (SELECT id FROM spray_comments WHERE author_id = ?1)`, id),
    ),
    q('DELETE FROM spray_comments WHERE author_id = ?1', id),
    // Their spray problems that go (drafts, and deleted ones nobody else sent): what others left on them goes first (comments with their
    // reports and holds, likes, votes, attempts and undone logs, the grade history), then the problems with their holds, reports and holds.
    ...['reports', 'moderation_holds'].map((t) =>
      q(`DELETE FROM ${t} WHERE target_type = 'spray_comment' AND target_id IN (SELECT id FROM spray_comments WHERE problem_id IN (${SPRAY_GONE_IDS}))`, id),
    ),
    ...['spray_comments', 'spray_likes', 'spray_votes', 'spray_logs', 'spray_grade_history', 'spray_list_items', 'spray_bookmarks'].map((t) => q(`DELETE FROM ${t} WHERE problem_id IN (${SPRAY_GONE_IDS})`, id)),
    ...['reports', 'moderation_holds'].map((t) => q(`DELETE FROM ${t} WHERE target_type = 'spray_problem' AND target_id IN (${SPRAY_GONE_IDS})`, id)),
    q(`DELETE FROM spray_problem_holds WHERE problem_id IN (${SPRAY_GONE_IDS})`, id),
    q(`DELETE FROM spray_problems WHERE setter_id = ?1 AND ${SPRAY_GONE}`, id),
    q('UPDATE spray_problems SET setter_id = NULL WHERE setter_id = ?', id),
    // Reports and holds on their clips go before the clips do.
    ...(beta
      ? ['reports', 'moderation_holds'].map((t) =>
          q(`DELETE FROM ${t} WHERE target_type = 'clip' AND target_id IN (SELECT id FROM beta_clips WHERE user_id = ?1)`, id),
        )
      : []),
    q('DELETE FROM climb_scouts WHERE user_id = ?1 OR ascent_id IN (SELECT id FROM ascents WHERE user_id = ?1)', id),
    // Reports and holds on them or their FAs go with them (their FAs lose the namer next).
    ...['reports', 'moderation_holds'].map((t) =>
      q(
        `DELETE FROM ${t} WHERE (target_type = 'player' AND target_id = ?1)
           OR (target_type = 'fa' AND target_id IN (SELECT id FROM climbs WHERE fa_user_id = ?1))`,
        id,
      ),
    ),
    q('UPDATE climbs SET fa_user_id = NULL, fa_name = NULL WHERE fa_user_id = ?', id),
    ...OWN_TABLES.filter((t) => beta || t !== 'beta_clips').map((t) => q(`DELETE FROM ${t} WHERE user_id = ?`, id)),
    // Only the week still running: finished weeks keep their row.
    ...gyms.map((g) => q('DELETE FROM league_members WHERE user_id = ? AND gym_id = ? AND week_start >= ?', id, g.id, weekOf(now, g.timezone).start)),
    q('DELETE FROM follows WHERE follower_id = ?1 OR followee_id = ?1', id),
    q('DELETE FROM blocks WHERE blocker_id = ?1 OR blocked_id = ?1', id),
    q('DELETE FROM reports WHERE reporter_id = ?', id),
    q('UPDATE layer_events SET user_id = NULL WHERE user_id = ?', id),
    q('UPDATE layer_events SET prev_user_id = NULL WHERE prev_user_id = ?', id),
    // A crew they founded goes to its longest-standing other member; an empty one closes.
    q(
      `UPDATE crews SET created_by = (
         SELECT m.user_id FROM crew_members m WHERE m.crew_id = crews.id AND m.user_id != ?1 ORDER BY m.joined_at, m.user_id LIMIT 1)
       WHERE created_by = ?1 AND EXISTS (SELECT 1 FROM crew_members m WHERE m.crew_id = crews.id AND m.user_id != ?1)`,
      id,
    ),
    q('DELETE FROM crew_members WHERE user_id = ?', id),
    ...(crew ? [resizeGoals(db, crew.crew_id, today)] : []),
    q('DELETE FROM crew_goals WHERE crew_id IN (SELECT id FROM crews WHERE (created_by = ?1 OR id = ?2) AND NOT EXISTS (SELECT 1 FROM crew_members m WHERE m.crew_id = crews.id))', id, crew?.crew_id ?? null),
    q('DELETE FROM crews WHERE (created_by = ?1 OR id = ?2) AND NOT EXISTS (SELECT 1 FROM crew_members m WHERE m.crew_id = crews.id)', id, crew?.crew_id ?? null),
    // A crew that just closed takes its reports and hold along.
    ...['reports', 'moderation_holds'].map((t) => q(`DELETE FROM ${t} WHERE target_type = 'crew' AND target_id NOT IN (SELECT id FROM crews)`)),
    q('DELETE FROM account WHERE user_id = ?', id),
    q('DELETE FROM session WHERE user_id = ?', id),
    q('DELETE FROM user WHERE id = ?', id),
    q('DELETE FROM native_push_tokens WHERE player_id = ?', id),
    // A setter who also climbed: their devices and prefs go, and the staff row stops pointing at them (it stays, as the gym's record).
    q('DELETE FROM setter_push_subs WHERE user_id = ?', id),
    q('DELETE FROM setter_push_prefs WHERE user_id = ?', id),
    q('UPDATE setter_staff SET user_id = NULL WHERE user_id = ?', id),
    q("DELETE FROM push_throttle WHERE key = 'from:' || ?1", id), // other players' once-an-hour rows naming them
    // Other players' claimed social ids that embed them: a follow, a grade (id first) and a Respect (id last).
    q(
      `DELETE FROM push_sent WHERE item_id = 'social|follow:' || ?1 OR instr(item_id, 'social|grade:' || ?1 || ':') = 1
         OR (instr(item_id, 'social|respect:') = 1 AND substr(item_id, -(length(?1) + 1)) = ':' || ?1)`,
      id,
    ),
    q('DELETE FROM players WHERE id = ?', id),
    // In the same batch, so a committed purge always leaves its rebuild owed.
    ...touched.results.map((r) => q('UPDATE gyms SET rebuild_due_at = ? WHERE id = ?', now, r.gym_id)),
  ]);
}
