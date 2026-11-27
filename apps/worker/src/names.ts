import type { Env } from './index';

// The one place that decides what name a stranger sees. Routes read names through here, never from players.display_name.
export const HIDDEN_NAME = 'A climber';
export const HIDDEN_CREW = 'A crew';
export const NAME_CHUNK = 80; // D1 allows 100 bound parameters per statement

const marks = (n: number) => Array.from({ length: n }, () => '?').join(', ');

async function inChunks<T>(ids: string[], rowsOf: (chunk: string[]) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += NAME_CHUNK) out.push(...(await rowsOf(ids.slice(i, i + NAME_CHUNK))));
  return out;
}

export async function isHeld(db: D1Database, type: 'player' | 'crew' | 'fa', id: string): Promise<boolean> {
  const row = await db
    .prepare('SELECT 1 AS x FROM moderation_holds WHERE target_type = ? AND target_id = ? AND resolved_at IS NULL')
    .bind(type, id)
    .first();
  return row != null;
}

async function heldIds(db: D1Database, type: 'player' | 'crew', ids: string[]): Promise<Set<string>> {
  const rows = await inChunks(ids, async (chunk) => {
    const { results } = await db
      .prepare(`SELECT target_id FROM moderation_holds WHERE target_type = ? AND resolved_at IS NULL AND target_id IN (${marks(chunk.length)})`)
      .bind(type, ...chunk)
      .all<{ target_id: string }>();
    return results;
  });
  return new Set(rows.map((r) => r.target_id));
}

async function playerNames(db: D1Database, ids: string[], hideWhenPrivate: boolean): Promise<Map<string, string>> {
  const unique = [...new Set(ids)];
  const [rows, held] = await Promise.all([
    inChunks(unique, async (chunk) => {
      const { results } = await db
        .prepare(`SELECT id, display_name, show_name, deleted_at FROM players WHERE id IN (${marks(chunk.length)})`)
        .bind(...chunk)
        .all<{ id: string; display_name: string; show_name: number; deleted_at: number | null }>();
      return results;
    }),
    heldIds(db, 'player', unique),
  ]);
  const byId = new Map(rows.map((r) => [r.id, r]));
  return new Map(
    unique.map((id) => {
      const r = byId.get(id);
      const hidden = !r || r.deleted_at != null || held.has(id) || (hideWhenPrivate && r.show_name === 0);
      return [id, hidden ? HIDDEN_NAME : r.display_name];
    }),
  );
}

/** What a stranger sees: A climber for private, deleted, held or missing players. */
export const publicNames = (db: D1Database, ids: string[]) => playerNames(db, ids, true);

/** What a crewmate sees: like publicNames, but a player with show_name off keeps their real name. */
export const crewViewNames = (db: D1Database, ids: string[]) => playerNames(db, ids, false);

export async function publicCrewNames(db: D1Database, crewIds: string[]): Promise<Map<string, string>> {
  const unique = [...new Set(crewIds)];
  const [rows, held] = await Promise.all([
    inChunks(unique, async (chunk) => {
      const { results } = await db
        .prepare(`SELECT id, name FROM crews WHERE id IN (${marks(chunk.length)})`)
        .bind(...chunk)
        .all<{ id: string; name: string }>();
      return results;
    }),
    heldIds(db, 'crew', unique),
  ]);
  const byId = new Map(rows.map((r) => [r.id, r.name]));
  return new Map(unique.map((id) => [id, held.has(id) || !byId.has(id) ? HIDDEN_CREW : byId.get(id)!]));
}

/** Tell every gym's room these players' names changed (private, deleted, held, or back), so live maps follow at once. */
export async function forgetEverywhere(env: Env, userIds: string[]): Promise<void> {
  if (userIds.length === 0) return;
  const { results } = await env.DB.prepare('SELECT id, slug FROM gyms').all<{ id: string; slug: string }>();
  for (const g of results) {
    try {
      await env.GYM_ROOM.get(env.GYM_ROOM.idFromName(g.slug)).forgetNames(userIds, g.slug);
    } catch (err) {
      console.error(`forgetNames failed for gym ${g.id}`, err); // the other gyms still hear it
    }
  }
}
