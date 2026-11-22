// POST /api/log: writes the append-only ascent ledger (spec §4.3, §5.0–5.2, §5.10, §7.2).
// Every territory number is derived from these rows later, so this route decides only what a
// send *is* (its tier at send, whether it counts and why not) and never edits history.
import {
  DEFAULT_CONFIG,
  applyDemotionLock,
  isGeoVerified,
  placeTier,
  sendPoints,
  tierForGrade,
  tierIndex,
  type Ascent,
  type GymConfig,
  type Tier,
} from '@vekt/engine';
import {
  LogRequestSchema,
  type LogAccepted,
  type LogReason,
  type LogRequest,
  type LogResponse,
  type LogSend,
} from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import type { Env } from '../index';

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;

// ---------- open hours ----------

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
/** `{mon: ["06:00", "23:00"], …}` in the gym's local time; a missing day is closed. */
export type OpenHours = Partial<Record<(typeof DAYS)[number], [open: string, close: string]>>;

const fmtCache = new Map<string, Intl.DateTimeFormat>();

/** Is the gym open at `ms`, read on the gym's own wall clock (DST included)? Close is exclusive. */
export function isOpenAt(ms: number, timeZone: string, hours: OpenHours): boolean {
  let fmt = fmtCache.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    fmtCache.set(timeZone, fmt);
  }
  const parts = Object.fromEntries(fmt.formatToParts(ms).map((p) => [p.type, p.value]));
  const day = hours[parts.weekday!.toLowerCase() as (typeof DAYS)[number]];
  if (!day) return false;
  const hhmm = `${parts.hour}:${parts.minute}`;
  return hhmm >= day[0] && hhmm < day[1];
}

// ---------- rows ----------

type GymRow = { id: string; slug: string; lat: number; lng: number; timezone: string; open_hours_json: string; config_json: string };
type ClimbRow = {
  id: string;
  set_id: string;
  wall_id: string;
  grade_numeric: number | null;
  removed_at: number | null;
  ended_at: number | null;
};
type StoredRow = {
  id: string;
  client_id: string;
  user_id: string;
  is_flash: number;
  is_repeat: number;
  tier_at_send: Tier;
  counts_for_territory: number;
  reason: LogReason | null;
  grade_numeric: number | null;
};

/** What GymRoom.applyAscents receives: the engine's ascent plus its hold. */
export type LedgerAscent = Ascent & { holdUntil: number | null };

/** `stored` false: no player_tiers row yet (provisional BASE). */
type Placement = { tier: Tier; provisional: boolean; promotedAt: number | null; stored: boolean };

const placeholders = (n: number) => Array.from({ length: n }, () => '?').join(', ');

/**
 * The points a stored send was worth when it was logged: nominal (the warm-up cap and the
 * territory itself come later, in scoreLayers), 0 for repeats and for sends that don't count.
 */
function resultOf(
  row: Pick<StoredRow, 'id' | 'client_id' | 'is_flash' | 'is_repeat' | 'tier_at_send' | 'counts_for_territory' | 'reason' | 'grade_numeric'>,
  cfg: GymConfig,
): LogAccepted {
  const counts = row.counts_for_territory === 1;
  const reason = row.reason ?? undefined;
  let points = 0;
  let kind: LogAccepted['kind'];
  if (row.grade_numeric === null) kind = 'ungraded';
  else if (row.is_repeat === 1) kind = 'repeat';
  else {
    const p = sendPoints(tierForGrade(row.grade_numeric, cfg), row.tier_at_send, row.is_flash === 1, cfg);
    kind = p.kind;
    if (counts) points = p.points; // `held` still counts (later): nominal points
  }
  return { clientId: row.client_id, ascentId: row.id, points, kind, countsForTerritory: counts, ...(reason && { reason }) };
}

async function currentPlacement(db: D1Database, userId: string, gymId: string): Promise<Placement> {
  const row = await db
    .prepare('SELECT tier, provisional, promoted_at FROM player_tiers WHERE user_id = ? AND gym_id = ?')
    .bind(userId, gymId)
    .first<{ tier: Tier; provisional: number; promoted_at: number | null }>();
  return row
    ? { tier: row.tier, provisional: row.provisional === 1, promotedAt: row.promoted_at, stored: true }
    : { tier: 'BASE', provisional: true, promotedAt: null, stored: false };
}

type PlacementSend = { climbId: string; grade: number; at: number };

