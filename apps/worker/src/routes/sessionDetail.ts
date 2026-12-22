// GET /api/sessions/:userId/:gym/:day (the session page), POST .../comments, DELETE /api/comments/:id.
// The page follows the feed's rules for a session post (feed/visible.ts); every refusal is the same 404, so nothing is revealed.
import {
  COMMENT_MAX,
  CommentBodySchema,
  parseSessionId,
  sessionId,
  textProblem,
  type FeedPerson,
  type GymSlug,
  type SessionCard,
  type SessionComment,
  type SessionDetail,
} from '@vekt/shared';
import { Hono } from 'hono';
import { ACT_LIMITS, takeAct } from '../act';
import { requirePlayer } from '../auth';
import { guardCommentPost } from '../comments';
import { VISIBLE_CLIPS_SQL } from '../beta';
import { privateSessions } from '../feed/audience';
import { feedPeople, fillGrades, quietFor } from '../feed/person';
import { emptyTally, reactionTallies } from '../feed/reactions';
import { SEND_COLUMNS, SEND_FROM, piecesOnDay } from '../feed/sessions';
import { inChunks } from '../names';
import { feedContext, visibleTo, type FeedCtx } from '../feed/visible';
import type { Env } from '../index';
import { groupSessions, type GroupedSession, type SendRow } from '../sessionGroups';
import { spraySendsOf } from '../spray/history';
import { triedDays } from '../triedDays';
import { dayEditable } from '../voids';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const MIN_VISIT_MINUTES = 10;
/** Comments one climber may post in any rolling hour, deleted ones included. */
export const COMMENTS_PER_HOUR = ACT_LIMITS.session_comment;

const notFound = () => Response.json({ error: 'not_found' }, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });

type Target = { userId: string; gym: GymSlug; day: string };

/** Everything the page needs to know about the session and who may see it, or null for a 404. */
async function openSession(
  db: D1Database,
  viewerId: string,
  target: Target,
  now: number,
): Promise<{ ctx: FeedCtx; group: GroupedSession; person: FeedPerson; id: string; isPrivate: boolean; gymId: string; climbIds: Map<string, string>; sprayNotes: Map<string, string | null>; tries: number } | null> {
  const { userId, gym, day } = target;
  const id = sessionId(userId, gym, day);
  const gymRow = await db.prepare('SELECT id FROM gyms WHERE slug = ?').bind(gym).first<{ id: string }>();
  if (!gymRow) return null;

  const ctx = await feedContext(db, viewerId, 'following');
  const [{ people, hidden, closed, gone }, priv] = await Promise.all([feedPeople(db, ctx, [userId]), privateSessions(db, [userId], day)]);
  for (const h of hidden) ctx.hidden.add(h);
  for (const x of closed) ctx.closed.add(x);
  for (const g of gone) ctx.gone.add(g);
  for (const p of priv) ctx.private.add(p);
  const person = people.get(userId)!;

  // The local day spans at most 25 hours, so a ±1-day window around UTC midnight always holds it.
  const mid = Date.parse(`${day}T00:00:00Z`);
  const { results } = await db
    .prepare(`SELECT ${SEND_COLUMNS}, a.climb_id AS climbId, a.tries_before AS triesBefore, a.is_repeat AS repeat ${SEND_FROM} WHERE a.user_id = ? AND a.gym_id = ? AND a.effective_at >= ? AND a.effective_at < ?`)
    .bind(userId, gymRow.id, mid - DAY_MS, mid + 2 * DAY_MS)
    .all<SendRow & { climbId: string }>();
  const own = userId === viewerId;
  // S5: spray sends of the same window (a spray send is always scored: it is outside the game).
  const spray = await spraySendsOf(db, userId, { since: mid - DAY_MS - 1, until: mid + 2 * DAY_MS - 1, gymId: gymRow.id, viewerId });
  // Others see scored sends only; the owner sees every send.
  let group = groupSessions([...results, ...spray], { now, scoredOnly: !own }).find((g) => g.day === day);
  // The day's tries are the owner's alone. A day with tries and no send is still a session, for its owner only.
  const tried = own ? (await triedDays(db, userId, day, { gymId: gymRow.id, day }))[0] : undefined;
  if (!group && tried) group = { userId, gym, day, start: tried.start, end: tried.end, sends: 0, flashes: 0, scored: 0, xp: 0, walls: tried.walls, climbs: [] };
  if (!group || (!own && group.scored === 0)) return null;

  const stub: SessionCard = {
    id, type: 'session', at: group.end, person, gym, day, start: group.start, end: group.end, private: ctx.private.has(id), own,
    piecesTaken: [], pieceNames: [], sends: group.sends, hardest: null, flashes: group.flashes, grades: [], moreGrades: 0, faNames: [],
    reactions: emptyTally(), comments: 0,
  };
  if (!visibleTo(viewerId, stub, ctx)) return null;
  return { ctx, group, person, id, isPrivate: stub.private, gymId: gymRow.id, climbIds: new Map([...results, ...spray].map((r) => [r.id, r.climbId])), sprayNotes: new Map(spray.map((r) => [r.id, r.note])), tries: tried?.tries ?? 0 };
}

