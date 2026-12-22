// Crews (spec §5.9): up to 8 players, one crew each, joined by a 6-character invite code.
// The crew score is the number of layers its members hold, from the GymRoom's live state.
import {
  CREW_MAX_MEMBERS,
  DEFAULT_GYM,
  isGymSlug,
  pieceName,
  regionName,
  sessionId,
  CreateCrewSchema,
  InkIdSchema,
  JoinCrewSchema,
  REACTION_KINDS,
  TIERS,
  type CrewFeedItem,
  type CrewMine,
  type LayerStateDTO,
  type ReactionKind,
  type TierName,
  type TvCrews,
} from '@vekt/shared';
import { Hono } from 'hono';
import * as z from 'zod';
import { refuseIfSuspended, requirePlayer } from '../auth';
import { blockedWith } from '../blocks';
import type { Env } from '../index';
import { gymLeague } from '../league';
import { forgetEverywhere, namesSeenBy, publicCrewNames } from '../names';
import { isClean } from '../moderation';
import { gymFromQuery } from './gymParam';
import { privateSessions } from '../feed/audience';
import { localDay } from '../visits';
import { NOT_VOID, REPEAT_LIVE } from '../voids';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const ATTEMPTS_PER_HOUR = 10;
const FEED_DAYS = 14;
const FEED_MAX = 30;
const TOP_CREWS = 5;

// 34 symbols; bytes below 238 (= 34 × 7) map evenly, the rest are redrawn, so no code is likelier than another.
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ23456789';
export function inviteCode(): string {
  let out = '';
  while (out.length < 6) {
    for (const b of crypto.getRandomValues(new Uint8Array(12))) if (b < 238 && out.length < 6) out += ALPHABET[b % 34];
  }
  return out;
}

const placeholders = (n: number) => Array.from({ length: n }, () => '?').join(', ');
/**
 * One create/join attempt per call, counted and recorded in one statement so parallel posts can't
 * slip past the limit. False when this player has used up their hour (wrong codes count).
 */
async function takeAttempt(db: D1Database, userId: string, now: number): Promise<boolean> {
  await db.prepare('DELETE FROM crew_attempts WHERE user_id = ? AND at <= ?').bind(userId, now - HOUR_MS).run();
  const r = await db
    .prepare(
      `INSERT INTO crew_attempts (user_id, at)
       SELECT ?1, ?2 WHERE (SELECT count(*) FROM crew_attempts WHERE user_id = ?1 AND at > ?3) < ?4`,
    )
    .bind(userId, now, now - HOUR_MS, ATTEMPTS_PER_HOUR)
    .run();
  return r.meta.changes > 0;
}

const liveLayers = async (env: Env, slug: string): Promise<LayerStateDTO[]> =>
  (await env.GYM_ROOM.get(env.GYM_ROOM.idFromName(slug)).getState(slug)).layers;

/** Tell every gym room the crews changed, so each recounts areas and the gym. Best effort: if it fails, the cached membership expires after 60 s, but only the next recompute notices: that may be as late as the 15-minute alarm. */
export async function crewChanged(env: Env): Promise<void> {
  try {
    const { results } = await env.DB.prepare('SELECT slug FROM gyms').all<{ slug: string }>();
    // Crews span gyms, so every seeded gym's room recounts.
    await Promise.all(
      results.map(async ({ slug }) => {
        try {
          await env.GYM_ROOM.get(env.GYM_ROOM.idFromName(slug)).crewChanged(slug);
        } catch (e) {
          console.error('GymRoom.crewChanged failed', slug, e);
        }
      }),
    );
  } catch (e) {
    console.error('GymRoom.crewChanged failed', e);
  }
}

/** Wall and region names by id, for readouts of layers whose unit may be either. */
export async function unitNames(db: D1Database, gymId: string): Promise<Map<string, string>> {
  const [w, r] = await Promise.all([
    db.prepare('SELECT id, name FROM walls WHERE gym_id = ?').bind(gymId).all<{ id: string; name: string }>(),
    db.prepare('SELECT id, name FROM regions WHERE gym_id = ?').bind(gymId).all<{ id: string; name: string }>(),
  ]);
  // Plastic's stored names become climbers' names here, where a name is shown.
  const shown = (x: { id: string; name: string }, convert: typeof pieceName) => [x.id, isGymSlug(gymId) ? convert(gymId, x.name) : x.name] as const;
  return new Map([...r.results.map((x) => shown(x, regionName)), ...w.results.map((x) => shown(x, pieceName))]);
}

