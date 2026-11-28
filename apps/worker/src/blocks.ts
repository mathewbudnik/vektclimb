/** Everyone this player blocked or was blocked by. Blocking hides social items both ways; scores never read it. */
export async function blockedWith(db: D1Database, userId: string): Promise<Set<string>> {
  const { results } = await db
    .prepare('SELECT blocked_id AS id FROM blocks WHERE blocker_id = ?1 UNION SELECT blocker_id AS id FROM blocks WHERE blocked_id = ?1')
    .bind(userId)
    .all<{ id: string }>();
  return new Set(results.map((r) => r.id));
}
