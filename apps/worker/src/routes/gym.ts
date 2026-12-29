// Public gym geometry and climbs (spec §4.4 MAP, §8.3). Read-only; no user data.
import { Hono } from 'hono';
import { buildIsoPrism, isoProject, joinSeams, type IsoWall, type Pt } from '@vekt/geometry';
import { SCOUT_CAP, GymSlugSchema, type GymPopularity, type CrewTonight, type FriendsTonight, PadsSchema, gradeLabelOf, type WallKind, type ClimbScoutDTO, type GymClimb, type Bounty, type GymPayload, type GymState, type GymWall, type Pads } from '@vekt/shared';
import { requirePlayer } from '../auth';
import { blockedWith } from '../blocks';
import { crewOf } from '../feed/audience';
import { inChunks, marks } from '../names';
import { weekOf, type Handicap } from '@vekt/engine';
import { gameOn } from '../game';
import type { Env } from '../index';
import { topCrews } from './crew';
import { validFloorLines, validParts, validZone } from '../db/snapshot';
import { hiddenGradeSets, wallsBeingSet } from '../setter/climberView';
import { gymNoonMs, localDay } from '../visits';
import { REAL_SEND, viewerId } from './climb';
import { keepGymMap, readGymMap } from '../gymMapCache';

/** Wall height in plan units; matches the height the iso pins were built at (seed). */
export const WALL_HEIGHT = 40;

type GymRow = { id: string; slug: string; name: string; timezone: string; config_json: string; floor_lines_json?: string | null; pads_json?: string | null };
type WallRow = {
  id: string;
  name: string;
  region_id: string | null;
  polyline_json: string;
  label_at_json: string | null;
  zone_json: string | null;
  parts_json: string | null;
  iso_geometry_json: string;
  set_id: string | null;
  status: 'fresh' | 'turf' | null;
  started_at: number | null;
  fresh_progress: number | null;
  fresh_target: number | null;
};
type ClimbRow = {
  id: string;
  wall_id: string;
  set_id: string;
  grade_label: string;
  grade_numeric: number | null;
  hold_color: string;
  hold_color2: string | null;
  spatial_index: number;
  is_feature: number;
  fa_name: string | null;
  fa_user_id: string | null;
  fa_held: number;
  pin_x: number;
  pin_y: number;
  scouts: number;
  consensus_grade: number | null;
  consensus_styles_json: string | null;
  set_at: number | null;
  style_tags_json: string | null;
  scout_locked_at: number | null;
  set_started_at: number;
  wall_kind: string;
};

export const gymBySlug = (db: D1Database, slug: string) =>
  db.prepare('SELECT id, slug, name, timezone, config_json, floor_lines_json, pads_json FROM gyms WHERE slug = ?').bind(slug).first<GymRow>();

// The wall's current set is its newest non-archived one; none means the wall is stripped.
const WALLS_SQL = `
  SELECT w.id, w.name, w.region_id, w.polyline_json, w.label_at_json, w.zone_json, w.parts_json, w.iso_geometry_json,
         s.id AS set_id, s.status, s.started_at, s.fresh_progress, s.fresh_target
  FROM walls w
  LEFT JOIN sets s ON s.id = (
    SELECT id FROM sets WHERE wall_id = w.id AND status != 'archived' ORDER BY started_at DESC, id DESC LIMIT 1)
  WHERE w.gym_id = ?
  ORDER BY w.display_order`;

/** Anything but a rope wall counts as a boulder wall, as in the setter app. */
const kindOf = (k: string): WallKind => (k === 'rope' ? 'rope' : 'boulder');

const CLIMBS_SQL = `
  SELECT c.id, s.wall_id, c.set_id, c.grade_label, c.grade_numeric, c.hold_color, c.hold_color2,
         c.spatial_index, c.is_feature, c.pin_x, c.pin_y,
         -- A held FA name reads as no name until the owner reviews it, except to its namer, who is never told (forViewer).
         c.fa_name, c.fa_user_id,
         EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'fa' AND h.target_id = c.id AND h.resolved_at IS NULL) AS fa_held,
         (SELECT count(*) FROM climb_scouts cs WHERE cs.climb_id = c.id) AS scouts,
         c.consensus_grade, c.consensus_styles_json, c.set_at, c.style_tags_json, c.scout_locked_at, s.started_at AS set_started_at,
         -- The wall's kind as the setter app has it (ropes.ts): a hidden grade follows the boulder or the rope setting.
         coalesce(sw.kind, w.kind) AS wall_kind
  FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id LEFT JOIN setter_walls sw ON sw.wall_id = w.id
  WHERE w.gym_id = ? AND s.status != 'archived' AND c.removed_at IS NULL
  ORDER BY s.wall_id, c.spatial_index`;