type CommentRow = { id: string; author_id: string; body: string; created_at: number };

/** The comments the viewer may see, oldest first: not from a blocked, gone or hidden-from-them climber, not held (its author still sees it), not reported by the viewer. */
async function commentsOn(db: D1Database, viewerId: string, target: Target, ctx: FeedCtx, now: number): Promise<SessionComment[]> {
  const { results } = await db
    .prepare(
      `SELECT id, author_id, body, created_at FROM session_comments c
       WHERE owner_id = ?1 AND gym_slug = ?2 AND day = ?3
         AND (author_id = ?4 OR NOT EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'comment' AND h.target_id = c.id AND h.resolved_at IS NULL))
         AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.reporter_id = ?4 AND r.target_type = 'comment' AND r.target_id = c.id)
       ORDER BY created_at, id`,
    )
    .bind(target.userId, target.gym, target.day, viewerId)
    .all<CommentRow>();
  if (results.length === 0) return [];
  const { people, hidden, closed, gone } = await feedPeople(db, ctx, results.map((r) => r.author_id));
  for (const h of hidden) ctx.hidden.add(h);
  for (const x of closed) ctx.closed.add(x);
  for (const g of gone) ctx.gone.add(g);
  // A hidden name still comments, as "A climber" (feedPeople masks it); a blocked or gone author does not.
  const shown = results.filter((r) => !ctx.blocked.has(r.author_id) && !ctx.gone.has(r.author_id));
  const authors = [...new Map(shown.map((r) => [r.author_id, people.get(r.author_id)!])).values()];
  await fillGrades(db, viewerId, authors, quietFor(ctx, hidden, closed), now);
  return shown.map((r) => ({ id: r.id, author: people.get(r.author_id)!, body: r.body, at: r.created_at, own: r.author_id === viewerId }));
}

/** The session climber's beta clips the viewer may watch, by climb id (the visibility rules live in VISIBLE_CLIPS_SQL). */
async function visibleClips(env: Env, viewerId: string, ownerId: string, now: number): Promise<Map<string, string>> {
  if (!env.BETA) return new Map(); // no bucket, no playable clips (and the table may not exist yet)
  const { results } = await env.DB
    .prepare(`SELECT b.id, b.climb_id FROM beta_clips b WHERE b.user_id = ?3 AND ${VISIBLE_CLIPS_SQL}`)
    .bind(viewerId, now, ownerId)
    .all<{ id: string; climb_id: string }>();
  return new Map(results.map((r) => [r.climb_id, r.id]));
}

/**
 * Whether the viewer may open this session's page, and whether it's private: the page's own rule (call 5), so a reaction
 * or comment works wherever the page does, however old the session. null is the 404.
 */
export async function canOpenSession(db: D1Database, viewerId: string, target: Target, now: number): Promise<{ private: boolean } | null> {
  const open = await openSession(db, viewerId, target, now);
  return open && { private: open.isPrivate };
}

const targetOf = (userId: string, gym: string, day: string): Target | null => parseSessionId(`${userId}:${gym}:${day}`);