/** This player's unique, graded, counting, un-held sends in the placement window, before this request. */
async function placementSends(db: D1Database, userId: string, gymId: string, now: number, cfg: GymConfig) {
  const { results } = await db
    .prepare(
      `SELECT a.climb_id AS climbId, c.grade_numeric AS grade, a.effective_at AS at
       FROM ascents a JOIN climbs c ON c.id = a.climb_id
       WHERE a.user_id = ? AND a.gym_id = ? AND a.is_repeat = 0 AND a.counts_for_territory = 1
         AND c.grade_numeric IS NOT NULL AND a.effective_at >= ?
         AND (a.hold_until IS NULL OR a.hold_until <= ?)`,
    )
    .bind(userId, gymId, now - cfg.placement.windowDays * DAY_MS, now)
    .all<PlacementSend>();
  return results;
}

/**
 * Placement after this request: the 4th-hardest unique send (held ones wait for their hold),
 * then the 30-day demotion lock. Pure; the caller writes it in the same batch as the ascents.
 */
function nextPlacement(sends: PlacementSend[], prev: Placement, now: number, cfg: GymConfig) {
  const unique = new Map(sends.map((r) => [r.climbId, { grade: r.grade, at: r.at }]));
  const placed = placeTier([...unique.values()], now, cfg);
  const locked = applyDemotionLock(
    prev.stored ? { tier: prev.tier, promotedAt: prev.promotedAt ?? 0 } : null,
    placed.tier,
    now,
    cfg,
  );
  const provisional = locked.tier === placed.tier ? placed.provisional : false;
  return { tier: locked.tier, provisional, promotedAt: locked.promotedAt };
}

/**
 * Send XP, once per (player, climb) — a climb belongs to one set, so once per climb per set.
 * Binds: id, user, gym, xp, ascent id, now, climb. Race-safe: when a parallel request already
 * paid this climb's XP, the insert is a no-op.
 */
export const SEND_XP_SQL = `INSERT INTO xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at)
  SELECT ?1, ?2, ?3, ?4, 'send', ?5, ?6
  WHERE NOT EXISTS (
    SELECT 1 FROM xp_ledger x JOIN ascents a ON a.id = x.ref_id
    WHERE x.kind = 'send' AND x.user_id = ?2 AND a.climb_id = ?7)`;

// ---------- the request ----------

type Ctx = { db: D1Database; env: Env; userId: string; gym: GymRow; cfg: GymConfig; hours: OpenHours; now: number };

