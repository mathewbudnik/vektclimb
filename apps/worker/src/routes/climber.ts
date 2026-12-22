// GET /api/climbers/:id (K10): the climber page. Who may open it, then the climber's pyramid, hardest sends and recent sessions.
// A page opens for a viewer who sees the climber's real name; every refusal is the same 404. The sends are the real, undeleted ones
// (as the session page counts them) minus every send on a day the climber marked private, so the page can't show what a session page hides.
// A private account shows its climbing and follows to itself, its crew and people who followed it before it went private; anyone
// else gets the name only.
import { gradeLabelOf, isCharacterId, isGymSlug, pieceName, sessionId, type ClimberClimbing, type ClimberProfile, type ClimberSend, type ClimberSession, type FollowList } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import { privateSessions } from '../feed/audience';
import { crewOrFollower, feedPeople, fillGrades, relationsOf, type Relations } from '../feed/person';
import { SEND_COLUMNS, SEND_FROM } from '../feed/sessions';
import type { Env } from '../index';
import { HIDDEN_NAME, inChunks, marks } from '../names';
import { progressOf, type ProgressRow } from '../progress';
import { WALL_NAME_SQL } from '../setter/admin';
import { hiddenGradeSets } from '../setter/climberView';
import { groupSessions, localDay, type SendRow } from '../sessionGroups';
import { spraySendsOf } from '../spray/history';
import { REPEAT_LIVE } from '../voids';
import { REAL_SEND } from './climb';

const DAY_MS = 86_400_000;
const FALLBACK_TZ = 'America/Chicago';
const SESSION_DAYS = 84;
const MAX_SESSIONS = 10;

const notFound = () => Response.json({ error: 'not_found' }, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });

type Opened = Pick<ClimberProfile, 'name' | 'own' | 'privateAccount' | 'followable' | 'following'> & { shut: boolean };

/** Who the viewer sees on this page, or null for the 404. */
export async function openClimber(db: D1Database, viewerId: string, targetId: string, now: number, known?: Relations): Promise<Opened | null> {
  const own = targetId === viewerId;
  if (isCharacterId(targetId)) return null;
  const row = await db
    .prepare('SELECT show_name, deleted_at, is_character, suspended_until, private_account FROM players WHERE id = ?')
    .bind(targetId)
    .first<{ show_name: number; deleted_at: number | null; is_character: number; suspended_until: number | null; private_account: number }>();
  if (!row || row.deleted_at != null || row.is_character === 1) return null;
  if (row.suspended_until != null && row.suspended_until > now && !own) return null;
  const rel = known ?? (await relationsOf(db, viewerId));
  const { people, gone } = await feedPeople(db, rel, [targetId]);
  const person = people.get(targetId)!;
  if (!own && (gone.has(targetId) || rel.blocked.has(targetId) || person.name === HIDDEN_NAME)) return null;
  const privateAccount = row.private_account === 1;
  // `shut`: a private account the viewer is not let into (not theirs, not crew, no follow from before).
  const shut = privateAccount && !own && !crewOrFollower(rel, targetId);
  return { name: person.name, own, privateAccount, followable: person.followable, following: person.following, shut };
}

type ClimbingRow = SendRow & { climbId: string };

/** The climber's real sends with private days removed: everything the page counts or lists starts here. */
async function shownSends(db: D1Database, userId: string, now: number): Promise<ClimbingRow[]> {
  const [{ results: ascents }, spray, priv] = await Promise.all([
    db
      .prepare(
        `SELECT ${SEND_COLUMNS}, a.climb_id AS climbId, CASE WHEN ${REPEAT_LIVE} THEN 0 ELSE a.is_repeat END AS repeat ${SEND_FROM}
         WHERE a.user_id = ? AND a.effective_at <= ? AND (a.counts_for_territory = 1 OR a.reason = 'game_off')
           AND (a.hold_until IS NULL OR a.hold_until <= ?)`,
      )
      .bind(userId, now, now)
      .all<ClimbingRow>(),
    // S5: the climber's spray sends join the same list, so a private day hides them too.
    spraySendsOf(db, userId, { since: 0, until: now }),
    privateSessions(db, [userId], '0000-01-01'),
  ]);
  const results: ClimbingRow[] = [...ascents, ...spray];
  return results.filter((r) => isGymSlug(r.slug) && !priv.has(sessionId(userId, r.slug, localDay(r.tz)(r.at))));
}