type CrewRow = { id: string; name: string; invite_code: string; ink: string | null };

/** Public: the top crews by layers held, names and scores only. */
export async function topCrews(env: Env, gym: { id: string; slug: string }): Promise<TvCrews> {
  const db = env.DB;
  const [{ results: members }, { results: crews }, layers] = await Promise.all([
    db.prepare('SELECT crew_id, user_id FROM crew_members').all<{ crew_id: string; user_id: string }>(),
    db.prepare('SELECT id, name FROM crews').all<{ id: string; name: string }>(),
    liveLayers(env, gym.slug),
  ]);
  const held = new Map<string, number>();
  for (const l of layers) if (l.holder) held.set(l.holder.userId, (held.get(l.holder.userId) ?? 0) + 1);
  const score = new Map<string, number>();
  for (const m of members) score.set(m.crew_id, (score.get(m.crew_id) ?? 0) + (held.get(m.user_id) ?? 0));
  const crewOf = new Map(members.map((m) => [m.user_id, m.crew_id]));
  const walls = new Map<string, Set<string>>();
  for (const l of layers) {
    const crewId = l.holder && crewOf.get(l.holder.userId);
    if (crewId) walls.set(crewId, (walls.get(crewId) ?? new Set()).add(l.unit));
  }
  const crewNames = await publicCrewNames(db, crews.map((c) => c.id));
  return {
    crews: crews
      .map((c) => ({ id: c.id, name: crewNames.get(c.id) ?? c.name, points: score.get(c.id) ?? 0, walls: walls.get(c.id)?.size ?? 0 }))
      .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name))
      .slice(0, TOP_CREWS),
  };
}

export const crewRoutes = new Hono<{ Bindings: Env }>();

const inCrew = (db: D1Database, userId: string) =>
  db.prepare('SELECT crew_id FROM crew_members WHERE user_id = ?').bind(userId).first<{ crew_id: string }>();

crewRoutes.post('/', async (c) => {
  const player = await requirePlayer(c);
  const parsed = CreateCrewSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: 'name' }, 400);
  const db = c.env.DB;
  c.header('Cache-Control', 'no-store');
  await refuseIfSuspended(c, player.id);
  if (await inCrew(db, player.id)) return c.json({ error: 'already_in_crew' }, 409);
  if (!(await takeAttempt(db, player.id, Date.now()))) return c.json({ error: 'rate_limited' }, 429);
  // Never say which word matched.
  if (!isClean(parsed.data.name)) return c.json({ error: 'name_not_allowed' }, 400);
  // Where the crew was founded is only recorded: the selected gym may be unseeded, and crews span gyms.
  const asked = c.req.query('gym');
  const founded =
    (isGymSlug(asked) ? await db.prepare('SELECT id FROM gyms WHERE slug = ?').bind(asked).first<{ id: string }>() : null) ??
    (await db.prepare('SELECT id FROM gyms WHERE slug = ?').bind(DEFAULT_GYM).first<{ id: string }>());
  if (!founded) return c.json({ error: 'gym_not_found' }, 404);

  const id = crypto.randomUUID();
  const now = Date.now();
  for (let tries = 0; tries < 5; tries++) {
    const code = inviteCode();
    try {
      await db.batch([
        db.prepare('INSERT INTO crews (id, gym_id, name, invite_code, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, founded.id, parsed.data.name, code, player.id, now),
        db.prepare('INSERT INTO crew_members (crew_id, user_id, joined_at) VALUES (?, ?, ?)').bind(id, player.id, now),
      ]);
      await crewChanged(c.env);
      return c.json({ id, inviteCode: code });
    } catch (e) {
      if (!/UNIQUE/i.test(String(e))) throw e;
      if (await inCrew(db, player.id)) return c.json({ error: 'already_in_crew' }, 409); // a parallel create won
      // otherwise the code collided: draw another
    }
  }
  return c.json({ error: 'try_again' }, 409);
});

