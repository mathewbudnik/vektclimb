// The purge (spec C1 safety and privacy): 30 days after a player deletes their account, every row of
// theirs goes. Finished league weeks keep their row (shown as "A climber"); the gym's history keeps its
// events with their id nulled. Runs from the cron; each player is one D1 batch, so one failure stops no one else.
import { weekOf } from '@vekt/engine';
import type { Env } from './index';

/** Days a deleted account can still be restored by signing back in. */
export const RESTORE_DAYS = 30;
const DAY_MS = 86_400_000;
const PER_RUN = 50; // the cron runs every 10 minutes, so a backlog drains over a few ticks

type Gym = { id: string; slug: string; timezone: string };

/** Tables whose rows belong to one player, by `user_id`. */
const OWN_TABLES = [
  'ascents', 'bank_events', 'banners', 'xp_ledger', 'player_tiers', 'player_grades', 'log_requests', 'crew_attempts', 'kaya_links',
] as const;

export async function purgeDeleted(env: Env, now: number): Promise<{ purged: number }> {
  const db = env.DB;
  const { results: due } = await db
    .prepare('SELECT id FROM players WHERE deleted_at IS NOT NULL AND deleted_at <= ? ORDER BY deleted_at LIMIT ?')
    .bind(now - RESTORE_DAYS * DAY_MS, PER_RUN)
    .all<{ id: string }>();
  if (due.length === 0) return { purged: 0 };
  const { results: gyms } = await db.prepare('SELECT id, slug, timezone FROM gyms').all<Gym>();

  const affected = new Set<string>();
  let purged = 0;
  for (const { id } of due) {
    try {
      for (const gymId of await purgeOne(env, id, gyms, now)) affected.add(gymId);
      purged++;
    } catch (err) {
      console.error(`purge failed for player ${id}`, err); // still deleted and hidden; the next tick retries
    }
  }
  // Territory without their sends: one rebuild per gym, after every purge of the run.
  for (const g of gyms) {
    if (!affected.has(g.id)) continue;
    try {
      await env.GYM_ROOM.get(env.GYM_ROOM.idFromName(g.slug)).rebuild(g.slug);
    } catch (err) {
      console.error(`rebuild after purge failed for gym ${g.id}`, err); // the other gyms still rebuild
    }
  }
  return { purged };
}

/** Purge one player; returns the gyms whose territory moved (their sends, or a crewmate's, since crews are sides). */
async function purgeOne(env: Env, id: string, gyms: Gym[], now: number): Promise<string[]> {
  const db = env.DB;
  // Read what the batch is about to remove.
  const [touched, cards, crew] = await Promise.all([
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
  ]);

  // Cards first: if the batch then fails, the rows are still there to find them again next tick.
  for (const { set_id } of cards.results) await env.BLOBS.delete(`recap/${set_id}/${id}.svg`);

  const q = (sql: string, ...args: unknown[]) => db.prepare(sql).bind(...args);
  // Order matters: rows that point at their ascents, banners and FAs go before those do, and players goes last.
  await db.batch([
    q(
      `DELETE FROM reactions WHERE user_id = ?1
         OR (target_type = 'ascent' AND target_id IN (SELECT id FROM ascents WHERE user_id = ?1))
         OR (target_type = 'banner' AND target_id IN (SELECT id FROM banners WHERE user_id = ?1))
         OR (target_type = 'fa' AND target_id IN (SELECT id FROM climbs WHERE fa_user_id = ?1))`,
      id,
    ),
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
    ...OWN_TABLES.map((t) => q(`DELETE FROM ${t} WHERE user_id = ?`, id)),
    // Only the week still running: finished weeks keep their row.
    ...gyms.map((g) => q('DELETE FROM league_members WHERE user_id = ? AND gym_id = ? AND week_start >= ?', id, g.id, weekOf(now, g.timezone).start)),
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
    q('DELETE FROM crews WHERE (created_by = ?1 OR id = ?2) AND NOT EXISTS (SELECT 1 FROM crew_members m WHERE m.crew_id = crews.id)', id, crew?.crew_id ?? null),
    // A crew that just closed takes its reports and hold along.
    ...['reports', 'moderation_holds'].map((t) => q(`DELETE FROM ${t} WHERE target_type = 'crew' AND target_id NOT IN (SELECT id FROM crews)`)),
    q('DELETE FROM account WHERE user_id = ?', id),
    q('DELETE FROM session WHERE user_id = ?', id),
    q('DELETE FROM user WHERE id = ?', id),
    q('DELETE FROM players WHERE id = ?', id),
  ]);
  return touched.results.map((r) => r.gym_id);
}