/** The climber's page of climbing: pyramid, bests and recent sessions. */
export function climbingOf(kept: ClimbingRow[], userId: string, now: number): ClimberClimbing {
  const progressRows = kept.map((r): ProgressRow => ({ id: r.id, at: r.at, climbId: r.problemId ? `spray:${r.problemId}` : r.climbId, flash: r.flash === 1, repeat: r.repeat === 1, grade: r.grade, slug: r.slug as ProgressRow['slug'], tz: r.tz }));
  const p = progressOf(progressRows, now, FALLBACK_TZ);

  const sessions = groupSessions(kept.filter((r) => r.at > now - SESSION_DAYS * DAY_MS), { now, scoredOnly: true })
    .filter((s) => s.scored > 0)
    .slice(0, MAX_SESSIONS)
    .map((s): ClimberSession => {
      const top = s.climbs.reduce<(typeof s.climbs)[number] | null>((best, k) => (k.gradeNum != null && (best == null || k.gradeNum > best.gradeNum!) ? k : best), null);
      return { id: sessionId(userId, s.gym, s.day), gym: s.gym, day: s.day, sends: s.sends, flashes: s.flashes, hardest: top?.grade ?? null };
    });

  return { hardest: p.bests.hardestSend?.value ?? null, hardestFlash: p.bests.hardestFlash?.value ?? null, pyramid: p.pyramid, sessions };
}

type LiveClimb = { id: string; gymId: string; slug: string; wall: string; kind: string; label: string; color: string; startedAt: number };

/** Their sends on climbs that are on the walls now, newest first. A grade the gym is hiding stays hidden here too. */
async function upNow(db: D1Database, viewerId: string, kept: ClimbingRow[], now: number): Promise<ClimberSend[]> {
  // The first send of each climb the viewer may see: going up it again is not news.
  const first = new Map<string, ClimbingRow>();
  for (const r of kept) if (!r.problemId && r.at <= (first.get(r.climbId)?.at ?? Infinity)) first.set(r.climbId, r);
  const ids = [...first.keys()];
  const [live, mine] = await Promise.all([
    inChunks(ids, async (chunk) => {
      const { results } = await db
        .prepare(
          `SELECT c.id, g.id AS gymId, g.slug, ${WALL_NAME_SQL} AS wall, coalesce(sw.kind, w.kind) AS kind, c.grade_label AS label, c.hold_color AS color, s.started_at AS startedAt
           FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id JOIN gyms g ON g.id = w.gym_id LEFT JOIN setter_walls sw ON sw.wall_id = w.id
           WHERE s.status != 'archived' AND c.removed_at IS NULL AND c.id IN (${marks(chunk.length)})`,
        )
        .bind(...chunk)
        .all<LiveClimb>();
      return results;
    }),
    inChunks(ids, async (chunk) => {
      const { results } = await db
        .prepare(`SELECT DISTINCT a.climb_id AS id FROM ascents a WHERE a.user_id = ? AND ${REAL_SEND} AND a.climb_id IN (${marks(chunk.length)})`)
        .bind(viewerId, now, ...chunk)
        .all<{ id: string }>();
      return results;
    }),
  ]);
  const gyms = [...new Set(live.map((k) => k.gymId))];
  const hides = new Map(await Promise.all(gyms.map(async (g) => [g, await hiddenGradeSets(db, g, now)] as const)));
  const yours = new Set(mine.map((m) => m.id));
  return live
    .flatMap((k): ClimberSend[] => {
      if (!isGymSlug(k.slug)) return [];
      const kind = k.kind === 'rope' ? 'rope' : 'boulder';
      const s = first.get(k.id)!;
      const grade = hides.get(k.gymId)?.(k.startedAt, kind) ? gradeLabelOf(null, kind) : k.label;
      return [{ climbId: k.id, gym: k.slug, wall: pieceName(k.slug, k.wall), grade, holdColor: k.color, at: s.at, flash: s.flash === 1, youSent: yours.has(k.id) }];
    })
    .sort((a, b) => b.at - a.at);
}

