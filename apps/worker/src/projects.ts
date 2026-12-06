// Tries a player has counted on a climb across every day, read when a send is logged.
export async function triesBefore(db: D1Database, userId: string, climbId: string): Promise<number> {
  const row = await db.prepare('SELECT COALESCE(SUM(tries), 0) AS n FROM climb_tries WHERE user_id = ? AND climb_id = ?').bind(userId, climbId).first<{ n: number }>();
  return row?.n ?? 0;
}

/** Which try a send was; null when unknown (no tries counted and not a flash) or for a repeat. */
export function sentOnTry(triesBefore: number | null, isFlash: boolean, isRepeat = false): number | null {
  if (isRepeat) return null;
  return triesBefore !== null && triesBefore > 0 ? triesBefore + 1 : isFlash ? 1 : null;
}
