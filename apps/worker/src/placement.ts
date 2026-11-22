// Tier placement shared by POST /api/log and the GymRoom alarm (held sends count once their hold ends).
import { applyDemotionLock, placeTier, type GymConfig, type Tier } from '@vekt/engine';

const DAY_MS = 86_400_000;

/** `stored` false: no player_tiers row yet (provisional BASE). */
export type Placement = { tier: Tier; provisional: boolean; promotedAt: number | null; stored: boolean };

export async function currentPlacement(db: D1Database, userId: string, gymId: string): Promise<Placement> {
  const row = await db
    .prepare('SELECT tier, provisional, promoted_at FROM player_tiers WHERE user_id = ? AND gym_id = ?')
    .bind(userId, gymId)
    .first<{ tier: Tier; provisional: number; promoted_at: number | null }>();
  return row
    ? { tier: row.tier, provisional: row.provisional === 1, promotedAt: row.promoted_at, stored: true }
    : { tier: 'BASE', provisional: true, promotedAt: null, stored: false };
}

export type PlacementSend = { climbId: string; grade: number; at: number };

/** This player's unique, graded, counting, un-held sends in the placement window, before this request. */
export async function placementSends(db: D1Database, userId: string, gymId: string, now: number, cfg: GymConfig) {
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
export function nextPlacement(sends: PlacementSend[], prev: Placement, now: number, cfg: GymConfig) {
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

