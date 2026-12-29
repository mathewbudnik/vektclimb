// POST /api/log: writes the append-only ascent ledger (spec §4.3, §5.0–5.2, §5.10, §7.2).
// Every territory number is derived from these rows later, so this route decides only what a
// send *is* (its tier at send, whether it counts and why not) and never edits history.
import {
  DEFAULT_CONFIG,
  isGeoVerified,
  bandLevel,
  climberLevel,
  handicapPoints,
  sendPoints,
  standInTier,
  tierForGrade,
  tierIndex,
  weekOf,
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
  type LogTake,
  type LogSend,
  type LayerDiff,
  type LayerStateDTO,
} from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import { claimClimbBounties } from '../bounties';
import { takesFrom } from '../takes';
import type { Env } from '../index';
import { sentOnTry } from '../projects';
import { pushSweepFor } from '../push/sweep';
import { applyFreshProgress } from '../sets/fresh';
import { gameOn } from '../game';
import { currentPlacement, nextPlacement, placementSends } from '../placement';
import { backdatedAt, hasVisit, isOpenAt, localDay, visitStatement, type OpenHours } from '../visits';
import { NOT_VOID } from '../voids';

export { isOpenAt, type OpenHours } from '../visits';

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

// ---------- rows ----------

type GymRow = { id: string; slug: string; lat: number; lng: number; timezone: string; open_hours_json: string; config_json: string };
type ClimbRow = {
  id: string;
  set_id: string;
  wall_id: string;
  grade_numeric: number | null;
  removed_at: number | null;
  ended_at: number | null;
  set_started_at: number;
};
type StoredRow = {
  id: string;
  set_id: string;
  client_id: string;
  user_id: string;
  is_flash: number;
  is_repeat: number;
  tier_at_send: Tier;
  level_at_send: number | null;
  counts_for_territory: number;
  reason: LogReason | null;
  grade_numeric: number | null;
  /** Tries counted on the climb before this send; null for a repeat or a send from before tries existed. */
  tries_before: number | null;
  /** The XP this send was paid, 0 when none (a repeat, or its climb was paid before). */
  xp: number;
  gym_id: string;
  climb_id: string;
  logged_at: number;
  effective_at: number;
  hold_until: number | null;
  /** 1 while the send is not deleted. */
  live: number;
};

/** What GymRoom.applyAscents receives: the engine's ascent plus its hold. */
export type LedgerAscent = Ascent & { holdUntil: number | null };

const placeholders = (n: number) => Array.from({ length: n }, () => '?').join(', ');

/** The graded climbs of each set, for the stand-in tier (the same rows GymRoom scores with). */
async function gradesOfSets(db: D1Database, setIds: string[]): Promise<Map<string, number[]>> {
  const out = new Map<string, number[]>();
  if (setIds.length === 0) return out;
  const { results } = await db
    .prepare(`SELECT set_id, grade_numeric FROM climbs WHERE grade_numeric IS NOT NULL AND removed_at IS NULL AND set_id IN (SELECT value FROM json_each(?))`)
    .bind(JSON.stringify([...new Set(setIds)]))
    .all<{ set_id: string; grade_numeric: number }>();
  for (const r of results) out.set(r.set_id, [...(out.get(r.set_id) ?? []), r.grade_numeric]);
  return out;
}

/**
 * The points a stored send was worth when it was logged: nominal (the warm-up cap and the
 * territory itself come later, in scoreLayers), 0 for repeats and for sends that don't count.
 */
