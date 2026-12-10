// A climber's grade badge (Kaya's Climbing Level, spec 2026-11-25): `consistent` is the 4th-hardest
// unique counting send at the gym in the placement window, `hardest` the hardest one ever.
// Same counting rules as placementSends: first sends that count, graded, hold over. A game-off send (stored counts_for_territory = 0,
// reason 'game_off') still counts here: the grade is a record of climbing, not territory.
import type { GymConfig } from '@vekt/engine';
import type { GradeBadge } from '@vekt/shared';
import { NOT_VOID, REPEAT_LIVE } from './voids';

const DAY_MS = 86_400_000;

export async function gradeBadges(db: D1Database, gymId: string, userIds: string[], now: number, cfg: GymConfig): Promise<Map<string, GradeBadge>> {
  const out = new Map<string, GradeBadge>(userIds.map((id) => [id, { consistent: null, hardest: null }]));
  if (!userIds.length) return out;
  const counting = `FROM ascents a JOIN climbs c ON c.id = a.climb_id
    WHERE a.gym_id = ? AND a.user_id IN (SELECT value FROM json_each(?)) AND (a.is_repeat = 0 OR ${REPEAT_LIVE}) AND (a.counts_for_territory = 1 OR a.reason = 'game_off')
      AND c.grade_numeric IS NOT NULL AND (a.hold_until IS NULL OR a.hold_until <= ?) AND ${NOT_VOID}`;
  const ids = JSON.stringify(userIds);
  const [hardest, consistent] = await Promise.all([
    db.prepare(`SELECT a.user_id, MAX(c.grade_numeric) AS g ${counting} GROUP BY a.user_id`).bind(gymId, ids, now).all<{ user_id: string; g: number }>(),
    db
      .prepare(
        `WITH s AS (SELECT a.user_id, a.climb_id, MAX(c.grade_numeric) AS g ${counting} AND a.effective_at >= ? GROUP BY a.user_id, a.climb_id),
         r AS (SELECT user_id, g, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY g DESC) AS rn FROM s)
         SELECT user_id, g FROM r WHERE rn = ?`,
      )
      .bind(gymId, ids, now, now - cfg.placement.windowDays * DAY_MS, cfg.placement.nth)
      .all<{ user_id: string; g: number }>(),
  ]);
  for (const r of hardest.results) out.get(r.user_id)!.hardest = r.g;
  for (const r of consistent.results) out.get(r.user_id)!.consistent = r.g;
  return out;
}
