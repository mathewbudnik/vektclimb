// The one FeedPerson builder, used by every Feed card and by the Following list.
import { DEFAULT_GYM, type FeedPerson } from '@vekt/shared';
import { blockedWith } from '../blocks';
import { gradeBadges } from '../grade';
import { gymLeague } from '../league';
import { heldIds, inChunks, marks, playersSeenBy } from '../names';
import { crewOf } from './audience';

/** What the viewer's side of the feed depends on: who they block or are blocked by, their crew, and who they follow by row. */
export type Relations = { viewerId: string; blocked: Set<string>; crew: Set<string>; follows: Set<string> };

export async function relationsOf(db: D1Database, viewerId: string): Promise<Relations> {
  const [blocked, crew, { results }] = await Promise.all([
    blockedWith(db, viewerId),
    crewOf(db, viewerId),
    db.prepare('SELECT followee_id FROM follows WHERE follower_id = ?').bind(viewerId).all<{ followee_id: string }>(),
  ]);
  return { viewerId, blocked, crew, follows: new Set(results.map((r) => r.followee_id)) };
}

/**
 * `hidden`: name switched off, or under an unresolved moderation hold (Ruling E).
 * `closed`: a private account.
 * `gone`: a deleted or missing account, or a game character; none of them is ever in the feed.
 */
export type People = { people: Map<string, FeedPerson>; hidden: Set<string>; closed: Set<string>; gone: Set<string> };

/** Who sees a private account (and a hidden name's posts): its crew, and people who followed it before. A block still wins. */
export const crewOrFollower = (rel: Pick<Relations, 'crew' | 'follows'>, id: string) => rel.crew.has(id) || rel.follows.has(id);

/** Whose grade badge fillGrades leaves off for this viewer: hidden names, and private accounts the viewer is not let into. */
export const quietFor = (rel: Relations, hidden: Set<string>, closed: Set<string>) =>
  new Set([...hidden, ...[...closed].filter((id) => id !== rel.viewerId && !crewOrFollower(rel, id))]);

export async function feedPeople(db: D1Database, rel: Relations, ids: string[]): Promise<People> {
  const unique = [...new Set(ids)];
  const [rows, held, shown] = await Promise.all([
    inChunks(unique, async (chunk) => {
      const { results } = await db
        .prepare(`SELECT id, show_name, private_account, deleted_at, is_character FROM players WHERE id IN (${marks(chunk.length)})`)
        .bind(...chunk)
        .all<{ id: string; show_name: number; private_account: number; deleted_at: number | null; is_character: number }>();
      return results;
    }),
    heldIds(db, 'player', unique),
    playersSeenBy(db, rel.viewerId, unique),
  ]);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const out: People = { people: new Map(), hidden: new Set(), closed: new Set(), gone: new Set() };
  for (const id of unique) {
    const r = byId.get(id);
    const gone = !r || r.deleted_at != null || r.is_character === 1;
    const hidden = r?.show_name === 0 || held.has(id);
    const closed = r?.private_account === 1;
    if (gone) out.gone.add(id);
    if (hidden) out.hidden.add(id);
    if (closed) out.closed.add(id);
    const view = shown.get(id)!;
    out.people.set(id, {
      userId: id,
      name: view.name,
      ink: view.ink,
      grade: null,
      // As canFollow, from the viewer's side.
      followable: id !== rel.viewerId && !gone && !rel.blocked.has(id) && !((hidden || closed) && !rel.crew.has(id)),
      following: rel.follows.has(id),
    });
  }
  return out;
}

/**
 * Fills `grade` with each person's hardest grade badge at the viewer's home gym (Ruling G), in one batched read: call it
 * once per request over everyone in the response. Null for a hidden or held name, and for no counting send there.
 */
export async function fillGrades(db: D1Database, viewerId: string, people: FeedPerson[], hidden: Set<string>, now: number): Promise<void> {
  const ids = [...new Set(people.map((p) => p.userId))].filter((id) => !hidden.has(id));
  if (ids.length === 0) return;
  const home = await db
    .prepare('SELECT id FROM gyms WHERE slug = COALESCE((SELECT home_gym_id FROM players WHERE id = ?), ?)')
    .bind(viewerId, DEFAULT_GYM)
    .first<{ id: string }>();
  const league = home ? await gymLeague(db, home.id) : null;
  if (!home || !league) return;
  const badges = await gradeBadges(db, home.id, ids, now, league.cfg);
  for (const p of people) {
    const hardest = hidden.has(p.userId) ? null : (badges.get(p.userId)?.hardest ?? null);
    p.grade = hardest == null ? null : `V${hardest}`;
  }
}