/** The slice of the gym config the client uses. Anti-abuse thresholds stay server-side. */
function publicConfig(configJson: string): GymPayload['gym']['config'] {
  const cfg = JSON.parse(configJson) as { tierBands: GymPayload['gym']['config']['tierBands']; points: { atTier: number }; handicap?: Handicap | null };
  return { tierBands: cfg.tierBands, atTierPoints: cfg.points.atTier, ...(cfg.handicap && { handicap: cfg.handicap }) };
}

function parseZone(w: WallRow, slug: string): Pt[] | null {
  if (!w.zone_json) return null;
  try {
    return validZone(JSON.parse(w.zone_json));
  } catch {
    console.warn(`gym ${slug}: wall ${w.id} has unreadable zone_json, ignoring`);
    return null;
  }
}

function parseParts(w: WallRow, slug: string): GymWall['parts'] {
  if (!w.parts_json) return null;
  try {
    return validParts(JSON.parse(w.parts_json));
  } catch {
    console.warn(`gym ${slug}: wall ${w.id} has unreadable parts_json, ignoring`);
    return null;
  }
}

/**
 * Each climb's pin is where Plastic places it on the gym map (pin_x, pin_y), never snapped to the wall, so the map
 * keeps Plastic's arrangement. Built from the live climbs on every read: pins[i] is the wall's climb i in
 * spatial_index order, as the map pairs them, and a synced climb has its pin at once. Encoded at half height.
 */
function livePins(iso: IsoWall, climbs: ClimbRow[]): IsoWall {
  const pins = climbs.map((c): Pt => {
    const [sx, sy] = isoProject([c.pin_x, c.pin_y, WALL_HEIGHT / 2]);
    return [Math.round(sx * 10) / 10 + 0, Math.round(sy * 10) / 10 + 0];
  });
  return { ...iso, pins };
}

function parseFloorLines(gym: GymRow): Pt[][] {
  if (!gym.floor_lines_json) return [];
  try {
    return validFloorLines(JSON.parse(gym.floor_lines_json)) ?? [];
  } catch {
    console.warn(`gym ${gym.slug}: unreadable floor_lines_json, ignoring`);
    return [];
  }
}

function parsePads(gym: GymRow): Pads | undefined {
  if (!gym.pads_json) return undefined;
  try {
    const pads = PadsSchema.safeParse(JSON.parse(gym.pads_json));
    if (pads.success) return pads.data;
  } catch {
    // falls through to the warning below
  }
  console.warn(`gym ${gym.slug}: unreadable pads_json, ignoring`);
  return undefined;
}

/** What this climber has done on the gym's climbs: which they scouted and which they have a counting send on. */
async function viewerScouting(db: D1Database, gymId: string, userId: string, now: number) {
  const [scouted, sent] = await Promise.all([
    db
      .prepare('SELECT cs.climb_id FROM climb_scouts cs JOIN ascents a ON a.id = cs.ascent_id WHERE cs.user_id = ? AND a.gym_id = ?')
      .bind(userId, gymId)
      .all<{ climb_id: string }>(),
    db
      .prepare(
        `SELECT DISTINCT climb_id FROM ascents
         WHERE user_id = ? AND gym_id = ? AND counts_for_territory = 1 AND (hold_until IS NULL OR hold_until <= ?)`,
      )
      .bind(userId, gymId, now)
      .all<{ climb_id: string }>(),
  ]);
  return { scouted: new Set(scouted.results.map((r) => r.climb_id)), sent: new Set(sent.results.map((r) => r.climb_id)) };
}

type BountyRow = {
  id: string; tier: Bounty['tier']; kind: Bounty['kind']; wall_id: string; climb_id: string | null;
  sealed: number; reward_xp: number; share_xp: number;
};

/**
 * This week's live bounties. A sealed amount is sent only to a viewer with a ledger row for it, never because
 * someone else claimed it. Hold bounties pay a flat reward under a per-player id, so a payout row reads as 'full'.
 * Only the full-claim rows and the viewer's own rows are read, so nobody else's payouts reach the payload.
 */