crewRoutes.post('/join', async (c) => {
  const player = await requirePlayer(c);
  const parsed = JoinCrewSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: 'inviteCode' }, 400);
  const db = c.env.DB;
  c.header('Cache-Control', 'no-store');
  if (await inCrew(db, player.id)) return c.json({ error: 'already_in_crew' }, 409);
  if (!(await takeAttempt(db, player.id, Date.now()))) return c.json({ error: 'rate_limited' }, 429);
  const crew = await db.prepare('SELECT id FROM crews WHERE invite_code = ?').bind(parsed.data.inviteCode).first<{ id: string }>();
  if (!crew) return c.json({ error: 'invite_not_found' }, 404);
  const blocked = await blockedWith(db, player.id);
  if (blocked.size > 0) {
    const { results: members } = await db.prepare('SELECT user_id FROM crew_members WHERE crew_id = ?').bind(crew.id).all<{ user_id: string }>();
    // A block is never told: it reads exactly like a code that doesn't exist.
    if (members.some((m) => blocked.has(m.user_id))) return c.json({ error: 'invite_not_found' }, 404);
  }
  // The count and the insert are one statement, so two joins can't both take the last seat.
  try {
    const r = await db
      .prepare(
        `INSERT INTO crew_members (crew_id, user_id, joined_at)
         SELECT ?1, ?2, ?3 WHERE (SELECT count(*) FROM crew_members WHERE crew_id = ?1) < ?4`,
      )
      .bind(crew.id, player.id, Date.now(), CREW_MAX_MEMBERS)
      .run();
    if (r.meta.changes === 0) return c.json({ error: 'crew_full' }, 409);
  } catch (e) {
    if (/UNIQUE/i.test(String(e))) return c.json({ error: 'already_in_crew' }, 409);
    throw e;
  }
  await crewChanged(c.env);
  return c.json({ id: crew.id });
});

crewRoutes.post('/leave', async (c) => {
  const player = await requirePlayer(c);
  const db = c.env.DB;
  c.header('Cache-Control', 'no-store');
  const m = await inCrew(db, player.id);
  if (!m) return c.json({ error: 'not_in_crew' }, 404);
  // The last one out closes the crew.
  await db.batch([
    db.prepare('DELETE FROM crew_members WHERE user_id = ?').bind(player.id),
    db.prepare('DELETE FROM crews WHERE id = ? AND NOT EXISTS (SELECT 1 FROM crew_members WHERE crew_id = ?)').bind(m.crew_id, m.crew_id),
  ]);
  await crewChanged(c.env);
  return c.json({ ok: true });
});

// The crew's ink: the colour its sections take on the Crew Map. Any member may set it.
crewRoutes.post('/ink', async (c) => {
  const player = await requirePlayer(c);
  await refuseIfSuspended(c, player.id);
  c.header('Cache-Control', 'no-store');
  const parsed = z.object({ ink: InkIdSchema }).safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: 'ink' }, 400);
  const m = await inCrew(c.env.DB, player.id);
  if (!m) return c.json({ error: 'no_crew' }, 409);
  await c.env.DB.prepare('UPDATE crews SET ink = ? WHERE id = ?').bind(parsed.data.ink, m.crew_id).run();
  try {
    await forgetEverywhere(c.env, [player.id]); // live maps re-read the crew's ink; the save is already committed
  } catch (err) {
    console.error('forgetEverywhere failed after crew ink save', err);
  }
  return c.json({ ok: true });
});

type FeedRow = { id: string; user_id: string; label: string; at: number; wall: string; gym: string };
const feedWall = (r: FeedRow) => (isGymSlug(r.gym) ? pieceName(r.gym, r.wall) : r.wall);

