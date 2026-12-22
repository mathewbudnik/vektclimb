// The player's inbox items, derived at read time from tables that already exist (lost walls, new sets,
// finished league weeks, crewmates' counting sends). Shared by GET /api/me/inbox and the push sweep,
// so a push always reads exactly like its inbox row.
// Lost walls, new sets, crew sends and bounty payouts span every gym; league weeks follow `leagueGyms`;
// "bounties are up" is the home gym only.
import { DEFAULT_GYM, TierSchema, divisionMeta, gymInfo, holdName, isGymSlug, parseSessionId, pieceName, regionName, sessionId, theIfNamed, type InboxItem, type SocialKind } from '@vekt/shared';
import { weekOf, type Tier } from '@vekt/engine';
import { visibleGradeEvents } from '../feed/milestones';
import { gameOn } from '../game';
import { HIDDEN_NAME, namesSeenBy } from '../names';
import { unitNames } from '../routes/crew';
import { milestoneAuthor } from '../routes/feedReactions';
import { PUT_BACK_SQL, newSetDue } from '../push/newSetDue';
import { NOT_VOID, REPEAT_LIVE } from '../voids';

const DAY_MS = 86_400_000;
/**
 * Bounty items surface at 08:00 gym time (week start, or week close, plus 8 hours), never in the night,
 * so the push sweep doesn't swallow them during quiet hours.
 */
const MORNING_MS = 8 * 3_600_000;

/**
 * An inbox item plus what the push sweep needs: its gym, the lost unit (wall_taken only) and whether someone took it.
 * Social kinds (K9) also carry who did it (`actorId`, for the once-an-hour cap) and where a tap opens (`url`).
 */
export type SourcedItem = InboxItem & { gymSlug: string; wallId: string | null; hasTaker: boolean; tier?: Tier; actorId?: string; url?: string };

export type InboxOptions = {
  since: number;
  now: number;
  /** Titles name any gym other than this one. */
  selectedGym: string;
  /** 'selected': league weeks at `selectedGym` only (the route); 'all': every gym (the push sweep). */
  leagueGyms: 'selected' | 'all';
  limit: number;
  /** Every gym's wall and region names by id. The sweep loads this once for all players; the route leaves it out. */
  unitNames?: Map<string, string>;
  /** Gyms with the game off get no "bounties are up" item. */
  env?: { GAME_OFF_GYMS?: string };
  /** K9: the social kinds to derive. A kind is derived only when its entry is true; absent means not derived. */
  social?: Partial<Record<SocialKind, boolean>>;
};

