import { CHARACTER_LABEL, defaultInk, InkIdSchema, realGymSql, type InkId } from '@vekt/shared';
import type { Env } from './index';

// The one place that decides what name a stranger sees. Routes read names through here, never from players.display_name.
export const HIDDEN_NAME = 'A climber';
export const HIDDEN_CREW = 'A crew';
export const NAME_CHUNK = 80; // D1 allows 100 bound parameters per statement

export const marks = (n: number) => Array.from({ length: n }, () => '?').join(', ');

export async function inChunks<T>(ids: string[], rowsOf: (chunk: string[]) => Promise<T[]>): Promise<T[]> {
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

export async function heldIds(db: D1Database, type: 'player' | 'crew', ids: string[]): Promise<Set<string>> {
  const rows = await inChunks(ids, async (chunk) => {
    const { results } = await db
      .prepare(`SELECT target_id FROM moderation_holds WHERE target_type = ? AND resolved_at IS NULL AND target_id IN (${marks(chunk.length)})`)
      .bind(type, ...chunk)
      .all<{ target_id: string }>();
    return results;
  });
  return new Set(rows.map((r) => r.target_id));
}

/** How a viewer sees a player: a stranger, a crewmate (private names show), or themselves (held and private names show). */
type View = 'public' | 'crew' | 'self';

/** `character`: a game character. Its name is never hidden, and every text that carries it says what it is. */
export type Shown = { name: string; ink: InkId | null; character?: true };

/** The one hidden check: a hidden player shows HIDDEN_NAME and no ink; a shown one their pick, else their default ink. A game character is never hidden. */
async function playerViews(db: D1Database, ids: string[], viewOf: (id: string) => View): Promise<Map<string, Shown>> {
  const unique = [...new Set(ids)];
  const [rows, held] = await Promise.all([
    inChunks(unique, async (chunk) => {
      const { results } = await db
        .prepare(`SELECT id, display_name, show_name, deleted_at, ink, is_character FROM players WHERE id IN (${marks(chunk.length)})`)
        .bind(...chunk)
        .all<{ id: string; display_name: string; show_name: number; deleted_at: number | null; ink: string | null; is_character: number }>();
      return results;
    }),
    heldIds(db, 'player', unique),
  ]);
  const byId = new Map(rows.map((r) => [r.id, r]));
  return new Map(
    unique.map((id): [string, Shown] => {
      const r = byId.get(id);
      const view = viewOf(id);
      if (r?.is_character === 1) return [id, { name: r.display_name, ink: InkIdSchema.safeParse(r.ink).data ?? defaultInk(id), character: true }];
      const hidden =
        !r || r.deleted_at != null || (view !== 'self' && held.has(id)) || (view === 'public' && r.show_name === 0);
      return [id, hidden ? { name: HIDDEN_NAME, ink: null } : { name: r.display_name, ink: InkIdSchema.safeParse(r.ink).data ?? defaultInk(id) }];
    }),
  );
}

async function playerNames(db: D1Database, ids: string[], viewOf: (id: string) => View): Promise<Map<string, string>> {
  const views = await playerViews(db, ids, viewOf);
  // Names inside a sentence ("Vesper (game character) took ...") carry the label with them.
  return new Map([...views].map(([id, v]) => [id, v.character ? `${v.name} (${CHARACTER_LABEL.toLowerCase()})` : v.name]));
}

/** What a stranger sees, name and map ink: A climber and a null ink for private, deleted, held or missing players. */
export const publicPlayers = (db: D1Database, ids: string[]) => playerViews(db, ids, () => 'public');

/** What a stranger sees: A climber for private, deleted, held or missing players. */
export const publicNames = (db: D1Database, ids: string[]) => playerNames(db, ids, () => 'public');

/** What a crewmate sees: like publicNames, but a player with show_name off keeps their real name. */
export const crewViewNames = (db: D1Database, ids: string[]) => playerNames(db, ids, () => 'crew');

/**
 * What one signed-in viewer sees: their own real name (even while held, so a hold never tells them),
 * crewmates as crewViewNames, everyone else as publicNames.
 */
export async function namesSeenBy(db: D1Database, viewerId: string, ids: string[]): Promise<Map<string, string>> {
  return playerNames(db, ids, await viewSeenBy(db, viewerId));
}

/** As namesSeenBy, name and map ink: a hidden player's ink is null, a shown one's their pick or their default ink. */
export async function playersSeenBy(db: D1Database, viewerId: string, ids: string[]): Promise<Map<string, Shown>> {
  return playerViews(db, ids, await viewSeenBy(db, viewerId));
}

async function viewSeenBy(db: D1Database, viewerId: string): Promise<(id: string) => View> {
  const { results } = await db
    .prepare('SELECT m.user_id FROM crew_members m JOIN crew_members mine ON mine.crew_id = m.crew_id WHERE mine.user_id = ?')
    .bind(viewerId)
    .all<{ user_id: string }>();
  const crew = new Set(results.map((r) => r.user_id));
  return (id) => (id === viewerId ? 'self' : crew.has(id) ? 'crew' : 'public');
}

/** Each player's own name, for things only they see (their recap card): real unless deleted. */
export const ownNames = (db: D1Database, ids: string[]) => playerNames(db, ids, () => 'self');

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
  const { results } = await env.DB.prepare(`SELECT id, slug FROM gyms WHERE ${realGymSql()}`).all<{ id: string; slug: string }>();
  for (const g of results) {
    try {
      await env.GYM_ROOM.get(env.GYM_ROOM.idFromName(g.slug)).forgetNames(userIds, g.slug);
    } catch (err) {
      console.error(`forgetNames failed for gym ${g.id}`, err); // the other gyms still hear it
    }
  }
}