async function processLog(x: Ctx, sends: LogSend[]): Promise<LogResponse> {
  const { db, userId, gym, cfg, now } = x;
  const accepted: LogAccepted[] = [];
  const rejected: LogResponse['rejected'] = [];

  // 1. Dedupe on client_id: this user's earlier result comes back as it was; another user's
  // clientId is refused without saying anything about that row.
  const { results: stored } = await db
    .prepare(
      `SELECT a.id, a.client_id, a.user_id, a.is_flash, a.is_repeat, a.tier_at_send, a.counts_for_territory,
              a.reason, c.grade_numeric
       FROM ascents a JOIN climbs c ON c.id = a.climb_id WHERE a.client_id IN (${placeholders(sends.length)})`,
    )
    .bind(...sends.map((s) => s.clientId))
    .all<StoredRow>();
  const byClientId = new Map(stored.map((r) => [r.client_id, r]));
  const fresh: LogSend[] = [];
  for (const s of sends) {
    const prior = byClientId.get(s.clientId);
    if (!prior) fresh.push(s);
    else if (prior.user_id === userId) accepted.push(resultOf(prior, cfg));
    else rejected.push({ clientId: s.clientId, reason: 'duplicate_client_id' });
  }

  const before = await currentPlacement(db, userId, gym.id);
  if (fresh.length === 0) return { accepted, rejected, tier: { tier: before.tier, provisional: before.provisional } };

  // 2. The climbs, scoped to this gym.
  const climbIds = [...new Set(fresh.map((s) => s.climbId))];
  const { results: climbRows } = await db
    .prepare(
      `SELECT c.id, c.set_id, s.wall_id, c.grade_numeric, c.removed_at, s.ended_at
       FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
       WHERE w.gym_id = ? AND c.id IN (${placeholders(climbIds.length)})`,
    )
    .bind(gym.id, ...climbIds)
    .all<ClimbRow>();
  const climbs = new Map(climbRows.map((c) => [c.id, c]));

  // This player's earlier sends of these climbs (a climb belongs to one set):
  // - `scored`: a counting unique send exists, so a new one is a repeat (0 points).
  // - `xpGiven`: a unique send exists at all, so its XP is already paid (once per climb per set).
  // A send that didn't count (unverified, outside hours, stale…) doesn't use up the climb.
  const { results: priorRows } = await db
    .prepare(
      `SELECT climb_id, max(counts_for_territory) AS counted FROM ascents
       WHERE user_id = ? AND is_repeat = 0 AND climb_id IN (${placeholders(climbIds.length)})
       GROUP BY climb_id`,
    )
    .bind(userId, ...climbIds)
    .all<{ climb_id: string; counted: number }>();
  const scored = new Set(priorRows.filter((r) => r.counted === 1).map((r) => r.climb_id));
  const xpGiven = new Set(priorRows.map((r) => r.climb_id));
  const window = await placementSends(db, userId, gym.id, now, cfg);

  // 3. Hourly cap on new sends (replays above don't count against it).
  const { n: lastHour } = (await db
    .prepare('SELECT count(*) AS n FROM ascents WHERE user_id = ? AND logged_at > ?')
    .bind(userId, now - HOUR_MS)
    .first<{ n: number }>())!;
  let room = Math.max(0, cfg.limits.sendsPerHour - lastHour);

  const statements: D1PreparedStatement[] = [];
  const ledger: LedgerAscent[] = [];
  const insertAscent = db.prepare(
    `INSERT INTO ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, is_repeat,
       tier_at_send, logged_at, effective_at, geo_status, geo_json, hold_until, counts_for_territory, reason)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'vekt', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertXp = db.prepare(SEND_XP_SQL);

  for (const s of fresh) {
    const climb = climbs.get(s.climbId);
    if (!climb) {
      rejected.push({ clientId: s.clientId, reason: 'unknown_climb' });
      continue;
    }
    const effectiveAt = Math.min(s.tappedAt, now);
    const endedAt = climb.ended_at;
    // Tapped after the set ended, or after the climb left Plastic: not saved.
    if ((endedAt !== null && effectiveAt >= endedAt) || (climb.removed_at !== null && effectiveAt >= climb.removed_at)) {
      rejected.push({ clientId: s.clientId, reason: 'set_ended_before_tap' });
      continue;
    }
    if (room === 0) {
      rejected.push({ clientId: s.clientId, reason: 'rate_limited' });
      continue;
    }
    room--;

    const geoStatus = s.geo === null ? 'none' : isGeoVerified(s.geo, gym, cfg) ? 'verified' : 'unverified';
    const isRepeat = s.isRepeat || scored.has(climb.id);
    const outlier =
      climb.grade_numeric !== null &&
      tierIndex(tierForGrade(climb.grade_numeric, cfg)) - tierIndex(before.tier) >= cfg.outlier.tierJump;
    // First reason that applies wins: stale > old_set > outside_hours > unverified > ungraded > held.
    let reason: LogReason | null = null;
    if (effectiveAt < now - cfg.limits.maxBackdateHours * HOUR_MS) reason = 'stale';
    else if (endedAt !== null) reason = 'old_set';
    else if (!isOpenAt(effectiveAt, gym.timezone, x.hours)) reason = 'outside_hours';
    else if (geoStatus !== 'verified') reason = 'unverified';
    else if (climb.grade_numeric === null) reason = 'ungraded';
    else if (outlier && !isRepeat) reason = 'held';
    // `held` still counts, once hold_until passes: every territory reader (Task 11's GymRoom
    // loader included) must skip ascents with hold_until > now.
    const counts = reason === null || reason === 'held';
    const holdUntil = reason === 'held' ? now + cfg.outlier.holdHours * HOUR_MS : null;

    const id = crypto.randomUUID();
    statements.push(
      insertAscent.bind(
        id, s.clientId, userId, climb.id, climb.set_id, climb.wall_id, gym.id, s.isFlash ? 1 : 0, isRepeat ? 1 : 0,
        before.tier, now, effectiveAt, geoStatus, s.geo ? JSON.stringify(s.geo) : null, holdUntil, counts ? 1 : 0, reason,
      ),
    );
    if (!isRepeat && !xpGiven.has(climb.id)) {
      statements.push(insertXp.bind(crypto.randomUUID(), userId, gym.id, cfg.xpPerSend, id, now, climb.id));
      xpGiven.add(climb.id);
    }
    if (!isRepeat && counts) scored.add(climb.id); // a later tap of it in this batch is a repeat
    if (!isRepeat && counts && holdUntil === null && climb.grade_numeric !== null) {
      window.push({ climbId: climb.id, grade: climb.grade_numeric, at: effectiveAt });
    }
    ledger.push({
      id,
      userId,
      climbId: climb.id,
      wallId: climb.wall_id,
      setId: climb.set_id,
      tierAtSend: before.tier,
      isFlash: s.isFlash,
      isRepeat,
      effectiveAt,
      countsForTerritory: counts,
      holdUntil,
    });
    accepted.push(
      resultOf(
        {
          id,
          client_id: s.clientId,
          is_flash: s.isFlash ? 1 : 0,
          is_repeat: isRepeat ? 1 : 0,
          tier_at_send: before.tier,
          counts_for_territory: counts ? 1 : 0,
          reason,
          grade_numeric: climb.grade_numeric,
        },
        cfg,
      ),
    );
  }

  if (statements.length === 0) return { accepted, rejected, tier: { tier: before.tier, provisional: before.provisional } };

  // 4. One D1 batch: the ascents, their XP and the new placement land together or not at all.
  const next = nextPlacement(window, before, now, cfg);
  statements.push(
    db
      .prepare(
        `INSERT INTO player_tiers (user_id, gym_id, tier, provisional, promoted_at) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (user_id, gym_id) DO UPDATE SET
           tier = excluded.tier, provisional = excluded.provisional, promoted_at = excluded.promoted_at`,
      )
      .bind(userId, gym.id, next.tier, next.provisional ? 1 : 0, next.promotedAt),
  );
  await db.batch(statements);
  const tier = { tier: next.tier, provisional: next.provisional };

  // 5. Live state. The ledger is already the truth, so a GymRoom hiccup doesn't fail the log.
  try {
    await x.env.GYM_ROOM.get(x.env.GYM_ROOM.idFromName(gym.slug)).applyAscents(ledger);
  } catch (e) {
    console.error('GymRoom.applyAscents failed', e);
  }
  return { accepted, rejected, tier };
}

export const logRoutes = new Hono<{ Bindings: Env }>();

logRoutes.post('/', async (c) => {
  const player = await requirePlayer(c);
  const parsed = LogRequestSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: String(parsed.error.issues[0]?.path.join('.') || 'body') }, 400);
  const req: LogRequest = parsed.data;
  const db = c.env.DB;

  const gym = await db
    .prepare('SELECT id, slug, lat, lng, timezone, open_hours_json, config_json FROM gyms WHERE slug = ?')
    .bind(req.gym)
    .first<GymRow>();
  if (!gym) return c.json({ error: 'gym_not_found' }, 404);
  const cfg: GymConfig = { ...DEFAULT_CONFIG, ...(JSON.parse(gym.config_json) as Partial<GymConfig>) };
  const now = Date.now();
  c.header('Cache-Control', 'no-store');

  // The same clientId twice in one request is one send.
  const sends = [...new Map(req.sends.map((s) => [s.clientId, s])).values()];

  // Requests per minute, counted and recorded in one statement so parallel posts can't slip
  // past. Over the limit is still HTTP 200: every send comes back rate_limited and the
  // client keeps them queued for a later retry (a 429 would read as a network failure).
  await db.prepare('DELETE FROM log_requests WHERE user_id = ? AND at <= ?').bind(player.id, now - MINUTE_MS).run();
  const recorded = await db
    .prepare(
      `INSERT INTO log_requests (user_id, at)
       SELECT ?1, ?2 WHERE (SELECT count(*) FROM log_requests WHERE user_id = ?1 AND at > ?3) < ?4`,
    )
    .bind(player.id, now, now - MINUTE_MS, cfg.limits.logsPerMinute)
    .run();
  if (recorded.meta.changes === 0) {
    const t = await currentPlacement(db, player.id, gym.id);
    const body: LogResponse = {
      accepted: [],
      rejected: sends.map((s) => ({ clientId: s.clientId, reason: 'rate_limited' })),
      tier: { tier: t.tier, provisional: t.provisional },
    };
    return c.json(body);
  }

  const x: Ctx = { db, env: c.env, userId: player.id, gym, cfg, hours: JSON.parse(gym.open_hours_json) as OpenHours, now };
  try {
    return c.json(await processLog(x, sends));
  } catch (e) {
    // A parallel post of the same queue won the race to a client_id: run again, and this
    // time the dedupe step finds its rows.
    if (!/UNIQUE/i.test(String(e))) throw e;
    return c.json(await processLog(x, sends));
  }
});