async function loadBounties(db: D1Database, gym: GymRow, viewerId: string | null, now: number): Promise<Bounty[]> {
  const gymId = gym.id;
  const week = weekOf(now, gym.timezone).start;
  const [rows, ledger] = await Promise.all([
    db
      .prepare(
        `SELECT id, tier, kind, wall_id, climb_id, sealed, reward_xp, share_xp FROM bounties
         WHERE gym_id = ? AND week_start = ? AND void_at IS NULL ORDER BY tier, slot`,
      )
      .bind(gymId, week)
      .all<BountyRow>(),
    db
      .prepare(
        // `+gym_id`: look rows up by this week's bounty ids (xp_ledger_ref_idx), not by walking the gym's whole ledger.
        `SELECT id, ref_id, user_id FROM xp_ledger
         WHERE +gym_id = ?1 AND kind = 'bounty' AND (id = 'bounty:' || ref_id OR user_id = ?2)
           AND ref_id IN (SELECT id FROM bounties WHERE gym_id = ?1 AND week_start = ?3)`,
      )
      .bind(gymId, viewerId, week)
      .all<{ id: string; ref_id: string; user_id: string }>(),
  ]);
  const fullTaken = new Set(ledger.results.filter((r) => r.id === `bounty:${r.ref_id}`).map((r) => r.ref_id));
  const mine = new Map(ledger.results.filter((r) => r.user_id === viewerId).map((r) => [r.ref_id, r.id]));
  return rows.results.map((b) => {
    const myRow = mine.get(b.id);
    const youClaimed = !myRow ? null : b.kind === 'hold' || myRow === `bounty:${b.id}` ? 'full' : 'share';
    return {
      id: b.id,
      tier: b.tier,
      kind: b.kind,
      wallId: b.wall_id,
      climbId: b.climb_id,
      sealed: b.sealed === 1,
      rewardXp: b.sealed === 1 && !myRow ? null : b.reward_xp,
      shareXp: b.share_xp,
      fullTaken: fullTaken.has(b.id),
      youClaimed,
    };
  });
}