const ordinal = (n: number) => {
  const r = n % 100;
  if (r >= 11 && r <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
};

export type LostRow = { id: string; unit: string; tier: string; at: number; prev_user_id: string | null; slug: string };
type SetRow = { id: string; wall_id: string; wall: string; slug: string; tz: string; started_at: number; set_date: number | null; ready_at: number | null; put_back: number; climbs: number };
type LeagueRow = { week_start: number; floor: number; result: 'up' | 'stay' | 'down'; final_rank: number | null; slug: string; tz: string };
type SendRow = { id: string; who_id: string; label: string; color: string; at: number; flash: number; wall: string; slug: string };
type PaidRow = { week_start: number; slug: string; xp: number; n: number; wall_id: string; at: number };
type UpRow = { week_start: number; slug: string; n: number };

/** The pieces this player lost, newest first. `takerOnly`: only losses someone took (the feed's raids). */
export async function lostRows(db: D1Database, playerId: string, since: number, limit: number, takerOnly = false): Promise<{ results: LostRow[] }> {
  return db
    .prepare(
      `SELECT e.id, e.unit, e.tier, e.at, e.prev_user_id, g.slug AS slug
       FROM layer_events e JOIN gyms g ON g.id = e.gym_id
       WHERE e.user_id = ? AND e.type = 'lost' AND e.at > ? ${takerOnly ? 'AND e.prev_user_id IS NOT NULL' : ''} ORDER BY e.at DESC LIMIT ?`,
    )
    .bind(playerId, since, limit)
    .all<LostRow>();
}

/** " at Memorial City" for a gym other than the selected one; nothing for the selected gym. */
const atGym = (slug: string, selected: string) => (slug === selected || !isGymSlug(slug) ? '' : ` at ${gymInfo(slug).name}`);

/** Every gym's wall and region names by id. */
export async function allUnitNames(db: D1Database): Promise<Map<string, string>> {
  const { results: gymRows } = await db.prepare('SELECT id FROM gyms').all<{ id: string }>();
  const maps = await Promise.all(gymRows.map((g) => unitNames(db, g.id)));
  return new Map(maps.flatMap((m) => [...m]));
}

/** The names of just these wall and region ids (the ones the rows in hand point at), as unitNames/allUnitNames would give them. */
async function namesOfUnits(db: D1Database, ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const json = JSON.stringify(ids);
  type Row = { id: string; name: string; gym_id: string };
  const [w, r] = await Promise.all([
    db.prepare('SELECT id, name, gym_id FROM walls WHERE id IN (SELECT value FROM json_each(?))').bind(json).all<Row>(),
    db.prepare('SELECT id, name, gym_id FROM regions WHERE id IN (SELECT value FROM json_each(?))').bind(json).all<Row>(),
  ]);
  const shown = (x: Row, convert: typeof pieceName) => [x.id, isGymSlug(x.gym_id) ? convert(x.gym_id, x.name) : x.name] as const;
  return new Map([...r.results.map((x) => shown(x, regionName)), ...w.results.map((x) => shown(x, pieceName))]);
}

// ---------- K9: items from other climbers ----------

/** `?1` = recipient, `?2` = now. The actor is a present player: not the recipient, not deleted, a character or suspended, not blocked either way. */
const actorOk = (actor: string) => `${actor} != ?1 AND ap.deleted_at IS NULL AND ap.is_character = 0
  AND (ap.suspended_until IS NULL OR ap.suspended_until <= ?2)
  AND ${actor} NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?1 UNION SELECT blocker_id FROM blocks WHERE blocked_id = ?1)`;
const BLOCKED_WITH_ME = `SELECT blocked_id FROM blocks WHERE blocker_id = ?1 UNION SELECT blocker_id FROM blocks WHERE blocked_id = ?1`;
/** A comment with any report, or an open hold, notifies nobody. */
const commentOk = (type: 'comment' | 'climb_comment') => `NOT EXISTS (SELECT 1 FROM reports r WHERE r.target_type = '${type}' AND r.target_id = k.id)
  AND NOT EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = '${type}' AND h.target_id = k.id AND h.resolved_at IS NULL)`;
const notPrivate = (owner: string) => `NOT EXISTS (SELECT 1 FROM session_privacy sp WHERE sp.user_id = ${owner} AND sp.gym_slug = k.gym_slug AND sp.day = k.day AND sp.private = 1)`;
/** Every query is bounded by the window (`?3` since, `?2` now) and `?4` limit. */
const WINDOW = 'AND k.created_at > ?3 AND k.created_at <= ?2';

type CommentRow = { id: string; owner_id: string; gym_slug: string; day: string; author_id: string; at: number };
type ClimbReplyRow = { id: string; climb_id: string; author_id: string; at: number; grade_label: string; hold_color: string; wall: string; slug: string };
type RespectRow = { target_type: 'session' | 'milestone'; target_id: string; user_id: string; at: number };
type FollowRow = { follower_id: string; at: number };
type GradeRow = Awaited<ReturnType<typeof visibleGradeEvents>>[number];
type SocialRaw = { comments: CommentRow[]; sessionReplies: CommentRow[]; climbReplies: ClimbReplyRow[]; respects: RespectRow[]; follows: FollowRow[]; grades: GradeRow[] };
const NO_SOCIAL: SocialRaw = { comments: [], sessionReplies: [], climbReplies: [], respects: [], follows: [], grades: [] };

/** The five statements (one batch) plus, with a friend and the switch on, the grade path. Nothing runs for a kind that is off. */
async function socialRaw(db: D1Database, playerId: string, opts: InboxOptions): Promise<SocialRaw> {
  const on = opts.social ?? {};
  const { since, now, limit } = opts;
  const args = [playerId, now, since, limit];
  const stmts: { key: Exclude<keyof SocialRaw, 'grades'>; sql: string }[] = [];
  if (on.comment) {
    stmts.push({
      key: 'comments',
      sql: `SELECT k.id, k.owner_id, k.gym_slug, k.day, k.author_id, k.created_at AS at
        FROM session_comments k JOIN players ap ON ap.id = k.author_id
        WHERE k.owner_id = ?1 ${WINDOW} AND ${actorOk('k.author_id')} AND ${notPrivate('k.owner_id')} AND ${commentOk('comment')}
        ORDER BY k.created_at DESC LIMIT ?4`,
    });
  }
  if (on.reply) {
    stmts.push({
      key: 'sessionReplies',
      sql: `SELECT DISTINCT k.id, k.owner_id, k.gym_slug, k.day, k.author_id, k.created_at AS at
        FROM session_comments mine
        JOIN session_comments k ON k.owner_id = mine.owner_id AND k.gym_slug = mine.gym_slug AND k.day = mine.day AND k.created_at > mine.created_at
        JOIN players ap ON ap.id = k.author_id
        JOIN players op ON op.id = k.owner_id
        WHERE mine.author_id = ?1 AND mine.owner_id != ?1 ${WINDOW} AND ${actorOk('k.author_id')}
          -- The owner as the session page treats them (personVisible): present, and a hidden or held name or a private account
          -- only to my crew and follows.
          AND op.deleted_at IS NULL AND op.is_character = 0
          AND ((op.show_name = 1 AND op.private_account = 0 AND NOT EXISTS (SELECT 1 FROM moderation_holds oh WHERE oh.target_type = 'player' AND oh.target_id = op.id AND oh.resolved_at IS NULL))
               OR op.id IN (SELECT followee_id FROM follows WHERE follower_id = ?1)
               OR op.id IN (SELECT m.user_id FROM crew_members m JOIN crew_members me ON me.crew_id = m.crew_id WHERE me.user_id = ?1))
          AND k.owner_id NOT IN (${BLOCKED_WITH_ME}) AND ${notPrivate('k.owner_id')} AND ${commentOk('comment')}
        ORDER BY k.created_at DESC LIMIT ?4`,
    });
    stmts.push({
      key: 'climbReplies',
      sql: `SELECT DISTINCT k.id, k.climb_id, k.author_id, k.created_at AS at, c.grade_label, c.hold_color, w.name AS wall, g.slug AS slug
        FROM climb_comments mine
        JOIN climb_comments k ON k.climb_id = mine.climb_id AND k.created_at > mine.created_at
        JOIN climbs c ON c.id = k.climb_id JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id JOIN gyms g ON g.id = w.gym_id
        JOIN players ap ON ap.id = k.author_id
        WHERE mine.author_id = ?1 AND mine.deleted_at IS NULL AND mine.parent_id IS NULL AND k.deleted_at IS NULL AND k.parent_id IS NULL
          ${WINDOW} AND ${actorOk('k.author_id')} AND ${commentOk('climb_comment')}
        ORDER BY k.created_at DESC LIMIT ?4`,
    });
  }
  if (on.respect) {
    // A range on reactions_target_idx, never LIKE: ids hold `_` and `:`. A longer id that starts with ours is dropped by the parse below.
    stmts.push({
      key: 'respects',
      sql: `SELECT k.target_type, k.target_id, k.user_id, k.created_at AS at
        FROM reactions k JOIN players ap ON ap.id = k.user_id
        WHERE k.kind = 'RESPECT' AND k.target_type IN ('session', 'milestone') AND k.target_id > ?1 || ':' AND k.target_id < ?1 || ';'
          ${WINDOW} AND ${actorOk('k.user_id')}
          -- Reactions on a private session show to nobody, its owner included.
          AND (k.target_type != 'session' OR NOT EXISTS (SELECT 1 FROM session_privacy sp WHERE sp.private = 1 AND sp.user_id = ?1 AND ?1 || ':' || sp.gym_slug || ':' || sp.day = k.target_id))
        ORDER BY k.created_at DESC LIMIT ?4`,
    });
  }
  if (on.follow) {
    stmts.push({
      key: 'follows',
      sql: `SELECT k.follower_id, k.created_at AS at FROM follows k JOIN players ap ON ap.id = k.follower_id
        WHERE k.followee_id = ?1 ${WINDOW} AND ${actorOk('k.follower_id')} ORDER BY k.created_at DESC LIMIT ?4`,
    });
  }
  const out: SocialRaw = { ...NO_SOCIAL };
  const [results, grades] = await Promise.all([
    stmts.length > 0 ? db.batch(stmts.map((q) => db.prepare(q.sql).bind(...args))) : Promise.resolve([]),
    on.friend_grade ? friendGrades(db, playerId, opts) : Promise.resolve([] as GradeRow[]),
  ]);
  stmts.forEach((q, n) => {
    (out as Record<string, unknown>)[q.key] = results[n]!.results;
  });
  out.grades = grades;
  return out;
}

/** The new-grade milestones of the players I follow (those that pass the actor rules), as the feed would show them. */
async function friendGrades(db: D1Database, playerId: string, opts: InboxOptions): Promise<GradeRow[]> {
  const { results } = await db
    .prepare(`SELECT k.followee_id AS id FROM follows k JOIN players ap ON ap.id = k.followee_id WHERE k.follower_id = ?1 AND ${actorOk('k.followee_id')}`)
    .bind(playerId, opts.now)
    .all<{ id: string }>();
  if (results.length === 0) return [];
  const events = await visibleGradeEvents(db, playerId, results.map((r) => r.id), { since: opts.since, now: opts.now });
  return events.sort((a, b) => b.at - a.at).slice(0, opts.limit);
}

/** Every player a social title names: the actors, and the owners of sessions a reply is in. */
const socialNameIds = (raw: SocialRaw): string[] => [
  ...raw.comments.map((r) => r.author_id),
  ...raw.sessionReplies.flatMap((r) => [r.author_id, r.owner_id]),
  ...raw.climbReplies.map((r) => r.author_id),
  ...raw.respects.map((r) => r.user_id),
  ...raw.follows.map((r) => r.follower_id),
  ...raw.grades.map((r) => r.userId),
];

const sessionUrl = (owner: string, gym: string, day: string) => `/session/${encodeURIComponent(sessionId(owner, gym as Parameters<typeof sessionId>[1], day))}`;

/** Titles name who and where, never what was said. */
function socialItems(raw: SocialRaw, playerId: string, selectedGym: string, names: Map<string, string>): SourcedItem[] {
  const plain = { wallId: null, hasTaker: false, detail: null };
  const comments = raw.comments.filter((r) => isGymSlug(r.gym_slug)).map((r): SourcedItem => ({
    ...plain,
    id: `comment:${r.id}`,
    kind: 'comment',
    at: r.at,
    title: `${names.get(r.author_id)} commented on your session${atGym(r.gym_slug, selectedGym)}`,
    gymSlug: r.gym_slug,
    url: sessionUrl(r.owner_id, r.gym_slug, r.day),
    actorId: r.author_id,
  }));
  const sessionReplies = raw.sessionReplies.filter((r) => isGymSlug(r.gym_slug)).map((r): SourcedItem => ({
    ...plain,
    id: `reply:s:${r.id}`,
    kind: 'reply',
    at: r.at,
    title: `${names.get(r.author_id)} also commented on ${r.owner_id === r.author_id ? 'their' : `${names.get(r.owner_id)}'s`} session${atGym(r.gym_slug, selectedGym)}`,
    gymSlug: r.gym_slug,
    url: sessionUrl(r.owner_id, r.gym_slug, r.day),
    actorId: r.author_id,
  }));
  const climbReplies = raw.climbReplies.map((r): SourcedItem => {
    const what = [r.grade_label, holdName(r.hold_color)].filter(Boolean).join(' ') || 'a climb';
    return {
      ...plain,
      id: `reply:c:${r.id}`,
      kind: 'reply',
      at: r.at,
      title: `${names.get(r.author_id)} also commented on ${what} on ${theIfNamed(isGymSlug(r.slug) ? pieceName(r.slug, r.wall) : r.wall)}${atGym(r.slug, selectedGym)}`,
      gymSlug: r.slug,
      url: `/climb/${encodeURIComponent(r.climb_id)}`,
      actorId: r.author_id,
    };
  });
  const respects = raw.respects.flatMap((r): SourcedItem[] => {
    const session = r.target_type === 'session' ? parseSessionId(r.target_id) : null;
    const mine = r.target_type === 'session' ? session?.userId === playerId : milestoneAuthor(r.target_id) === playerId;
    if (!mine) return [];
    return [{
      ...plain,
      id: `respect:${r.target_type}:${r.target_id}:${r.user_id}`,
      kind: 'respect',
      at: r.at,
      title: `${names.get(r.user_id)} gave you Respect`,
      gymSlug: session?.gym ?? selectedGym,
      url: session ? sessionUrl(session.userId, session.gym, session.day) : '/feed',
      actorId: r.user_id,
    }];
  });
  const follows = raw.follows.map((r): SourcedItem => ({
    ...plain,
    id: `follow:${r.follower_id}`,
    kind: 'follow',
    at: r.at,
    title: `${names.get(r.follower_id)} followed you`,
    gymSlug: selectedGym,
    url: names.get(r.follower_id) === HIDDEN_NAME ? '/feed' : `/climber/${encodeURIComponent(r.follower_id)}`,
    actorId: r.follower_id,
  }));
  const grades = raw.grades.map((r): SourcedItem => ({
    ...plain,
    id: `grade:${r.id}`,
    kind: 'friend_grade',
    at: r.at,
    title: `${names.get(r.userId)} sent ${r.value} for the first time`,
    detail: r.detail,
    gymSlug: r.slug,
    url: r.session ? `/session/${encodeURIComponent(r.session)}` : '/feed',
    actorId: r.userId,
  }));
  return [...comments, ...sessionReplies, ...climbReplies, ...respects, ...follows, ...grades];
}

/** Newest first, at most `limit`. */
export async function inboxItems(db: D1Database, playerId: string, opts: InboxOptions): Promise<SourcedItem[]> {
  const { since, now, selectedGym, leagueGyms, limit } = opts;

  const [lost, sets, league, sends, paid, up, socialData] = await Promise.all([
    lostRows(db, playerId, since, limit),
    // New sets: only walls whose push time (newSetDue) has come. `since` is widened by a day because a set that
    // started just before it can fall due inside the window.
    db
      .prepare(
        `SELECT s.id, w.id AS wall_id, w.name AS wall, g.slug AS slug, g.timezone AS tz, s.started_at,
           ss.set_date, r.ready_at, ${PUT_BACK_SQL} AS put_back,
           (SELECT count(*) FROM climbs c WHERE c.set_id = s.id AND c.removed_at IS NULL) AS climbs
         FROM sets s JOIN walls w ON w.id = s.wall_id JOIN gyms g ON g.id = w.gym_id
         LEFT JOIN setter_sets ss ON ss.live_set_id = s.id AND ss.status = 'current'
         LEFT JOIN new_set_ready r ON r.set_id = s.id
         WHERE w.gym_id IN (SELECT gym_id FROM ascents WHERE user_id = ?1
                            UNION SELECT id FROM gyms WHERE slug = COALESCE((SELECT home_gym_id FROM players WHERE id = ?1), ?2)
                            UNION SELECT g2.id FROM gym_follows gf JOIN gyms g2 ON g2.slug = gf.gym_slug WHERE gf.user_id = ?1)
           AND s.ended_at IS NULL AND s.status != 'archived' AND s.started_at > ?3 AND s.started_at <= ?4
           AND EXISTS (SELECT 1 FROM climbs c WHERE c.set_id = s.id AND c.removed_at IS NULL)
         ORDER BY s.started_at DESC LIMIT ?5`,
      )
      .bind(playerId, DEFAULT_GYM, since - DAY_MS, now, limit)
      .all<SetRow>(),
    // A week row closes 7 days after it starts; only rows closed inside the window count.
    db
      .prepare(
        `SELECT lm.week_start, lm.floor, lm.result, lm.final_rank, g.slug AS slug, g.timezone AS tz
         FROM league_members lm JOIN gyms g ON g.id = lm.gym_id
         WHERE (?1 = 'all' OR g.slug = ?2) AND lm.user_id = ?3 AND lm.result IS NOT NULL AND lm.week_start + ?4 > ?5
         ORDER BY lm.week_start DESC LIMIT ?6`,
      )
      .bind(leagueGyms, selectedGym, playerId, 7 * DAY_MS, since, limit)
      .all<LeagueRow>(),
    db
      .prepare(
        `SELECT a.id, m.user_id AS who_id, c.grade_label AS label, c.hold_color AS color, a.logged_at AS at,
                a.is_flash AS flash, w.name AS wall, g.slug AS slug
         FROM crew_members mine
         JOIN crew_members m ON m.crew_id = mine.crew_id AND m.user_id != mine.user_id
         JOIN players p ON p.id = m.user_id
         JOIN ascents a ON a.user_id = m.user_id
         JOIN climbs c ON c.id = a.climb_id JOIN walls w ON w.id = a.wall_id JOIN gyms g ON g.id = a.gym_id
         WHERE mine.user_id = ?1 AND (a.is_repeat = 0 OR ${REPEAT_LIVE}) AND (a.counts_for_territory = 1 OR a.reason = 'game_off') AND ${NOT_VOID}
           AND (a.hold_until IS NULL OR a.hold_until <= ?2) AND a.logged_at > ?3 AND a.logged_at <= ?2
           -- A crewmate either one blocked stays in the crew, but their sends leave this inbox.
           AND m.user_id NOT IN (SELECT blocked_id FROM blocks WHERE blocker_id = ?1 UNION SELECT blocker_id FROM blocks WHERE blocked_id = ?1)
         ORDER BY a.logged_at DESC LIMIT ?4`,
      )
      .bind(playerId, now, since, limit)
      .all<SendRow>(),
    // Hold bounties paid at a week's close (ledger id bounty:<bounty>:<player>), one row per gym and week.
    // Climb claims are left out: the tick moment already showed them.
    db
      .prepare(
        `SELECT b.week_start, g.slug AS slug, sum(x.xp) AS xp, count(*) AS n, max(b.wall_id) AS wall_id, max(x.created_at) + 1 + ?1 AS at
         FROM xp_ledger x JOIN bounties b ON b.id = x.ref_id JOIN gyms g ON g.id = b.gym_id
         WHERE x.user_id = ?2 AND x.kind = 'bounty' AND b.kind = 'hold' AND x.id = 'bounty:' || b.id || ':' || x.user_id
         GROUP BY b.gym_id, b.week_start HAVING at > ?3 AND at <= ?4 ORDER BY at DESC LIMIT ?5`,
      )
      .bind(MORNING_MS, playerId, since, now, limit)
      .all<PaidRow>(),
    // This week's live bounties in the player's own band at their home gym: a count, never an amount.
    db
      .prepare(
        `SELECT b.week_start, g.slug AS slug, count(*) AS n
         FROM bounties b JOIN gyms g ON g.id = b.gym_id
         JOIN player_tiers t ON t.gym_id = b.gym_id AND t.user_id = ?1 AND t.tier = b.tier
         WHERE g.slug = COALESCE((SELECT home_gym_id FROM players WHERE id = ?1), ?2) AND b.void_at IS NULL
           AND b.week_start + ?3 > ?4 AND b.week_start + ?3 <= ?5
         GROUP BY b.gym_id, b.week_start`,
      )
      .bind(playerId, DEFAULT_GYM, MORNING_MS, Math.max(since, now - 7 * DAY_MS), now)
      .all<UpRow>(),
    socialRaw(db, playerId, opts),
  ]);

  // Only the walls and regions the rows above name, unless the caller loaded every name once (the push sweep).
  const units = opts.unitNames ?? (await namesOfUnits(db, [...lost.results.map((r) => r.unit), ...paid.results.map((r) => r.wall_id)]));

  // Crewmates' sends and takes read their real name even when private; strangers read as in public.
  const names = await namesSeenBy(db, playerId, [
    ...lost.results.flatMap((r) => (r.prev_user_id ? [r.prev_user_id] : [])),
    ...sends.results.map((r) => r.who_id),
    ...socialNameIds(socialData),
  ]);
  const plain = { wallId: null, hasTaker: false };
  // Sets and sends carry the stored wall name; climbers read Plastic's "Zone 15" as "Comp Wall 15".
  for (const r of [...sets.results, ...sends.results]) if (isGymSlug(r.slug)) r.wall = pieceName(r.slug, r.wall);
  const dueSets = sets.results.flatMap((r) => {
    const due = newSetDue({ startedAt: r.started_at, setDate: r.set_date, readyAt: r.ready_at, timeZone: r.tz, putBack: r.put_back === 1 });
    return due && due.due > since && due.due <= now ? [{ ...r, ...due }] : [];
  });
  const items: SourcedItem[] = [
    ...lost.results.flatMap((r): SourcedItem[] => {
      const wall = units.get(r.unit);
      const tier = TierSchema.safeParse(r.tier);
      if (!wall) return [];
      return [{
        id: `lost:${r.id}`,
        kind: 'wall_taken',
        at: r.at,
        title: `${r.prev_user_id ? `${names.get(r.prev_user_id)} took ${theIfNamed(wall)}` : `You lost ${theIfNamed(wall)}`}${atGym(r.slug, selectedGym)}`,
        detail: null,
        wall,
        gymSlug: r.slug,
        wallId: r.unit,
        hasTaker: r.prev_user_id != null,
        ...(tier.success ? { tier: tier.data } : {}),
      }];
    }),
    ...dueSets.map((r): SourcedItem => ({
      id: `newset:${r.wall_id}:${r.day}`,
      kind: 'new_set',
      at: r.due,
      title: `New set on ${theIfNamed(r.wall)}${isGymSlug(r.slug) ? ` at ${gymInfo(r.slug).name}` : ''}`,
      detail: `${r.climbs} ${r.climbs === 1 ? 'climb' : 'climbs'}`,
      wall: r.wall,
      gymSlug: r.slug,
      wallId: r.wall_id,
      hasTaker: false,
    })),
    ...league.results.map((r): SourcedItem => {
      const to = divisionMeta(r.floor + (r.result === 'up' ? 1 : r.result === 'down' ? -1 : 0)).name;
      return {
        id: `league:${r.week_start}`,
        kind: 'league_week',
        at: weekOf(r.week_start, r.tz).endsAt, // not always 7 days on: clock changes, and the one bridge week
        title: `${r.final_rank ? `Week ended: you finished ${ordinal(r.final_rank)}` : 'Week ended'}${atGym(r.slug, selectedGym)}`,
        detail: r.result === 'up' ? `Promoted to ${to}` : r.result === 'down' ? `Moved down to ${to}` : `Stayed in ${to}`,
        gymSlug: r.slug,
        ...plain,
      };
    }),
    ...sends.results.map((r): SourcedItem => {
      const what = [r.label, holdName(r.color)].filter(Boolean).join(' ');
      return {
        id: `send:${r.id}`,
        kind: 'crew_send',
        at: r.at,
        title: `${names.get(r.who_id)} ${r.flash ? 'flashed' : 'sent'} ${what} on ${theIfNamed(r.wall)}${atGym(r.slug, selectedGym)}`,
        detail: null,
        wall: r.wall,
        gymSlug: r.slug,
        ...plain,
      };
    }),
    ...paid.results.map((r): SourcedItem => {
      const wall = r.n === 1 ? units.get(r.wall_id) : undefined;
      return {
        id: `bountypaid:${r.slug}:${r.week_start}`,
        kind: 'bounty_paid',
        at: r.at,
        title: `You held ${wall ? theIfNamed(wall) : `${r.n} bounty ${r.n === 1 ? 'wall' : 'walls'}`} to the week's end${atGym(r.slug, selectedGym)}`,
        detail: `Bounties +${r.xp}`,
        ...(wall ? { wall } : {}),
        gymSlug: r.slug,
        ...plain,
      };
    }),
    ...up.results.filter((r) => gameOn(opts.env ?? {}, r.slug)).map((r): SourcedItem => ({
      id: `bounties:${r.slug}:${r.week_start}`,
      kind: 'bounties_up',
      at: r.week_start + MORNING_MS,
      title: `${r.n} ${r.n === 1 ? 'bounty' : 'bounties'} on the map this week${atGym(r.slug, selectedGym)}`,
      detail: null,
      gymSlug: r.slug,
      ...plain,
    })),
    ...socialItems(socialData, playerId, selectedGym, names),
  ];
  return items.sort((a, b) => b.at - a.at).slice(0, limit);
}
