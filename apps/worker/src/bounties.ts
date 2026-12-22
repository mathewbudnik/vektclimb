// Territory bounties storage: each gym's weekly hold and climb bounties (spec 2026-11-27).
// ensureBounties is safe to call on every read and every cron tick: picks are INSERT OR IGNORE on a
// deterministic id, and a week that already has bounties is never re-picked.
import { fullOrShare, pickBounties, tierForGrade, weekOf, type GymConfig, type Tier } from '@vekt/engine';
import { isCharacterId, type LayerStateDTO, type LogResponse } from '@vekt/shared';
import { gymLeague } from './league';

export type LayersFn = () => Promise<LayerStateDTO[]>;
/** Who held each wall at the week's end: one row per holder to pay (GymRoom.holdBountiesAt). */
export type HoldPayFn = (
  weekStart: number,
  endsAt: number,
  holds: Array<{ bountyId: string; wallId: string; tier: Tier }>,
) => Promise<Array<{ bountyId: string; userId: string }>>;

const LIVE_SET = "s.status IN ('turf', 'fresh') AND s.ended_at IS NULL";

/** Current-week bounties whose wall has no live set, or whose climb's set has ended, stop at `now` and pay nothing more. */
async function voidGone(db: D1Database, gymId: string, weekStart: number, now: number) {
  const { results } = await db
    .prepare(
      `SELECT b.id FROM bounties b WHERE b.gym_id = ? AND b.week_start = ? AND b.void_at IS NULL AND (
         NOT EXISTS (SELECT 1 FROM sets s WHERE s.wall_id = b.wall_id AND ${LIVE_SET})
         OR (b.climb_id IS NOT NULL AND NOT EXISTS (
           SELECT 1 FROM climbs c JOIN sets s ON s.id = c.set_id WHERE c.id = b.climb_id AND ${LIVE_SET})))`,
    )
    .bind(gymId, weekStart)
    .all<{ id: string }>();
  if (!results.length) return;
  await db
    .prepare('UPDATE bounties SET void_at = ? WHERE void_at IS NULL AND id IN (SELECT value FROM json_each(?))')
    .bind(now, JSON.stringify(results.map((r) => r.id)))
    .run();
}

/** One hold candidate per live wall, from the wall's own layer. */
function wallLayers(layers: LayerStateDTO[], walls: Array<{ id: string; region_id: string | null }>) {
  const byWall = new Map(layers.filter((l) => l.unitKind === 'wall').map((l) => [l.unit, l]));
  // A wall with two live sets is two rows in `walls`: one candidate.
  return [...new Set(walls.map((w) => w.id))].flatMap((wallId) => {
    const l = byWall.get(wallId);
    return l ? [{ wallId, holder: l.holder?.userId ?? null, top: l.standings[0]?.live ?? 0, second: l.standings[1]?.live ?? 0 }] : [];
  });
}