/** A JSON array's strings; unreadable JSON reads as none. */
function strings(json: string | null): string[] {
  try {
    const v: unknown = JSON.parse(json ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

type Scouting = Awaited<ReturnType<typeof viewerScouting>>;

/** A climb's scout state as a signed-out viewer sees it; viewerScout fills in a signed-in one's own part. */
function scoutOf(c: ClimbRow): ClimbScoutDTO {
  const locked = c.scout_locked_at !== null;
  return {
    scouts: c.scouts,
    cap: SCOUT_CAP,
    lockedAt: c.scout_locked_at,
    consensusGrade: c.consensus_grade,
    consensusStyles: locked ? strings(c.consensus_styles_json) : [],
    youScouted: false,
    canScout: false,
  };
}

function viewerScout(s: ClimbScoutDTO, climbId: string, viewer: Scouting): ClimbScoutDTO {
  const youScouted = viewer.scouted.has(climbId);
  return { ...s, youScouted, canScout: s.lockedAt === null && !youScouted && s.scouts < SCOUT_CAP && viewer.sent.has(climbId) };
}

type Geometry = { joined: Pt[][]; prisms: ReturnType<typeof buildIsoPrism>[] };
/** Built geometry by the walls' ids and outlines in map order. Walls rarely move, so most map opens reuse it. */
const geometryMemo = new Map<string, Geometry>();

/** Each wall's outline with its seams joined, and its prism, worked out once per set of outlines in this isolate. */
function wallGeometry(rows: { w: WallRow; polyline: Pt[] }[]): Geometry {
  // The whole ordered set is the key: a wall's joined outline depends on the walls it touches.
  const key = JSON.stringify(rows.map(({ w }) => [w.id, w.polyline_json]));
  const hit = geometryMemo.get(key);
  if (hit) return hit;
  // Touching walls meet flush instead of stepping where their outlines miss by a few tenths.
  const joined = joinSeams(rows.map((r) => r.polyline));
  const built = { joined, prisms: joined.map((p) => buildIsoPrism(p, WALL_HEIGHT)) };
  if (geometryMemo.size >= 8) geometryMemo.delete(geometryMemo.keys().next().value!);
  geometryMemo.set(key, built);
  return built;
}

/**
 * The map as a signed-out viewer sees it (no bounties), plus each held FA name with its namer, to show that one
 * person (forViewer). The same for everyone, so it may be cached; `held` never leaves the server.
 */
type SharedGym = { payload: Omit<GymPayload, 'bounties'>; held: { climbId: string; userId: string; name: string }[] };

async function loadSharedGym(db: D1Database, gym: GymRow, env: { GAME_OFF_GYMS?: string }, now: number): Promise<SharedGym> {
  const [wallRows, climbRows, gradeHidden, beingSet] = await Promise.all([
    db.prepare(WALLS_SQL).bind(gym.id).all<WallRow>(),
    db.prepare(CLIMBS_SQL).bind(gym.id).all<ClimbRow>(),
    // A gym may hide grades on new sets (setter app, "What climbers see"): such a climb reads as ungraded.
    hiddenGradeSets(db, gym.id, now),
    wallsBeingSet(db, gym.id, now),
  ]);
  const rows = wallRows.results.flatMap((w) => {
    const polyline = JSON.parse(w.polyline_json) as Pt[];
    if (!Array.isArray(polyline) || polyline.length < 2) {
      // One bad outline must not take the whole map down.
      console.warn(`gym ${gym.slug}: skipping wall ${w.id}, polyline has ${polyline?.length ?? 0} points`);
      return [];
    }
    return [{ w, polyline }];
  });
  const { joined, prisms } = wallGeometry(rows);
  const walls: GymWall[] = [];
  for (const [k, { w }] of rows.entries()) {
    const polyline = joined[k]!;
    const parts = parseParts(w, gym.slug);
    const iso = JSON.parse(w.iso_geometry_json) as IsoWall;
    walls.push({
      id: w.id,
      name: w.name,
      regionId: w.region_id,
      polyline,
      labelAt: w.label_at_json ? (JSON.parse(w.label_at_json) as Pt) : null,
      zone: parseZone(w, gym.slug),
      parts,
      iso: livePins(iso, climbRows.results.filter((c) => c.wall_id === w.id)),
      prism: prisms[k]!,
      setId: w.set_id,
      setStatus: w.status ?? 'stripped',
      setStartedAt: w.started_at,
      freshProgress: w.fresh_progress ?? 0,
      freshTarget: w.fresh_target,
      // A wall with nothing up reads as stripped instead.
      ...(w.set_id && beingSet.has(w.id) ? { beingSet: true } : {}),
    });
  }
  const kept = new Set(walls.map((w) => w.id));
  const live = climbRows.results.filter((c) => kept.has(c.wall_id));
  const payload: SharedGym['payload'] = {
    gym: { slug: gym.slug, name: gym.name, game: gameOn(env, gym.slug), config: publicConfig(gym.config_json), floorLines: parseFloorLines(gym), pads: parsePads(gym) },
    walls,
    climbs: live
      .map(
        (c): GymClimb => ({
          id: c.id,
          wallId: c.wall_id,
          setId: c.set_id,
          ...(gradeHidden?.(c.set_started_at, kindOf(c.wall_kind))
            ? { grade: gradeLabelOf(null, kindOf(c.wall_kind)), gradeNumeric: null }
            : { grade: c.grade_label, gradeNumeric: c.grade_numeric }),
          holdColor: c.hold_color,
          holdColor2: c.hold_color2,
          spatialIndex: c.spatial_index,
          isFeature: c.is_feature === 1,
          faName: c.fa_held ? null : c.fa_name,
          setAt: c.set_at ?? c.set_started_at,
          // The crowd's styles stay hidden until the scout locks, as in scoutOf.
          tags: [...new Set([...strings(c.style_tags_json), ...(c.scout_locked_at !== null ? strings(c.consensus_styles_json) : [])])],
          scout: scoutOf(c),
        }),
      ),
  };
  const held = live.flatMap((c) => (c.fa_held && c.fa_user_id && c.fa_name ? [{ climbId: c.id, userId: c.fa_user_id, name: c.fa_name }] : []));
  return { payload, held };
}

/** One viewer's map: the shared part with their held FA name, their scouting and this week's bounties as they see them. */
async function forViewer(db: D1Database, gym: GymRow, shared: SharedGym, viewerId: string | null, env: { GAME_OFF_GYMS?: string }, now: number): Promise<GymPayload> {
  const [viewer, bounties] = await Promise.all([
    viewerId ? viewerScouting(db, gym.id, viewerId, now) : null,
    loadBounties(db, gym, viewerId, now).catch((err) => {
      console.error(`bounties unreadable for gym ${gym.id}`, err); // serve the map without them (migration 0018 not applied?)
      return [] as Bounty[];
    }),
  ]);
  const { payload } = shared;
  const mine = new Map(shared.held.filter((h) => h.userId === viewerId).map((h) => [h.climbId, h.name]));
  return {
    ...payload,
    gym: { ...payload.gym, game: gameOn(env, gym.slug) },
    climbs: !viewer
      ? payload.climbs
      : payload.climbs.map((c) => ({
          ...c,
          ...(mine.has(c.id) ? { faName: mine.get(c.id)! } : {}),
          scout: viewerScout(c.scout!, c.id, viewer), // loadSharedGym gives every climb one
        })),
    bounties,
  };
}

/** `viewerId` (a signed-in player) fills each climb's `youScouted` and `canScout`, and shows them their held FA name. */
export async function loadGymPayload(db: D1Database, gym: GymRow, viewerId: string | null = null, env: { GAME_OFF_GYMS?: string } = {}): Promise<GymPayload> {
  const now = Date.now();
  return forViewer(db, gym, await loadSharedGym(db, gym, env, now), viewerId, env, now);
}

export const gymRoutes = new Hono<{ Bindings: Env }>();

gymRoutes.get('/:slug', async (c) => {
  const slug = GymSlugSchema.safeParse(c.req.param('slug'));
  if (!slug.success) return c.json({ error: 'bad_slug' }, 400);
  const gym = await gymBySlug(c.env.DB, slug.data);
  if (!gym) return c.json({ error: 'gym_not_found' }, 404);
  // Signed-in viewers (a cookie, or the apps' bearer token) get their own scouting flags, so their copy isn't shared.
  const viewer = await viewerId(c);
  c.header('Vary', 'Cookie, Authorization');
  c.header('Cache-Control', viewer ? 'private, no-store' : 'public, max-age=60');
  // This week's bounties are opened by the cron (every 10 minutes) and /league, never by a map open.
  const now = Date.now();
  let shared = await readGymMap<SharedGym>(c.env, gym.slug);
  if (!shared) {
    shared = await loadSharedGym(c.env.DB, gym, c.env, now);
    const keep = keepGymMap(c.env, gym.slug, shared);
    try {
      c.executionCtx.waitUntil(keep);
    } catch {
      await keep; // no execution context (a test calling the app directly)
    }
  }
  return c.json(await forViewer(c.env.DB, gym, shared, viewer, c.env, now));
});

const POPULARITY_DAYS = 7;

/**
 * Public: real sends per live climb over the last 7 days, counts only. A send is counted as the climb page counts it
 * (REAL_SEND: not deleted, past any hold, a repeat only when its first send was deleted; no character or deleted account),
 * once per climber per climb, and, as the feed does, not when it belongs to a private session. Blocks are per viewer
 * and this is the same for everyone, so they do not apply. One read on ascents_gym_logged_idx (gym_id, logged_at);
 * effective_at is never later than logged_at, so a send climbed in the window was logged in it.
 */
gymRoutes.get('/:slug/popularity', async (c) => {
  const slug = GymSlugSchema.safeParse(c.req.param('slug'));
  if (!slug.success) return c.json({ error: 'bad_slug' }, 400);
  const db = c.env.DB;
  const gym = await db.prepare('SELECT id, slug, timezone FROM gyms WHERE slug = ?').bind(slug.data).first<{ id: string; slug: string; timezone: string }>();
  if (!gym) return c.json({ error: 'gym_not_found' }, 404);
  c.header('Cache-Control', 'public, max-age=60');
  const now = Date.now();
  const since = now - POPULARITY_DAYS * 86_400_000;
  const [sends, priv] = await Promise.all([
    db
      .prepare(
        `SELECT a.climb_id, a.user_id, a.effective_at AS at
         FROM ascents a JOIN climbs c ON c.id = a.climb_id JOIN sets s ON s.id = c.set_id JOIN players p ON p.id = a.user_id
         WHERE a.gym_id = ? AND a.logged_at >= ? AND a.effective_at >= ? AND s.status != 'archived' AND c.removed_at IS NULL
           AND p.is_character = 0 AND p.deleted_at IS NULL AND ${REAL_SEND}`,
      )
      .bind(gym.id, since, since, now)
      .all<{ climb_id: string; user_id: string; at: number }>(),
    db
      .prepare('SELECT user_id, day FROM session_privacy WHERE private = 1 AND gym_slug = ? AND day >= ?')
      .bind(gym.slug, localDay(since - 86_400_000, gym.timezone))
      .all<{ user_id: string; day: string }>(),
  ]);
  const privateDays = new Set(priv.results.map((r) => `${r.user_id}|${r.day}`));
  const climbers = new Map<string, Set<string>>();
  for (const r of sends.results) {
    if (privateDays.has(`${r.user_id}|${localDay(r.at, gym.timezone)}`)) continue;
    const set = climbers.get(r.climb_id) ?? new Set<string>();
    set.add(r.user_id);
    climbers.set(r.climb_id, set);
  }
  return c.json({ since: new Date(since).toISOString(), climbs: Object.fromEntries([...climbers].map(([id, u]) => [id, u.size])) } satisfies GymPopularity);
});

/**
 * Signed in: the climbs the viewer's crew sent today (the gym's calendar day), as counts. Who may count is the feed's
 * Crew view (feed/visible.ts): the viewer and their crewmates, nobody across a block either way, no deleted account or game
 * character, a crewmate's private session only for its owner, and a hidden or held name or a private account still counts
 * (a crewmate sees it).
 * Sends count as on the climb page (REAL_SEND), once per climber per climb. No crew reads as empty, as the feed's Crew view does.
 */
gymRoutes.get('/:slug/crew-tonight', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'private, no-store');
  const slug = GymSlugSchema.safeParse(c.req.param('slug'));
  if (!slug.success) return c.json({ error: 'bad_slug' }, 400);
  const db = c.env.DB;
  const gym = await db.prepare('SELECT id, slug, timezone FROM gyms WHERE slug = ?').bind(slug.data).first<{ id: string; slug: string; timezone: string }>();
  if (!gym) return c.json({ error: 'gym_not_found' }, 404);
  const empty: CrewTonight = { climbs: {}, sends: 0, climbers: 0 };
  const crew = await crewOf(db, player.id);
  if (crew.size === 0) return c.json(empty);
  const blocked = await blockedWith(db, player.id);
  const authors = [player.id, ...[...crew].filter((id) => !blocked.has(id))];
  return c.json(await sendsToday(db, gym, authors, player.id));
});

/**
 * Signed in: the climbs the people the viewer follows sent today (the gym's calendar day), as counts, never the viewer's
 * own. Who may count: the people in the follows table (the feed's own relation, feed/audience.ts; crewmates do not count unless
 * followed), nobody across a block either way, no deleted account or game character, and a private session never counts. A
 * private account counts: the viewer followed it, so it is open to them.
 * Counts only, no names. Sends count as on the climb page (REAL_SEND), once per climber per climb.
 */
gymRoutes.get('/:slug/friends-tonight', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'private, no-store');
  const slug = GymSlugSchema.safeParse(c.req.param('slug'));
  if (!slug.success) return c.json({ error: 'bad_slug' }, 400);
  const db = c.env.DB;
  const gym = await db.prepare('SELECT id, slug, timezone FROM gyms WHERE slug = ?').bind(slug.data).first<{ id: string; slug: string; timezone: string }>();
  if (!gym) return c.json({ error: 'gym_not_found' }, 404);
  const { results } = await db.prepare('SELECT followee_id FROM follows WHERE follower_id = ?').bind(player.id).all<{ followee_id: string }>();
  const blocked = await blockedWith(db, player.id);
  const authors = results.map((r) => r.followee_id).filter((id) => id !== player.id && !blocked.has(id));
  if (authors.length === 0) return c.json({ climbs: {}, sends: 0, climbers: 0 } satisfies FriendsTonight);
  return c.json((await sendsToday(db, gym, authors, null)) satisfies FriendsTonight);
});