export const sessionDetailRoutes = new Hono<{ Bindings: Env }>();

sessionDetailRoutes.get('/:userId/:gym/:day', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'private, no-store');
  const target = targetOf(c.req.param('userId'), c.req.param('gym'), c.req.param('day'));
  if (!target) return notFound();
  const db = c.env.DB;
  const now = Date.now();
  const open = await openSession(db, player.id, target, now);
  if (!open) return notFound();
  const { ctx, group, person, id, isPrivate, gymId, climbIds, sprayNotes, tries } = open;
  const own = target.userId === player.id;

  const [pieces, visit, tallies, comments, clips] = await Promise.all([
    piecesOnDay(db, target.userId, target.gym, target.day, now),
    db
      .prepare('SELECT first_seen, last_seen FROM visits WHERE user_id = ? AND gym_id = ? AND local_day = ?')
      .bind(target.userId, gymId, target.day)
      .first<{ first_seen: number; last_seen: number }>(),
    // A reaction on a private session is kept but shown to nobody, its owner included.
    isPrivate ? Promise.resolve(new Map<string, ReturnType<typeof emptyTally>>()) : reactionTallies(db, player.id, 'session', [id], ctx.blocked),
    commentsOn(db, player.id, target, ctx, now),
    visibleClips(c.env, player.id, target.userId, now),
  ]);
  await fillGrades(db, player.id, [person], ctx.hidden, now);

  // A note is the owner's alone: read only for their own page, never part of a shared send row.
  const notes = new Map<string, string | null>();
  const dayMovable = new Map<string, boolean>();
  if (own && group.climbs.length > 0) {
    for (const [sendId, note] of sprayNotes) notes.set(sendId, note);
    const ids = group.climbs.filter((k) => !k.spray).map((k) => k.ascentId);
    // Chunked: a day can hold more sends than one statement has parameters.
    const rows = ids.length === 0 ? [] : await inChunks(ids, async (chunk) => {
      const { results } = await db
        .prepare(`SELECT id, note, counts_for_territory, hold_until FROM ascents WHERE user_id = ? AND id IN (${chunk.map(() => '?').join(',')})`)
        .bind(player.id, ...chunk)
        .all<{ id: string; note: string | null; counts_for_territory: number; hold_until: number | null }>();
      return results;
    });
    for (const r of rows) {
      notes.set(r.id, r.note);
      dayMovable.set(r.id, dayEditable(r));
    }
  }
  const sorted = [...group.climbs].sort((a, b) => (b.gradeNum ?? -Infinity) - (a.gradeNum ?? -Infinity) || a.at - b.at);
  const minutes = visit ? Math.round((visit.last_seen - visit.first_seen) / 60_000) : null;
  const detail: SessionDetail = {
    id,
    person,
    own,
    private: isPrivate,
    gym: target.gym,
    day: target.day,
    startAt: group.start,
    minutes: minutes != null && minutes >= MIN_VISIT_MINUTES ? minutes : null,
    sends: group.sends,
    flashes: group.flashes,
    hardest: sorted[0]?.gradeNum != null ? sorted[0].grade : null,
    piecesTaken: pieces.ids,
    pieceNames: pieces.names,
    climbs: sorted.map((k) => ({
      ascentId: k.ascentId, climbId: climbIds.get(k.ascentId)!, clipId: clips.get(climbIds.get(k.ascentId)!) ?? null, at: k.at, grade: k.grade, hold: k.hold, holdHex: k.color, wall: k.wall, flash: k.flash, scored: k.scored, reason: k.reason,
      ...(k.spray ? { spray: k.spray, problemName: k.problemName ?? null } : {}),
      // Which try a send was is the climber's own business, like the tries behind it.
      ...(own ? { sentOnTry: k.sentOnTry ?? null, note: notes.get(k.ascentId) ?? null, canMoveDay: dayMovable.get(k.ascentId) ?? false } : {}),
    })),
    ...(own ? { tries } : {}),
    reactions: tallies.get(id) ?? emptyTally(),
    comments,
  };
  return c.json(detail);
});