/** Sends, banners and FAs of these members, with reactions. Anyone blockedWith `me` is left out, as author and as reactor. */
async function feedFor(db: D1Database, memberIds: string[], names: Map<string, string>, me: string, now: number): Promise<CrewFeedItem[]> {
  const blocked = await blockedWith(db, me);
  memberIds = memberIds.filter((id) => !blocked.has(id));
  const since = now - FEED_DAYS * DAY_MS;
  const ids = placeholders(memberIds.length);
  const [asc, ban, fa, priv] = await Promise.all([
    db
      .prepare(
        `SELECT a.id, a.user_id, c.grade_label AS label, a.logged_at AS at, w.name AS wall, w.gym_id AS gym, a.effective_at AS sent_at, g.slug, g.timezone AS tz
         FROM ascents a JOIN climbs c ON c.id = a.climb_id JOIN walls w ON w.id = a.wall_id JOIN gyms g ON g.id = a.gym_id
         WHERE a.user_id IN (${ids}) AND a.source = 'vekt' AND (a.is_repeat = 0 OR ${REPEAT_LIVE}) AND (a.counts_for_territory = 1 OR a.reason = 'game_off') AND ${NOT_VOID} AND a.logged_at > ?
           AND (a.hold_until IS NULL OR a.hold_until <= ?)
         ORDER BY a.logged_at DESC LIMIT ?`,
      )
      .bind(...memberIds, since, now, FEED_MAX)
      .all<FeedRow & { sent_at: number; slug: string; tz: string }>(),
    db
      .prepare(
        `SELECT b.id, b.user_id, b.tier AS label, b.created_at AS at, w.name AS wall, w.gym_id AS gym
         FROM banners b JOIN sets s ON s.id = b.set_id JOIN walls w ON w.id = s.wall_id
         WHERE b.user_id IN (${ids}) AND b.created_at > ? ORDER BY b.created_at DESC LIMIT ?`,
      )
      .bind(...memberIds, since, FEED_MAX)
      .all<FeedRow>(),
    db
      .prepare(
        `SELECT c.id, c.fa_user_id AS user_id, c.fa_name AS label, c.fa_at AS at, w.name AS wall, w.gym_id AS gym
         FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
         WHERE c.fa_user_id IN (${ids}) AND c.fa_name IS NOT NULL AND s.status != 'archived' AND s.ended_at IS NULL
           AND (c.fa_user_id = ? OR NOT EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'fa' AND h.target_id = c.id AND h.resolved_at IS NULL))
         ORDER BY c.fa_at DESC LIMIT ?`,
      )
      .bind(...memberIds, me, FEED_MAX)
      .all<FeedRow>(),
    // A private session day shows to its owner only, as in the feed.
    privateSessions(db, memberIds.filter((id) => id !== me), localDay(since - DAY_MS, 'UTC')),
  ]);
  const shown = asc.results.filter((r) => !isGymSlug(r.slug) || !priv.has(sessionId(r.user_id, r.slug, localDay(r.sent_at, r.tz))));
  const items = [
    ...shown.map((r) => ({ ...r, targetType: 'ascent' as const })),
    ...ban.results.map((r) => ({ ...r, targetType: 'banner' as const })),
    ...fa.results.map((r) => ({ ...r, targetType: 'fa' as const })),
  ]
    .sort((a, b) => b.at - a.at)
    .slice(0, FEED_MAX);
  if (items.length === 0) return [];

  const { results: rx } = await db
    .prepare(`SELECT target_type, target_id, kind, user_id FROM reactions WHERE target_id IN (${placeholders(items.length)})`)
    .bind(...items.map((i) => i.id))
    .all<{ target_type: string; target_id: string; kind: ReactionKind; user_id: string }>();
  return items.map((i) => {
    const counts = Object.fromEntries(REACTION_KINDS.map((k) => [k, 0])) as Record<ReactionKind, number>;
    const mine: ReactionKind[] = [];
    for (const r of rx) {
      if (r.target_type !== i.targetType || r.target_id !== i.id || blocked.has(r.user_id)) continue;
      counts[r.kind]++;
      if (r.user_id === me) mine.push(r.kind);
    }
    return { targetType: i.targetType, targetId: i.id, who: names.get(i.user_id) ?? '', own: i.user_id === me, wall: feedWall(i), label: i.label, at: i.at, counts, mine };
  });
}