/** Each climb's count of these authors' sends today at one gym (gym time), as the crew view counts them. `viewerId` keeps their own private day. */
async function sendsToday(db: D1Database, gym: { id: string; slug: string; timezone: string }, authors: string[], viewerId: string | null): Promise<CrewTonight> {
  const now = Date.now();
  const today = localDay(now, gym.timezone);
  // Local midnight is at most 13 hours before local noon, whatever the zone and DST; the exact day is checked per send below.
  const from = gymNoonMs(today, gym.timezone) - 13 * 3_600_000;
  const [sends, priv] = await Promise.all([
    inChunks(authors, async (chunk) => {
      const { results } = await db
        .prepare(
          `SELECT a.climb_id, a.user_id, a.effective_at AS at
           FROM ascents a JOIN climbs c ON c.id = a.climb_id JOIN sets s ON s.id = c.set_id JOIN players p ON p.id = a.user_id
           WHERE a.user_id IN (${marks(chunk.length)}) AND a.gym_id = ? AND a.effective_at >= ? AND s.status != 'archived' AND c.removed_at IS NULL
             AND p.is_character = 0 AND p.deleted_at IS NULL AND ${REAL_SEND}`,
        )
        .bind(...chunk, gym.id, from, now)
        .all<{ climb_id: string; user_id: string; at: number }>();
      return results;
    }),
    inChunks(authors, async (chunk) => {
      const { results } = await db
        .prepare(`SELECT user_id FROM session_privacy WHERE private = 1 AND gym_slug = ? AND day = ? AND user_id IN (${marks(chunk.length)})`)
        .bind(gym.slug, today, ...chunk)
        .all<{ user_id: string }>();
      return results;
    }),
  ]);
  const privateToday = new Set(priv.map((r) => r.user_id));
  const byClimb = new Map<string, Set<string>>();
  for (const r of sends) {
    if (localDay(r.at, gym.timezone) !== today) continue;
    if (r.user_id !== viewerId && privateToday.has(r.user_id)) continue;
    const set = byClimb.get(r.climb_id) ?? new Set<string>();
    set.add(r.user_id);
    byClimb.set(r.climb_id, set);
  }
  const climbs = Object.fromEntries([...byClimb].map(([id, u]) => [id, u.size]));
  const climbers = new Set([...byClimb.values()].flatMap((u) => [...u]));
  return { climbs, sends: Object.values(climbs).reduce((a, b) => a + b, 0), climbers: climbers.size };
}


