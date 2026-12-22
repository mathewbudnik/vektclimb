// Scout & Lock: the lock itself, shared by POST /api/climbs/:id/scout and the cron timeout.
import { ACCURATE_XP, MIN_SCOUTS_TO_LOCK, lockedStyles, medianOffset, shouldLock } from '@vekt/shared';

export type ScoutVoteRow = { id: string; user_id: string; grade_offset: number | null; styles: string[]; at: number };

type LockInput = {
  climbId: string;
  gymId: string;
  /** The setter's grade; null when the climb is ungraded (no consensus grade then). */
  setterGrade: number | null;
  /** Every scout vote, the one that triggers the lock included. */
  scouts: ScoutVoteRow[];
  now: number;
};

/**
 * The statements that lock a climb: set its consensus grade and styles, and pay +10 to each scout whose
 * grade vote equalled the median. Guarded on `scout_locked_at IS NULL`, so a second lock is a no-op.
 */
export function lockStatements(db: D1Database, x: LockInput): D1PreparedStatement[] {
  const median = medianOffset(x.scouts.map((s) => s.grade_offset));
  const grade = x.setterGrade === null ? null : Math.max(0, x.setterGrade + median);
  const styles = lockedStyles(x.scouts.map((s) => s.styles));
  const lock = db
    .prepare('UPDATE climbs SET consensus_grade = ?, consensus_styles_json = ?, scout_locked_at = ? WHERE id = ? AND scout_locked_at IS NULL')
    .bind(grade, JSON.stringify(styles), x.now, x.climbId);
  const pay = db.prepare(
    `INSERT INTO xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at)
     SELECT ?, ?, ?, ?, 'scout_accurate', ?, ? WHERE (SELECT scout_locked_at FROM climbs WHERE id = ?) = ?`,
  );
  const accurate =
    x.setterGrade === null
      ? []
      : x.scouts
          .filter((s) => s.grade_offset !== null && s.grade_offset === median)
          .map((s) => pay.bind(crypto.randomUUID(), s.user_id, x.gymId, ACCURATE_XP, s.id, x.now, x.climbId, x.now));
  return [lock, ...accurate];
}

export type ScoutRow = { id: string; user_id: string; grade_offset: number | null; styles_json: string; at: number };

export const toVote = (r: ScoutRow): ScoutVoteRow => ({
  id: r.id,
  user_id: r.user_id,
  grade_offset: r.grade_offset,
  styles: JSON.parse(r.styles_json) as string[],
  at: r.at,
});

/** The cron pass: lock every unlocked climb that has 3+ scouts and either timed out or sits in an ended set. */
export async function lockDueScouts(db: D1Database, now: number): Promise<number> {
  const { results: due } = await db
    .prepare(
      `SELECT c.id, c.grade_numeric, s.ended_at, w.gym_id, count(*) AS n, min(cs.at) AS first_at
       FROM climbs c JOIN climb_scouts cs ON cs.climb_id = c.id JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
       WHERE c.scout_locked_at IS NULL GROUP BY c.id HAVING count(*) >= ?`,
    )
    // Fewer scouts never lock, so they are not read again on every tick.
    .bind(MIN_SCOUTS_TO_LOCK)
    .all<{ id: string; grade_numeric: number | null; ended_at: number | null; gym_id: string; n: number; first_at: number }>();
  let locked = 0;
  for (const c of due) {
    const setEnded = c.ended_at !== null && c.ended_at <= now;
    if (!shouldLock({ scouts: c.n, firstScoutAt: c.first_at, setEnded, now })) continue;
    const { results } = await db
      .prepare('SELECT id, user_id, grade_offset, styles_json, at FROM climb_scouts WHERE climb_id = ?')
      .bind(c.id)
      .all<ScoutRow>();
    await db.batch(lockStatements(db, { climbId: c.id, gymId: c.gym_id, setterGrade: c.grade_numeric, scouts: results.map(toVote), now }));
    locked++;
  }
  return locked;
}
