// Hourly limits on writes whose routes keep no ledger of their own: one act_requests row per accepted write.
const HOUR_MS = 3_600_000;

export type ActKind = 'beta_upload' | 'beta_poster' | 'follow' | 'block' | 'reaction' | 'feed_reaction' | 'session_comment' | 'import_preview';

/** Writes per player per hour. Follows, blocks and reactions are set well above any real use: they only stop scripts. */
/** Session comments are counted here too, as the comment row itself is deleted with the comment. */
/** Logbook previews read a whole file each: set well above the 5 commits an hour a real import needs. */
export const ACT_LIMITS: Record<ActKind, number> = { beta_upload: 10, beta_poster: 10, follow: 60, block: 60, reaction: 300, feed_reaction: 300, session_comment: 30, import_preview: 30 };

/** One write, counted and recorded in one statement (same shape as takeExport). False when the hour's quota is used. */
export async function takeAct(db: D1Database, userId: string, kind: ActKind, now: number): Promise<boolean> {
  await db.prepare('DELETE FROM act_requests WHERE user_id = ? AND kind = ? AND at <= ?').bind(userId, kind, now - HOUR_MS).run();
  const r = await db
    .prepare(
      `INSERT INTO act_requests (user_id, kind, at)
       SELECT ?1, ?2, ?3 WHERE (SELECT count(*) FROM act_requests WHERE user_id = ?1 AND kind = ?2 AND at > ?4) < ?5`,
    )
    .bind(userId, kind, now, now - HOUR_MS, ACT_LIMITS[kind])
    .run();
  return r.meta.changes > 0;
}