function resultOf(
  row: Pick<StoredRow, 'id' | 'client_id' | 'is_flash' | 'is_repeat' | 'tier_at_send' | 'level_at_send' | 'counts_for_territory' | 'reason' | 'grade_numeric' | 'tries_before' | 'xp'>,
  cfg: GymConfig,
  /** The graded climbs on the send's wall-set: they decide its stand-in tier (as GymRoom's scoring does). */
  setGrades: number[],
): LogAccepted {
  const counts = row.counts_for_territory === 1;
  const reason = row.reason ?? undefined;
  let points = 0;
  let kind: LogAccepted['kind'];
  if (row.grade_numeric === null) kind = 'ungraded';
  else if (row.is_repeat === 1) kind = 'repeat';
  else if (cfg.handicap) {
    const level = row.level_at_send ?? bandLevel(row.tier_at_send, cfg);
    kind = row.grade_numeric > level ? 'stretch' : row.is_flash === 1 ? 'flash' : row.grade_numeric < level ? 'warmup' : 'at';
    if (counts) points = handicapPoints(row.grade_numeric, level, sentOnTry(row.tries_before, row.is_flash === 1), cfg.handicap);
  } else {
    const p = sendPoints(tierForGrade(row.grade_numeric, cfg), row.tier_at_send, row.is_flash === 1, cfg, standInTier(setGrades, row.tier_at_send, cfg));
    kind = p.kind;
    if (counts) points = p.points; // `held` still counts (later): nominal points
  }
  return { clientId: row.client_id, ascentId: row.id, points, kind, countsForTerritory: counts, xp: row.xp, sentOnTry: sentOnTry(row.tries_before, row.is_flash === 1, row.is_repeat === 1), ...(reason && { reason }) };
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

/**
 * Capture XP, once per (kind, ascent). Binds: id, user, gym, xp, kind, ascent id, now. Race-safe like
 * SEND_XP_SQL: a parallel request that paid the same row makes this a no-op.
 */
const CAPTURE_XP_SQL = `INSERT INTO xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at)
  SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7
  WHERE NOT EXISTS (SELECT 1 FROM xp_ledger WHERE kind = ?5 AND ref_id = ?6)`;

/**
 * The XP this request's sends earn for taking territory, by ascent id. Only a piece this request has a
 * counting, non-repeat, not-held send on can pay: a diff on any other piece (someone else's send, a held
 * send's later flip) pays nothing. Taking a piece pays `captureXp.piece` on the first such send on it; when
 * that leaves the player holding every piece of a wall, `captureXp.wall` on top (once per wall). A piece
 * with no layer is open, which is how the territory summary counts it too, so it blocks the wall bonus.
 */
async function payCapture(
  x: Ctx,
  ledger: LedgerAscent[],
  diffs: LayerDiff[],
  readLayers: () => Promise<{ layers: LayerStateDTO[] }>,
): Promise<Map<string, number>> {
  const { db, userId, gym, cfg, now } = x;
  const paid = new Map<string, number>();
  const firstOnPiece = new Map<string, string>();
  for (const l of ledger) {
    if (l.countsForTerritory && !l.isRepeat && l.holdUntil === null && !firstOnPiece.has(l.wallId)) firstOnPiece.set(l.wallId, l.id);
  }
  const taken = diffs.filter((d) => d.flipped && d.after.unitKind === 'wall' && d.after.holder?.userId === userId && firstOnPiece.has(d.after.unit));
  if (taken.length === 0) return paid;

  const rows: Array<{ xp: number; kind: 'capture' | 'capture_wall'; ascentId: string }> = [];
  const pieces = new Set<string>();
  for (const d of taken) {
    if (pieces.has(d.after.unit)) continue;
    pieces.add(d.after.unit);
    rows.push({ xp: cfg.captureXp.piece, kind: 'capture', ascentId: firstOnPiece.get(d.after.unit)! });
  }

  const { results: regionRows } = await db
    .prepare('SELECT id, wall_ids_json FROM regions WHERE gym_id = ?')
    .bind(gym.id)
    .all<{ id: string; wall_ids_json: string }>();
  const regions = regionRows.map((r) => ({ id: r.id, wallIds: JSON.parse(r.wall_ids_json) as string[] }));
  const held = new Set((await readLayers()).layers.filter((l) => l.unitKind === 'wall' && l.holder?.userId === userId).map((l) => l.unit));
  // The wall bonus rides on the latest of its taken pieces' sends: the one that completed it.
  const order = new Map(ledger.map((l, i) => [l.id, i]));
  const walled = new Map<string, string>();
  for (const d of taken) {
    const ascentId = firstOnPiece.get(d.after.unit)!;
    for (const r of regions) {
      if (!r.wallIds.includes(d.after.unit) || !r.wallIds.every((w) => held.has(w))) continue;
      const prior = walled.get(r.id);
      if (prior === undefined || order.get(ascentId)! > order.get(prior)!) walled.set(r.id, ascentId);
    }
  }
  for (const ascentId of walled.values()) rows.push({ xp: cfg.captureXp.wall, kind: 'capture_wall', ascentId });

  const insert = db.prepare(CAPTURE_XP_SQL);
  const results = await db.batch(rows.map((r) => insert.bind(crypto.randomUUID(), userId, gym.id, r.xp, r.kind, r.ascentId, now)));
  rows.forEach((r, i) => {
    if (results[i]!.meta.changes > 0) paid.set(r.ascentId, (paid.get(r.ascentId) ?? 0) + r.xp);
  });
  return paid;
}

// ---------- the request ----------

type Ctx = {
  db: D1Database;
  env: Env;
  userId: string;
  gym: GymRow;
  cfg: GymConfig;
  hours: OpenHours;
  now: number;
  /** Work that runs on after the response (the execution context's waitUntil). */
  waitUntil: (p: Promise<unknown>) => void;
};

async function processLog(x: Ctx, sends: LogSend[]): Promise<LogResponse> {
  const { db, userId, gym, cfg, now } = x;
  const game = gameOn(x.env, gym.slug);
  const accepted: LogAccepted[] = [];
  const rejected: LogResponse['rejected'] = [];

  // 1. Dedupe on client_id: this user's earlier result comes back as it was; another user's
  // clientId is refused without saying anything about that row.
  const { results: stored } = await db
    .prepare(
      `SELECT a.id, a.set_id, a.client_id, a.user_id, a.is_flash, a.is_repeat, a.tier_at_send, a.level_at_send, a.counts_for_territory,
              a.reason, a.tries_before, c.grade_numeric, a.gym_id, a.climb_id, a.logged_at, a.effective_at, a.hold_until, ${NOT_VOID} AS live,
              COALESCE((SELECT sum(x.xp) FROM xp_ledger x WHERE x.kind IN ('send', 'capture', 'capture_wall') AND x.ref_id = a.id), 0) AS xp
       FROM ascents a JOIN climbs c ON c.id = a.climb_id WHERE a.client_id IN (${placeholders(sends.length)})`,
    )
    .bind(...sends.map((s) => s.clientId))
    .all<StoredRow>();
  const byClientId = new Map(stored.map((r) => [r.client_id, r]));
  const storedGrades = await gradesOfSets(db, stored.filter((r) => r.user_id === userId).map((r) => r.set_id));
  const fresh: LogSend[] = [];
  for (const s of sends) {
    const prior = byClientId.get(s.clientId);
    if (!prior) fresh.push(s);
    else if (prior.user_id === userId) accepted.push(resultOf(prior, cfg, storedGrades.get(prior.set_id) ?? []));
    else rejected.push({ clientId: s.clientId, reason: 'duplicate_client_id' });
  }

  // A replay can't redo what ran after its first commit, but a climb bounty can be claimed again safely (once per ledger
  // id): one missed when the first request was cut off after the save is paid now, stamped as it would have been then,
  // unless that league week has already ended: then at now, as a released hold is (claimReleasedBounties).
  const repaired: NonNullable<LogResponse['bounties']> = [];
  if (game) {
    for (const r of stored) {
      if (r.user_id !== userId || r.gym_id !== gym.id || r.live !== 1 || r.counts_for_territory !== 1 || r.is_repeat !== 0 || r.hold_until !== null) continue;
      try {
        const send = { ascentId: r.id, clientId: r.client_id, userId, climbId: r.climb_id, tierAtSend: r.tier_at_send, effectiveAt: r.effective_at };
        const at = weekOf(r.logged_at, gym.timezone).start === weekOf(now, gym.timezone).start ? r.logged_at : now;
        repaired.push(...(await claimClimbBounties(db, gym.id, [send], at, cfg)));
      } catch (e) {
        console.error('claimClimbBounties on replay failed', e);
      }
    }
  }

  const before = await currentPlacement(db, userId, gym.id);
  if (fresh.length === 0) {
    return { accepted, rejected, tier: { tier: before.tier, provisional: before.provisional }, ...(repaired.length > 0 && { bounties: repaired }) };
  }

  // 2. The climbs, scoped to this gym.
  const climbIds = [...new Set(fresh.map((s) => s.climbId))];
  const { results: climbRows } = await db
    .prepare(
      `SELECT c.id, c.set_id, s.wall_id, c.grade_numeric, c.removed_at, s.ended_at, s.started_at AS set_started_at
       FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
       WHERE w.gym_id = ? AND c.id IN (${placeholders(climbIds.length)})`,
    )
    .bind(gym.id, ...climbIds)
    .all<ClimbRow>();
  const climbs = new Map(climbRows.map((c) => [c.id, c]));
  const setGrades = await gradesOfSets(db, climbRows.map((c) => c.set_id));

  // This player's earlier sends of these climbs (a climb belongs to one set):
  // - `scored`: a counting unique send exists, so a new one is a repeat (0 points).
  // - `sentBefore`: any unique send exists, so tries were already frozen on it (game_off sends included).
  // - `xpGiven`: a unique send exists that could pay, so its XP is already paid (once per climb per set).
  // A send that didn't count (unverified, outside hours, stale…) doesn't use up the climb; a game_off or back-dated send paid no XP, so it doesn't either.
  const { results: priorRows } = await db
    .prepare(
      `SELECT climb_id, max(counts_for_territory) AS counted, max(EXISTS (SELECT 1 FROM xp_ledger x WHERE x.kind = 'send' AND x.ref_id = ascents.id)) AS payable FROM ascents
       WHERE user_id = ? AND is_repeat = 0 AND climb_id IN (${placeholders(climbIds.length)})
       GROUP BY climb_id`,
    )
    .bind(userId, ...climbIds)
    .all<{ climb_id: string; counted: number; payable: number }>();
  const scored = new Set(priorRows.filter((r) => r.counted === 1).map((r) => r.climb_id));
  const sentBefore = new Set(priorRows.map((r) => r.climb_id));
  const xpGiven = new Set(priorRows.filter((r) => r.payable === 1).map((r) => r.climb_id));
  // Tries counted on the climbs not sent before, read once for the whole batch (the climb's first send freezes them).
  const unsent = climbRows.map((c) => c.id).filter((id) => !sentBefore.has(id));
  const triesOn = new Map<string, number>();
  if (unsent.length > 0) {
    const { results: triedRows } = await db
      .prepare(
        `SELECT climb_id, COALESCE(SUM(tries), 0) AS n FROM climb_tries WHERE user_id = ? AND climb_id IN (${placeholders(unsent.length)})
         GROUP BY climb_id`,
      )
      .bind(userId, ...unsent)
      .all<{ climb_id: string; n: number }>();
    for (const r of triedRows) triesOn.set(r.climb_id, r.n);
  }
  const window = await placementSends(db, userId, gym.id, now, cfg);
  // The climber's V grade for the whole batch, as their tier is: from the sends before it.
  const level = climberLevel(window, before.tier, now, cfg);

  // 3. Hourly cap on new sends (replays above don't count against it).
  const { n: lastHour } = (await db
    .prepare('SELECT count(*) AS n FROM ascents WHERE user_id = ? AND logged_at > ?')
    .bind(userId, now - HOUR_MS)
    .first<{ n: number }>())!;
  let room = Math.max(0, cfg.limits.sendsPerHour - lastHour);

  const statements: D1PreparedStatement[] = [];
  const ledger: LedgerAscent[] = [];
  // is_repeat is settled again in the INSERT: a parallel request (another device, or the offline queue beside a live tap)
  // may have saved this climb's counting first send since the read above, and then this one is a repeat (no flash, no tries).
  const insertAscent = db.prepare(
    `INSERT INTO ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, is_repeat,
       tier_at_send, logged_at, effective_at, geo_status, geo_json, hold_until, counts_for_territory, reason, tries_before, level_at_send)
     SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, 'vekt', CASE WHEN r = 1 THEN 0 ELSE ?8 END, r,
       ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, CASE WHEN r = 1 THEN NULL ELSE ?18 END, ?19
     FROM (SELECT CASE WHEN ?9 = 1 OR EXISTS (
       SELECT 1 FROM ascents p WHERE p.user_id = ?3 AND p.climb_id = ?4 AND p.is_repeat = 0 AND p.counts_for_territory = 1) THEN 1 ELSE 0 END AS r)`,
  );
  const insertXp = db.prepare(SEND_XP_SQL);
  // Gym-local days this player has a visit for: read once per day, and added to when a send proves one.
  const visitedDays = new Map<string, boolean>();
  const visitedOn = async (day: string) => {
    if (!visitedDays.has(day)) visitedDays.set(day, await hasVisit(db, userId, gym.id, day));
    return visitedDays.get(day)!;
  };
  const today = localDay(now, gym.timezone);
  // A send that names an earlier gym day (`day`) is back-dated: filed at that day's gym noon, never proven by a position.
  // A live tap is never later than now, nor earlier than its climb's set started (a phone clock far behind, or tappedAt 0).
  const timeOf = (s: LogSend, climb: ClimbRow): { effectiveAt: number; backDated: boolean } | null => {
    if (s.day === undefined || s.day === today) return { effectiveAt: Math.max(Math.min(s.tappedAt, now), climb.set_started_at), backDated: false };
    const effectiveAt = backdatedAt(s.day, gym.timezone, climb, today);
    return effectiveAt === null ? null : { effectiveAt, backDated: true };
  };
  const provenAt = (s: LogSend, effectiveAt: number, backDated: boolean) =>
    !backDated && s.geo !== null && isGeoVerified(s.geo, gym, cfg) && isOpenAt(effectiveAt, gym.timezone, x.hours);
  // Before judging any send: a day with a send proven at the tap (a saveable one: its climb is here and its
  // set had not ended) is a visited day for the whole request, whatever order the sends arrive in.
  for (const s of fresh) {
    const climb = climbs.get(s.climbId);
    if (!climb) continue;
    const when = timeOf(s, climb);
    if (!when) continue;
    const { effectiveAt, backDated } = when;
    if ((climb.ended_at !== null && effectiveAt >= climb.ended_at) || (climb.removed_at !== null && effectiveAt >= climb.removed_at)) continue;
    const day = localDay(effectiveAt, gym.timezone);
    if (provenAt(s, effectiveAt, backDated) && visitedDays.get(day) !== true) {
      statements.push(visitStatement(db, userId, gym.id, day, effectiveAt));
      visitedDays.set(day, true);
    }
  }

  for (const s of fresh) {
    const climb = climbs.get(s.climbId);
    if (!climb) {
      rejected.push({ clientId: s.clientId, reason: 'unknown_climb' });
      continue;
    }
    const when = timeOf(s, climb);
    if (!when) {
      rejected.push({ clientId: s.clientId, reason: 'bad_day' });
      continue;
    }
    const { effectiveAt, backDated } = when;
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

    const geo = backDated ? null : s.geo;
    const geoStatus = geo === null ? 'none' : isGeoVerified(geo, gym, cfg) ? 'verified' : 'unverified';
    // A back-dated send of a climb already sent is a repeat: the climb keeps one unique send.
    const isRepeat = s.isRepeat || scored.has(climb.id) || (backDated && sentBefore.has(climb.id));
    const outlier =
      climb.grade_numeric !== null &&
      tierIndex(tierForGrade(climb.grade_numeric, cfg)) - tierIndex(before.tier) >= cfg.outlier.tierJump;
    // A send takes territory when the gym saw its player that day (a visit) and it is logged the same
    // day, or when the position sent with it, taken at the tap, was at the gym while it was open.
    const sendDay = localDay(effectiveAt, gym.timezone);
    const provenAtTap = provenAt(s, effectiveAt, backDated);
    const visited = provenAtTap || (await visitedOn(sendDay));
    // First reason that applies wins: game_off > stale > old_set > outside_hours > unverified > ungraded > held.
    let reason: LogReason | null = null;
    // A gym with the game off saves the send and nothing else, whatever else is true of it.
    if (!game) reason = 'game_off';
    else if (effectiveAt < now - cfg.limits.maxBackdateHours * HOUR_MS || (!provenAtTap && sendDay !== today)) reason = 'stale';
    else if (endedAt !== null) reason = 'old_set';
    else if (!provenAtTap && !visited && geoStatus === 'verified' && !isOpenAt(effectiveAt, gym.timezone, x.hours)) reason = 'outside_hours';
    else if (!provenAtTap && !visited) reason = 'unverified';
    else if (climb.grade_numeric === null) reason = 'ungraded';
    else if (outlier && !isRepeat) reason = 'held';
    // `held` still counts, once hold_until passes: every territory reader (Task 11's GymRoom
    // loader included) must skip ascents with hold_until > now.
    const counts = reason === null || reason === 'held';
    const holdUntil = reason === 'held' ? now + cfg.outlier.holdHours * HOUR_MS : null;

    // Tries are frozen on the climb's first send (counting or not, the same "sent" the tries routes use): the larger
    // of what the client counted and the server's sum. Any try makes it no flash. Later sends carry no count.
    const firstSend = !isRepeat && !sentBefore.has(climb.id);
    const tries = firstSend ? Math.max(s.tries ?? 0, triesOn.get(climb.id) ?? 0) : null;
    // A repeat is never a flash, so a deleted unique send can't leave a live "flash" behind it.
    const isFlash = s.isFlash && !tries && !isRepeat;

    const id = crypto.randomUUID();
    statements.push(
      insertAscent.bind(
        id, s.clientId, userId, climb.id, climb.set_id, climb.wall_id, gym.id, isFlash ? 1 : 0, isRepeat ? 1 : 0,
        before.tier, now, effectiveAt, geoStatus, geo ? JSON.stringify(geo) : null, holdUntil, counts ? 1 : 0, reason, tries, level,
      ),
    );
    if (!isRepeat) sentBefore.add(climb.id);
    let xp = 0;
    // A back-dated send pays no XP and leaves the climb's one XP for a later send of it.
    if (!isRepeat && !backDated && !xpGiven.has(climb.id)) {
      if (game) {
        xp = cfg.xpPerSend;
        statements.push(insertXp.bind(crypto.randomUUID(), userId, gym.id, cfg.xpPerSend, id, now, climb.id));
      }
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
      levelAtSend: level,
      triesBefore: tries,
      isFlash,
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
          is_flash: isFlash ? 1 : 0,
          is_repeat: isRepeat ? 1 : 0,
          tier_at_send: before.tier,
          level_at_send: level,
          counts_for_territory: counts ? 1 : 0,
          reason,
          grade_numeric: climb.grade_numeric,
          tries_before: tries,
          xp,
        },
        cfg,
        setGrades.get(climb.set_id) ?? [],
      ),
    );
  }

  if (statements.length === 0) {
    return { accepted, rejected, tier: { tier: before.tier, provisional: before.provisional }, ...(repaired.length > 0 && { bounties: repaired }) };
  }

  // 4. One D1 batch: the ascents, their XP and the new placement land together or not at all.
  const next = nextPlacement(window, before, now, cfg);
  if (game) {
    statements.push(
      db
        .prepare(
          `INSERT INTO player_tiers (user_id, gym_id, tier, provisional, promoted_at) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (user_id, gym_id) DO UPDATE SET
             tier = excluded.tier, provisional = excluded.provisional, promoted_at = excluded.promoted_at`,
        )
        .bind(userId, gym.id, next.tier, next.provisional ? 1 : 0, next.promotedAt),
    );
    // 6. Fresh-set bar (spec §5.5: every send on the wall from anyone fills it), saved with the sends so it is never
    // lost or counted twice. New, non-repeat sends that count for territory (verified, in hours; held ones count)
    // advance it, read back from the rows just written (by id, not the set's every send): one the INSERT filed as a
    // repeat after all doesn't.
    if (ledger.length > 0) {
      statements.push(
        db
          .prepare(
            `UPDATE sets SET fresh_progress = fresh_progress + (
               SELECT count(*) FROM json_each(?1) j CROSS JOIN ascents a ON a.id = j.value
               WHERE a.set_id = sets.id AND a.is_repeat = 0 AND a.counts_for_territory = 1)
             WHERE status = 'fresh' AND ended_at IS NULL AND id IN (SELECT set_id FROM ascents WHERE id IN (SELECT value FROM json_each(?1)))`,
          )
          .bind(JSON.stringify(ledger.map((l) => l.id))),
      );
    }
  }
  // The hourly cap, settled again in the batch: a parallel request may have saved sends since the count above. Over it,
  // the guard's CHECK rolls the whole batch back (no ascent, XP or placement), and this request's sends are rate_limited.
  if (ledger.length > 0) {
    statements.unshift(
      db
        .prepare('INSERT INTO setter_guard (n) SELECT (SELECT count(*) FROM ascents WHERE user_id = ? AND logged_at > ?) + ? > ?')
        .bind(userId, now - HOUR_MS, ledger.length, cfg.limits.sendsPerHour),
      db.prepare('DELETE FROM setter_guard'),
    );
  }
  try {
    await db.batch(statements);
  } catch (e) {
    if (!(e instanceof Error && /CHECK constraint failed/i.test(`${e.message} ${(e.cause as Error | undefined)?.message ?? ''}`))) throw e;
    // If the hour still has room for these sends, some other CHECK failed: a real error, not rate_limited.
    if (ledger.length === 0) throw e;
    const { n: since } = (await db
      .prepare('SELECT count(*) AS n FROM ascents WHERE user_id = ? AND logged_at > ?')
      .bind(userId, now - HOUR_MS)
      .first<{ n: number }>())!;
    if (since + ledger.length <= cfg.limits.sendsPerHour) throw e;
    const dropped = new Set(ledger.map((l) => l.id));
    for (const a of accepted) if (dropped.has(a.ascentId)) rejected.push({ clientId: a.clientId, reason: 'rate_limited' });
    return {
      accepted: accepted.filter((a) => !dropped.has(a.ascentId)),
      rejected,
      tier: { tier: before.tier, provisional: before.provisional },
      ...(repaired.length > 0 && { bounties: repaired }),
    };
  }
  const tier = { tier: next.tier, provisional: next.provisional };

  // The first sends the INSERT filed as repeats after all: what follows (live state, fresh bar, bounties) and the answer agree.
  const firsts = ledger.filter((l) => !l.isRepeat);
  if (firsts.length > 0) {
    const { results: flipped } = await db
      .prepare(
        `SELECT a.id, COALESCE((SELECT sum(x.xp) FROM xp_ledger x WHERE x.kind = 'send' AND x.ref_id = a.id), 0) AS xp
         FROM ascents a WHERE a.is_repeat = 1 AND a.id IN (${placeholders(firsts.length)})`,
      )
      .bind(...firsts.map((l) => l.id))
      .all<{ id: string; xp: number }>();
    for (const f of flipped) {
      const l = ledger.find((l) => l.id === f.id)!;
      l.isRepeat = true;
      l.isFlash = false;
      const i = accepted.findIndex((a) => a.ascentId === f.id);
      const a = accepted[i]!;
      accepted[i] = { ...a, points: 0, kind: a.kind === 'ungraded' ? 'ungraded' : 'repeat', xp: f.xp, sentOnTry: sentOnTry(null, false, true) };
    }
  }

  // Game off: the send is saved; no live state, takes, capture XP, fresh-set progress or bounties.
  if (!game) return { accepted, rejected, tier };

  // 5. Live state. The ledger is already the truth, so a GymRoom hiccup doesn't fail the log.
  const gymRoom = x.env.GYM_ROOM.get(x.env.GYM_ROOM.idFromName(gym.slug));
  let diffs: LayerDiff[] = [];
  try {
    diffs = (await gymRoom.applyAscents(ledger, gym.slug)) ?? [];
  } catch (e) {
    console.error('GymRoom.applyAscents failed', e);
  }

  // 5-take. Walls just taken from a real climber, for the capture moment. heldSince is best effort.
  const takes: LogTake[] = [];
  for (const t of takesFrom(diffs, userId)) {
    let heldSince: number | null = null;
    try {
      const row = await db
        // The last hold before this one. Somebody else's: the wall came to them by a change of rules, which writes no event.
        .prepare(`SELECT user_id, at FROM layer_events WHERE gym_id = ? AND unit = ? AND type = 'held' AND user_id <> ? ORDER BY at DESC LIMIT 1`)
        .bind(gym.id, t.wallId, userId)
        .first<{ user_id: string; at: number }>();
      heldSince = row?.user_id === t.from.userId ? row.at : null;
    } catch (e) {
      console.error('takes heldSince failed', e);
    }
    takes.push({ ...t, heldSince });
  }

  // 5a. Taking a piece pays on top of the send. Best effort, like the push nudge: the send is saved.
  try {
    const paid = await payCapture(x, ledger, diffs, () => gymRoom.getState(gym.slug));
    for (const a of accepted) a.xp = (a.xp ?? 0) + (paid.get(a.ascentId) ?? 0);
  } catch (e) {
    console.error('capture XP failed', e);
  }

  // 5b. Whoever just lost a wall to this player hears now, not at the next cron sweep. The push sweep claims
  // each item, so the cron can't send it again. Runs after the answer, so it never holds up or fails the log.
  x.waitUntil(
    (async () => {
      const { results: losers } = await db
        .prepare(`SELECT DISTINCT user_id FROM layer_events WHERE gym_id = ? AND type = 'lost' AND prev_user_id = ? AND at >= ?`)
        .bind(gym.id, userId, now - MINUTE_MS)
        .all<{ user_id: string }>();
      if (losers.length > 0) await pushSweepFor(x.env, losers.map((r) => r.user_id), Date.now());
    })().catch((e) => console.error('take nudge failed', e)),
  );

  // 6b. A fresh set whose bar the batch filled flips to turf, after the answer. Checking again changes nothing, and a
  // check that never runs is made by the wall's next send; replays never reach here.
  const filled = [...new Set(ledger.filter((l) => l.countsForTerritory && !l.isRepeat).map((l) => l.wallId))];
  if (filled.length > 0) {
    x.waitUntil(
      (async () => {
        for (const wallId of filled) {
          try {
            await applyFreshProgress(x.env, wallId, 0, now);
          } catch (e) {
            console.error('applyFreshProgress failed', e);
          }
        }
      })(),
    );
  }

  // 7. Climb bounties: counting first sends that aren't held (a held send claims when its hold clears).
  // The send is already saved, so a failure here is logged, not returned.
  const clientIds = new Map(accepted.map((a) => [a.ascentId, a.clientId]));
  const claimable = ledger.filter((l) => l.countsForTerritory && !l.isRepeat && l.holdUntil === null);
  let bounties: LogResponse['bounties'] = repaired.length > 0 ? repaired : undefined;
  try {
    const paid = await claimClimbBounties(
      db,
      gym.id,
      claimable.map((l) => ({ ascentId: l.id, clientId: clientIds.get(l.id)!, userId: l.userId, climbId: l.climbId, tierAtSend: l.tierAtSend, effectiveAt: l.effectiveAt })),
      now,
      cfg,
    );
    if (paid.length) bounties = [...(bounties ?? []), ...paid];
  } catch (e) {
    console.error('claimClimbBounties failed', e);
  }
  // The walls this log changed, as they stand now: the climb page says what the send did from these.
  const walls = diffs.filter((d) => d.after.unitKind === 'wall').map((d) => d.after);
  return { accepted, rejected, tier, ...(bounties && { bounties }), ...(takes.length > 0 && { takes }), ...(walls.length > 0 && { walls }) };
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

  let waitUntil: Ctx['waitUntil'];
  try {
    const ctx = c.executionCtx;
    waitUntil = (p) => ctx.waitUntil(p);
  } catch {
    waitUntil = (p) => void p.catch(console.error); // no execution context (a test calling the app directly)
  }
  const x: Ctx = { db, env: c.env, userId: player.id, gym, cfg, hours: JSON.parse(gym.open_hours_json) as OpenHours, now, waitUntil };
  try {
    return c.json(await processLog(x, sends));
  } catch (e) {
    // A parallel post of the same queue won the race to a client_id: run again, and this
    // time the dedupe step finds its rows.
    if (!/UNIQUE/i.test(String(e))) throw e;
    return c.json(await processLog(x, sends));
  }
});
