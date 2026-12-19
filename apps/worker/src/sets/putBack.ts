// Putting a set that came down back up as it was (Reset plan): the reverse of endSetAndBank (lifecycle.ts).
// bank_events and xp_ledger are append-only (migrations 0002, 0016), so what the end paid is taken back with a row for
// each of its rows: the same row with the XP negated, "-" before its id, and the same time. The same time keeps every sum
// over a window (a league week) at zero, and "-" sorts first, so no running total passes the paid amount on the way.
import type { Env } from '../index';

/** A bank_events row (alias `e`) that still stands: neither a row that takes another back nor one that was taken back. */
export const BANK_STANDS_SQL = "e.id NOT LIKE '-%' AND NOT EXISTS (SELECT 1 FROM bank_events taken WHERE taken.id = '-' || e.id)";

/** The statements that put `setId` back up and take back what its end at `endedAt` paid; the caller guards the batch. Sends are never touched. */
export function putBackStatements(db: D1Database, setId: string, endedAt: number): D1PreparedStatement[] {
  const paid = "SELECT id FROM bank_events WHERE set_id = ? AND created_at = ? AND id NOT LIKE '-%'";
  return [
    // The end wrote over the status: a set that never flipped to turf has a fresh target and no turf start.
    db.prepare("UPDATE sets SET status = CASE WHEN turf_started_at IS NULL AND fresh_target IS NOT NULL THEN 'fresh' ELSE 'turf' END, ended_at = NULL WHERE id = ? AND ended_at = ?").bind(setId, endedAt),
    db
      .prepare(`INSERT INTO xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) SELECT '-' || id, user_id, gym_id, -xp, kind, '-' || ref_id, created_at FROM xp_ledger WHERE kind = 'bank' AND ref_id IN (${paid})`)
      .bind(setId, endedAt),
    db
      .prepare("INSERT INTO bank_events (id, set_id, tier, user_id, xp, share, created_at) SELECT '-' || id, set_id, tier, user_id, -xp, share, created_at FROM bank_events WHERE set_id = ? AND created_at = ? AND id NOT LIKE '-%'")
      .bind(setId, endedAt),
    db.prepare("DELETE FROM reactions WHERE target_type = 'banner' AND target_id IN (SELECT id FROM banners WHERE set_id = ? AND created_at = ?)").bind(setId, endedAt),
    db.prepare('DELETE FROM banners WHERE set_id = ? AND created_at = ?').bind(setId, endedAt),
  ];
}

/** The recap cards the end wrote, best effort as they were written: without its banner a card is listed nowhere. */
export async function dropRecaps(env: Env, setId: string): Promise<void> {
  try {
    const { results } = await env.DB.prepare('SELECT DISTINCT user_id FROM bank_events WHERE set_id = ?').bind(setId).all<{ user_id: string }>();
    for (const r of results) await env.BLOBS.delete(`recap/${setId}/${r.user_id}.svg`);
  } catch (e) {
    console.error('recap cards not removed', e);
  }
}