const room = (env: Env, slug: string) => env.GYM_ROOM.get(env.GYM_ROOM.idFromName(slug));

gymRoutes.get('/:slug/state', async (c) => {
  const slug = GymSlugSchema.safeParse(c.req.param('slug'));
  if (!slug.success) return c.json({ error: 'bad_slug' }, 400);
  const gym = await gymBySlug(c.env.DB, slug.data);
  if (!gym) return c.json({ error: 'gym_not_found' }, 404);
  c.header('Cache-Control', 'no-store');
  const { layers, asOf, territory, sides, timeZone, crewMap } = await room(c.env, gym.slug).getState(gym.slug);
  const state: GymState = { layers, asOf, territory, sides, timeZone, crewMap };
  return c.json(state);
});

// Public: the top crews by layers held. Names and scores only, no member ids.
gymRoutes.get('/:slug/crews', async (c) => {
  const slug = GymSlugSchema.safeParse(c.req.param('slug'));
  if (!slug.success) return c.json({ error: 'bad_slug' }, 400);
  const gym = await gymBySlug(c.env.DB, slug.data);
  if (!gym) return c.json({ error: 'gym_not_found' }, 404);
  c.header('Cache-Control', 'public, max-age=15');
  return c.json(await topCrews(c.env, gym));
});

// Public live feed: a snapshot on connect, then diffs. The GymRoom holds the sockets (hibernation API).
gymRoutes.get('/:slug/live', async (c) => {
  if (c.req.header('Upgrade') !== 'websocket') return c.json({ error: 'expected_websocket' }, 426);
  const slug = GymSlugSchema.safeParse(c.req.param('slug'));
  if (!slug.success) return c.json({ error: 'bad_slug' }, 400);
  const gym = await gymBySlug(c.env.DB, slug.data);
  if (!gym) return c.json({ error: 'gym_not_found' }, 404);
  const req = new Request(c.req.raw);
  req.headers.set('x-gym-slug', gym.slug);
  // The room caps sockets per address; set from Cloudflare's header only, never from the client's own.
  const ip = c.req.header('cf-connecting-ip');
  if (ip) req.headers.set('x-client-ip', ip);
  else req.headers.delete('x-client-ip');
  return room(c.env, gym.slug).fetch(req);
});
