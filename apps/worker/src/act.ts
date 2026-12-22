// Hourly limits on writes whose routes keep no ledger of their own: one act_requests row per accepted write.
const HOUR_MS = 3_600_000;

export type ActKind = 'beta_upload' | 'beta_poster';

/** Writes per player per hour. */
export const ACT_LIMITS: Record<ActKind, number> = { beta_upload: 10, beta_poster: 10 };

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