async function createWeek(db: D1Database, gymId: string, weekStart: number, now: number, deps: { layers: LayersFn }, tz: string, cfg: GymConfig) {
  const [wallRows, climbRows, sendRows, lastRows, layers] = await Promise.all([
    db
      .prepare(`SELECT DISTINCT w.id, w.region_id, s.status FROM walls w JOIN sets s ON s.wall_id = w.id WHERE w.gym_id = ? AND ${LIVE_SET}`)
      .bind(gymId)
      .all<{ id: string; region_id: string | null; status: 'turf' | 'fresh' }>(),
    db
      .prepare(
        `SELECT c.id, s.wall_id, s.id AS set_id, s.started_at, c.grade_numeric, c.consensus_styles_json
         FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
         WHERE w.gym_id = ? AND ${LIVE_SET} AND c.removed_at IS NULL AND c.grade_numeric IS NOT NULL`,
      )
      .bind(gymId)
      .all<{ id: string; wall_id: string; set_id: string; started_at: number; grade_numeric: number; consensus_styles_json: string | null }>(),
    db
      .prepare(
        `SELECT a.climb_id, COUNT(*) AS n FROM ascents a JOIN sets s ON s.id = a.set_id
         WHERE a.gym_id = ? AND ${LIVE_SET} AND a.counts_for_territory = 1 AND a.is_repeat = 0 AND (a.hold_until IS NULL OR a.hold_until <= ?)
         GROUP BY a.climb_id`,
      )
      .bind(gymId, now)
      .all<{ climb_id: string; n: number }>(),
    db
      .prepare(
        `SELECT wall_id, tier_at_send, COUNT(*) AS n FROM ascents
         WHERE gym_id = ? AND counts_for_territory = 1 AND is_repeat = 0 AND effective_at >= ? AND effective_at < ?
           AND (hold_until IS NULL OR hold_until <= ?)
         GROUP BY wall_id, tier_at_send`,
      )
      .bind(gymId, weekOf(weekStart - 1, tz).start, weekStart, now)
      .all<{ wall_id: string; tier_at_send: Tier; n: number }>(),
    deps.layers(),
  ]);
  const sends = new Map(sendRows.results.map((r) => [r.climb_id, r.n]));
  const picks = pickBounties({
    gymId,
    weekStart,
    now,
    cfg,
    walls: wallRows.results.map((w) => ({ id: w.id, fresh: w.status === 'fresh' })),
    climbs: climbRows.results.map((c) => ({
      id: c.id,
      wallId: c.wall_id,
      tier: tierForGrade(c.grade_numeric, cfg),
      setStartedAt: c.started_at,
      sends: sends.get(c.id) ?? 0,
      styles: c.consensus_styles_json ? (JSON.parse(c.consensus_styles_json) as string[]) : [],
    })),
    layers: wallLayers(layers, wallRows.results),
    lastWeekSends: lastRows.results.map((r) => ({ wallId: r.wall_id, tier: r.tier_at_send, sends: r.n })),
  });
  if (!picks.length) return;
  await db.batch(
    picks.map((p) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO bounties (id, gym_id, week_start, tier, kind, slot, wall_id, climb_id, sealed, reward_xp, share_xp, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(p.id, gymId, weekStart, p.tier, p.kind, p.slot, p.wallId, p.climbId, p.sealed ? 1 : 0, p.rewardXp, p.shareXp, now),
    ),
  );
}

/** Pay the holders of each finished week's open hold bounties, as at that week's end, then mark them settled. */
async function settleHolds(db: D1Database, gymId: string, curWeek: number, now: number, tz: string, holdPay: HoldPayFn) {
  const { results } = await db
    .prepare(
      `SELECT id, week_start, wall_id, tier, reward_xp FROM bounties
       WHERE gym_id = ? AND kind = 'hold' AND void_at IS NULL AND settled_at IS NULL AND week_start < ? ORDER BY week_start, id`,
    )
    .bind(gymId, curWeek)
    .all<{ id: string; week_start: number; wall_id: string; tier: Tier; reward_xp: number }>();
  const weeks = new Map<number, typeof results>();
  for (const b of results) weeks.set(b.week_start, [...(weeks.get(b.week_start) ?? []), b]);
  for (const [weekStart, holds] of weeks) {
    const { endsAt } = weekOf(weekStart, tz);
    // A game character is never paid, whatever the room hands over.
    const paid = (await holdPay(weekStart, endsAt, holds.map((b) => ({ bountyId: b.id, wallId: b.wall_id, tier: b.tier })))).filter((p) => !isCharacterId(p.userId));
    const xpOf = new Map(holds.map((b) => [b.id, b.reward_xp]));
    // Payouts and the settled stamp go in one batch: a throw earlier leaves the week open for the next tick.
    await db.batch([
      ...paid.map((p) =>
        db
          .prepare(`INSERT OR IGNORE INTO xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) VALUES (?, ?, ?, ?, 'bounty', ?, ?)`)
          .bind(`bounty:${p.bountyId}:${p.userId}`, p.userId, gymId, xpOf.get(p.bountyId) ?? 0, p.bountyId, endsAt - 1),
      ),
      db
        .prepare('UPDATE bounties SET settled_at = ? WHERE settled_at IS NULL AND id IN (SELECT value FROM json_each(?))')
        .bind(now, JSON.stringify(holds.map((b) => b.id))),
    ]);
  }
}

/**
 * Settle finished weeks (a throw propagates, so the caller keeps the league week open and retries), then void
 * current-week bounties that lost their wall or set and open this week's if it has none (those two log and
 * never throw: a pick bug must not stall the league). Without `holdPay`, settling is skipped.
 */
export async function ensureBounties(db: D1Database, gymId: string, now: number, deps: { layers: LayersFn; holdPay?: HoldPayFn }): Promise<void> {
  const g = await gymLeague(db, gymId);
  if (!g) return;
  const cur = weekOf(now, g.tz);

  // 1. Settle finished weeks.
  if (deps.holdPay) {
    try {
      await settleHolds(db, gymId, cur.start, now, g.tz, deps.holdPay);
    } catch (err) {
      // Worker deployed before migration 0018: nothing to settle or open, and the league week must still close.
      if (!String(err).includes('no such table: bounties')) throw err;
      console.warn('bounties table missing, apply migration 0018');
      return;
    }
  }

  try {
    // 2. Void current-week bounties whose wall or set is gone.
    await voidGone(db, gymId, cur.start, now);

    // 3. Open this week. Voided rows count as present, so a week is never re-picked.
    const has = await db.prepare('SELECT 1 FROM bounties WHERE gym_id = ? AND week_start = ? LIMIT 1').bind(gymId, cur.start).first();
    if (!has) await createWeek(db, gymId, cur.start, now, deps, g.tz, g.cfg);
  } catch (err) {
    console.error(`bounty void/create failed for gym ${gymId}`, err); // the next call retries
  }
}

type ClimbSend = { ascentId: string; clientId: string; userId: string; climbId: string; tierAtSend: Tier; effectiveAt: number };
type ClimbBountyRow = { id: string; sealed: number; reward_xp: number; share_xp: number };

const insertLedger = (db: D1Database, id: string, userId: string, gymId: string, xp: number, bountyId: string, at: number) =>
  db
    .prepare(`INSERT OR IGNORE INTO xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) VALUES (?, ?, ?, ?, 'bounty', ?, ?)`)
    .bind(id, userId, gymId, xp, bountyId, at)
    .run();

/**
 * Pays climb bounties for counting, not-held, non-repeat sends (a held send is passed in once its hold clears).
 * The first send recorded for a bounty wins the full reward (INSERT OR IGNORE on `bounty:{id}` settles a race);
 * everyone else, and a player already at the weekly cap, gets the share. `at` stamps the ledger rows: pass the
 * same time the send's own XP row carries so the bounty lands in the send's league week. Returns what was written.
 */
export async function claimClimbBounties(db: D1Database, gymId: string, sends: ClimbSend[], at: number, cfg: GymConfig): Promise<NonNullable<LogResponse['bounties']>> {
  const paid: NonNullable<LogResponse['bounties']> = [];
  if (!sends.length) return paid;
  const gym = await db.prepare('SELECT timezone FROM gyms WHERE id = ?').bind(gymId).first<{ timezone: string }>();
  if (!gym) return paid;
  // Every send's bounty row, read in one query: the one for its climb, its tier at the send and its league week.
  const weeks = sends.map((s) => weekOf(s.effectiveAt, gym.timezone).start);
  const { results: rows } = await db
    .prepare(
      `SELECT id, climb_id, tier, week_start, sealed, reward_xp, share_xp FROM bounties
       WHERE gym_id = ? AND kind = 'climb' AND void_at IS NULL
         AND climb_id IN (SELECT value FROM json_each(?)) AND week_start IN (SELECT value FROM json_each(?))`,
    )
    .bind(gymId, JSON.stringify([...new Set(sends.map((s) => s.climbId))]), JSON.stringify([...new Set(weeks)]))
    .all<ClimbBountyRow & { climb_id: string; tier: Tier; week_start: number }>();
  const byKey = new Map<string, ClimbBountyRow>();
  for (const r of rows) {
    const key = `${r.climb_id}|${r.tier}|${r.week_start}`;
    if (!byKey.has(key)) byKey.set(key, r);
  }
  for (const [i, s] of sends.entries()) {
    const week = weeks[i]!;
    const b = byKey.get(`${s.climbId}|${s.tierAtSend}|${week}`);
    if (!b) continue;
    const fullId = `bounty:${b.id}`;
    const [fulls, taken] = await Promise.all([
      db
        .prepare(
          `SELECT count(*) AS n FROM xp_ledger WHERE user_id = ? AND kind = 'bounty'
             AND id IN (SELECT 'bounty:' || id FROM bounties WHERE gym_id = ? AND kind = 'climb' AND week_start = ?)`,
        )
        .bind(s.userId, gymId, week)
        .first<{ n: number }>(),
      db.prepare('SELECT user_id FROM xp_ledger WHERE id = ?').bind(fullId).first<{ user_id: string }>(),
    ]);
    if (taken?.user_id === s.userId) continue; // this send was already paid
    const row = { bountyId: b.id, clientId: s.clientId, sealed: b.sealed === 1 };
    if (fullOrShare(fulls?.n ?? 0, taken !== null, cfg) === 'full') {
      const won = await insertLedger(db, fullId, s.userId, gymId, b.reward_xp, b.id, at);
      if (won.meta.changes > 0) {
        paid.push({ ...row, kind: 'full', xp: b.reward_xp });
        continue;
      }
    }
    const share = await insertLedger(db, `${fullId}:${s.userId}`, s.userId, gymId, b.share_xp, b.id, at);
    if (share.meta.changes > 0) paid.push({ ...row, kind: 'share', xp: b.share_xp });
  }
  return paid;
}