crewRoutes.get('/mine', async (c) => {
  const player = await requirePlayer(c);
  const db = c.env.DB;
  c.header('Cache-Control', 'no-store');
  const crew = await db
    .prepare('SELECT c.id, c.name, c.invite_code, c.ink FROM crews c JOIN crew_members m ON m.crew_id = c.id WHERE m.user_id = ?')
    .bind(player.id)
    .first<CrewRow>();
  if (!crew) return c.json({ error: 'not_in_crew' }, 404);
  // Where the crew was founded is only recorded: the selected gym may be unseeded, and crews span gyms.
  const gym = await gymFromQuery(c);
  if (gym instanceof Response) return gym;

  const { results: people } = await db
    .prepare('SELECT m.user_id FROM crew_members m JOIN players p ON p.id = m.user_id WHERE m.crew_id = ? ORDER BY m.joined_at, m.user_id')
    .bind(crew.id)
    .all<{ user_id: string }>();
  // Crewmates see private names; you see your own name even while it's held, so a hold never tells you.
  const names = await namesSeenBy(db, player.id, people.map((p) => p.user_id));
  const ids = [...names.keys()];
  const [layers, units, placed, leagueRanks] = await Promise.all([
    liveLayers(c.env, gym.slug),
    unitNames(db, gym.id),
    db.prepare('SELECT user_id, tier FROM player_tiers WHERE gym_id = ?').bind(gym.id).all<{ user_id: string; tier: TierName }>(),
    ids.length
      ? db
          .prepare(
            `SELECT user_id, floor, result
             FROM league_members
             WHERE gym_id = ? AND user_id IN (${placeholders(ids.length)})
             ORDER BY week_start ASC`,
          )
          .bind(gym.id, ...ids)
          .all<{ user_id: string; floor: number; result: 'up' | 'stay' | 'down' | null }>()
      : Promise.resolve({ results: [] as { user_id: string; floor: number; result: 'up' | 'stay' | 'down' | null }[] }),
  ]);
  const topFloor = ((await gymLeague(db, gym.id))?.L.floors.length ?? 9) - 1;
  const memberRank = new Map<string, { floor: number; maxFloor: number }>();
  for (const r of leagueRanks.results) {
    const nextFloor = Math.max(0, Math.min(topFloor, r.floor + (r.result === 'up' ? 1 : r.result === 'down' ? -1 : 0)));
    const curFloor = r.result == null ? r.floor : nextFloor;
    const peak = Math.max(0, Math.min(topFloor, r.floor + (r.result === 'up' ? 1 : 0)));
    const prev = memberRank.get(r.user_id);
    memberRank.set(r.user_id, { floor: curFloor, maxFloor: Math.max(prev?.maxFloor ?? 0, peak) });
  }

  const mine = layers.filter((l) => l.holder && names.has(l.holder.userId));
  const tierOf = new Map(placed.results.map((r) => [r.user_id, r.tier]));
  const held = new Map<string, number>();
  for (const l of mine) held.set(l.holder!.userId, (held.get(l.holder!.userId) ?? 0) + 1);
  const body: CrewMine = {
    id: crew.id,
    name: crew.name,
    inviteCode: crew.invite_code,
    ink: InkIdSchema.safeParse(crew.ink).data ?? null,
    score: mine.length,
    members: people.map((p) => ({
      userId: p.user_id,
      displayName: names.get(p.user_id)!,
      held: held.get(p.user_id) ?? 0,
      you: p.user_id === player.id,
      floor: memberRank.get(p.user_id)?.floor,
      maxFloor: memberRank.get(p.user_id)?.maxFloor,
    })),
    heldWalls: mine
      // A wall layer has no tier: the holder's placed tier labels it (older rooms still send one).
      .map((l) => ({ wall: units.get(l.unit) ?? '', tier: l.tier ?? tierOf.get(l.holder!.userId) ?? 'BASE', by: names.get(l.holder!.userId)!, userId: l.holder!.userId }))
      .filter((h) => h.wall)
      .sort((a, b) => TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier) || a.wall.localeCompare(b.wall)),
    feed: await feedFor(db, [...names.keys()], names, player.id, Date.now()),
  };
  return c.json(body);
});