sessionDetailRoutes.post('/:userId/:gym/:day/comments', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'no-store');
  const parsed = CommentBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success || textProblem('comment', parsed.data.body) !== null) return c.json({ error: 'invalid', field: 'body', max: COMMENT_MAX }, 400);
  const refused = await guardCommentPost(c, player.id, parsed.data.body);
  if (refused) return refused;
  const target = targetOf(c.req.param('userId'), c.req.param('gym'), c.req.param('day'));
  if (!target) return notFound();
  const db = c.env.DB;
  const now = Date.now();
  const open = await openSession(db, player.id, target, now);
  // Nobody comments on a private session, its owner included, nor on one with no scored send (nobody else could ever see it).
  if (!open || open.isPrivate || open.group.scored === 0) return notFound();

  const answer = async (id: string, at: number, status: 200 | 201) => {
    const { people, hidden } = await feedPeople(db, open.ctx, [player.id]);
    const author = people.get(player.id)!;
    await fillGrades(db, player.id, [author], hidden, now);
    const comment: SessionComment = { id, author, body: parsed.data.body, at, own: true };
    return c.json(comment, status);
  };
  // A retry whose answer was lost: the stored comment again, taking no hourly room. A deleted comment's row is gone, so its retry posts anew.
  type Had = { owner_id: string; gym_slug: string; day: string; author_id: string; body: string; created_at: number };
  const byId = (id: string) => db.prepare('SELECT owner_id, gym_slug, day, author_id, body, created_at FROM session_comments WHERE id = ?').bind(id).first<Had>();
  const replayOf = (id: string, r: Had) =>
    r.author_id === player.id && r.owner_id === target.userId && r.gym_slug === target.gym && r.day === target.day && r.body === parsed.data.body
      ? answer(id, r.created_at, 200)
      : c.json({ error: 'duplicate_id' }, 409);
  const given = parsed.data.id;
  if (given) {
    const had = await byId(given);
    if (had) return replayOf(given, had);
  }

  // A deleted comment's row is gone, so every post is also counted where a delete can't take it back.
  if (!(await takeAct(db, player.id, 'session_comment', now))) return c.json({ error: 'rate_limited' }, 429);
  // The hourly count and the insert are one statement, so parallel posts can't slip past the limit.
  const id = given ?? crypto.randomUUID();
  let r: D1Result;
  try {
    r = await db
      .prepare(
        `INSERT INTO session_comments (id, owner_id, gym_slug, day, author_id, body, created_at)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
         WHERE (SELECT count(*) FROM session_comments WHERE author_id = ?5 AND created_at > ?8) < ?9`,
      )
      .bind(id, target.userId, target.gym, target.day, player.id, parsed.data.body, now, now - HOUR_MS, COMMENTS_PER_HOUR)
      .run();
  } catch (e) {
    // the same id landed in between (two retries at once)
    const won = given && /UNIQUE/i.test(`${String(e)} ${String((e as { cause?: unknown }).cause ?? '')}`) ? await byId(given) : null;
    if (won) return replayOf(given!, won);
    throw e;
  }
  if (r.meta.changes === 0) return c.json({ error: 'rate_limited' }, 429);
  return answer(id, now, 201);
});

export const commentRoutes = new Hono<{ Bindings: Env }>();

commentRoutes.delete('/:id', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'no-store');
  const row = await c.env.DB
    .prepare('SELECT author_id, owner_id FROM session_comments WHERE id = ?')
    .bind(c.req.param('id'))
    .first<{ author_id: string; owner_id: string }>();
  // The author or the session's owner may delete; to anyone else it does not exist.
  if (!row || (row.author_id !== player.id && row.owner_id !== player.id)) return notFound();
  // Its reports and hold go with it, as a deleted clip's do: nothing is left for the owner to review.
  const db = c.env.DB;
  await db.batch([
    db.prepare('DELETE FROM session_comments WHERE id = ?').bind(c.req.param('id')),
    ...['reports', 'moderation_holds'].map((t) => db.prepare(`DELETE FROM ${t} WHERE target_type = 'comment' AND target_id = ?`).bind(c.req.param('id'))),
  ]);
  return c.body(null, 204);
});