type Side = 'followers' | 'following';

/** The people on these sides of a climber's follows that the viewer may see by name, newest follow first. */
async function followLists(db: D1Database, rel: Relations, targetId: string, sides: Side[], now: number) {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.private_account AS priv, CASE WHEN f.followee_id = ?1 THEN 'followers' ELSE 'following' END AS side
       FROM follows f JOIN players p ON p.id = CASE WHEN f.followee_id = ?1 THEN f.follower_id ELSE f.followee_id END
       WHERE (f.followee_id = ?1 OR f.follower_id = ?1) AND p.deleted_at IS NULL AND p.is_character = 0 AND coalesce(p.suspended_until, 0) <= ?2
       ORDER BY f.created_at DESC, p.id`,
    )
    .bind(targetId, now)
    .all<{ id: string; priv: number; side: Side }>();
  const wanted = results.filter((r) => sides.includes(r.side));
  const { people, hidden } = await feedPeople(db, rel, wanted.map((r) => r.id));
  const shown = wanted.filter((r) => r.id === rel.viewerId || (!rel.blocked.has(r.id) && people.get(r.id)!.name !== HIDDEN_NAME));
  // A private account is listed by name only, as its own page shows it, but to its crew and followers.
  const quiet = new Set([...hidden, ...shown.filter((r) => r.priv === 1 && r.id !== rel.viewerId && !crewOrFollower(rel, r.id)).map((r) => r.id)]);
  const on = (side: Side) => shown.filter((r) => r.side === side).map((r) => people.get(r.id)!);
  return { followers: on('followers'), following: on('following'), quiet };
}

export const climberRoutes = new Hono<{ Bindings: Env }>();

climberRoutes.get('/:id', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'private, no-store');
  const id = c.req.param('id');
  const now = Date.now();
  const db = c.env.DB;
  const rel = await relationsOf(db, player.id);
  const opened = await openClimber(db, player.id, id, now, rel);
  if (!opened) return notFound();
  const { shut, ...open } = opened;
  if (shut) return c.json({ userId: id, ...open, climbing: null, up: [], follows: null } satisfies ClimberProfile);
  const kept = await shownSends(db, id, now);
  const [up, lists] = await Promise.all([upNow(db, player.id, kept, now), followLists(db, rel, id, ['followers', 'following'], now)]);
  const follows = { followers: lists.followers.length, following: lists.following.length };
  return c.json({ userId: id, ...open, climbing: climbingOf(kept, id, now), up, follows } satisfies ClimberProfile);
});

for (const side of ['followers', 'following'] as const)
  climberRoutes.get(`/:id/${side}`, async (c) => {
    const player = await requirePlayer(c);
    c.header('Cache-Control', 'private, no-store');
    const id = c.req.param('id')!;
    const now = Date.now();
    const db = c.env.DB;
    const rel = await relationsOf(db, player.id);
    const open = await openClimber(db, player.id, id, now, rel);
    if (!open || open.shut) return notFound();
    const { [side]: people, quiet } = await followLists(db, rel, id, [side], now);
    await fillGrades(db, player.id, people, quiet, now);
    return c.json({ people: people.map((p) => ({ userId: p.userId, name: p.name, own: p.userId === player.id, grade: p.grade })) } satisfies FollowList);
  });
