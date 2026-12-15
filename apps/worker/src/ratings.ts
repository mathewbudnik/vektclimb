// K7: the climb page's ratings block. The crowd's numbers are computed only for a part the viewer has voted on,
// and only shown from RATING_MIN_VOTES votes, so nothing here is safe to cache or share across viewers.
import { RATING_MIN_VOTES, type ClimbRating } from '@vekt/shared';
import { hiddenGradeSets } from './setter/climberView';
import { NOT_VOID } from './voids';

/** Climbers whose rating counts: real, not deleted, with a live send of the climb. */
const CROWD = `FROM climb_ratings r JOIN players p ON p.id = r.user_id
  WHERE r.climb_id = ?1 AND r.user_id != ?2 AND p.is_character = 0 AND p.deleted_at IS NULL
    AND EXISTS (SELECT 1 FROM ascents a WHERE a.user_id = r.user_id AND a.climb_id = r.climb_id AND ${NOT_VOID})`;

/**
 * The climb's average stars for everyone (owner 2026-12-14: shown once at least RATING_MIN_VOTES people have rated it,
 * hidden below; nobody has to have sent or rated to see it). Every climber whose rating counts, the viewer included.
 * Null below the threshold, with no count on the wire.
 */
export async function crowdStarsFor(db: D1Database, climbId: string): Promise<{ average: number; count: number } | null> {
  const row = await db
    .prepare(
      `SELECT count(r.stars) AS n, coalesce(sum(r.stars), 0) AS total FROM climb_ratings r JOIN players p ON p.id = r.user_id
       WHERE r.climb_id = ?1 AND p.is_character = 0 AND p.deleted_at IS NULL
         AND EXISTS (SELECT 1 FROM ascents a WHERE a.user_id = r.user_id AND a.climb_id = r.climb_id AND ${NOT_VOID})`,
    )
    .bind(climbId)
    .first<{ n: number; total: number }>();
  if (!row || row.n < RATING_MIN_VOTES) return null;
  return { average: Math.round((row.total / row.n) * 10) / 10, count: row.n };
}

/** Whether grade voting is closed for this climb: the gym hides the set's grade right now, or the climb has no grade. Null when the climb is unknown. */
export async function climbGradeHidden(db: D1Database, climbId: string, now: number): Promise<boolean | null> {
  const row = await db
    .prepare(
      `SELECT w.gym_id, s.started_at, c.grade_numeric, coalesce(sw.kind, w.kind) AS kind
       FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id LEFT JOIN setter_walls sw ON sw.wall_id = w.id
       WHERE c.id = ?`,
    )
    .bind(climbId)
    .first<{ gym_id: string; started_at: number; grade_numeric: number | null; kind: string }>();
  if (!row) return null;
  if (row.grade_numeric === null) return true;
  const hidden = await hiddenGradeSets(db, row.gym_id, now);
  return hidden?.(row.started_at, row.kind === 'rope' ? 'rope' : 'boulder') ?? false;
}

export async function ratingFor(db: D1Database, o: { climbId: string; viewerId: string; gradeHidden: boolean }): Promise<ClimbRating> {
  const { climbId, viewerId, gradeHidden } = o;
  const own = await db
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM ascents a WHERE a.user_id = ?1 AND a.climb_id = ?2 AND ${NOT_VOID}) AS live,
              (SELECT stars FROM climb_ratings WHERE user_id = ?1 AND climb_id = ?2) AS stars,
              (SELECT grade_vote FROM climb_ratings WHERE user_id = ?1 AND climb_id = ?2) AS grade_vote,
              EXISTS (SELECT 1 FROM climb_ratings WHERE user_id = ?1 AND climb_id = ?2) AS has_row`,
    )
    .bind(viewerId, climbId)
    .first<{ live: number; stars: number | null; grade_vote: number | null; has_row: number }>();
  const canVoteGrade = !gradeHidden;
  if (!own || own.live !== 1) return { canRate: false, canVoteGrade, mine: null, stars: null, grade: null };

  const mine = own.has_row === 1 ? { stars: own.stars, gradeVote: own.grade_vote } : null;
  // The crowd is the OTHER climbers: the viewer never counts toward their own 3, so a reveal can't be read back to one voter.
  const [stars, grade] = await Promise.all([
    own.stars === null
      ? null
      : db.prepare(`SELECT count(r.stars) AS n, coalesce(sum(r.stars), 0) AS total ${CROWD}`).bind(climbId, viewerId).first<{ n: number; total: number }>(),
    own.grade_vote === null || gradeHidden
      ? null
      : db
          .prepare(
            `SELECT count(r.grade_vote) AS n, coalesce(sum(r.grade_vote = -1), 0) AS softer,
                    coalesce(sum(r.grade_vote = 0), 0) AS as_set, coalesce(sum(r.grade_vote = 1), 0) AS harder ${CROWD}`,
          )
          .bind(climbId, viewerId)
          .first<{ n: number; softer: number; as_set: number; harder: number }>(),
  ]);
  const needed = (n: number) => Math.max(0, RATING_MIN_VOTES - n);
  return {
    canRate: true,
    canVoteGrade,
    mine,
    stars:
      stars && {
        othersNeeded: needed(stars.n),
        average: needed(stars.n) === 0 && own.stars !== null ? Math.round(((stars.total + own.stars) / (stars.n + 1)) * 10) / 10 : null,
      },
    grade:
      grade && needed(grade.n) > 0
        ? { softer: null, asSet: null, harder: null, othersNeeded: needed(grade.n) }
        : grade && {
            othersNeeded: 0,
            softer: grade.softer + (own.grade_vote === -1 ? 1 : 0),
            asSet: grade.as_set + (own.grade_vote === 0 ? 1 : 0),
            harder: grade.harder + (own.grade_vote === 1 ? 1 : 0),
          },
  };
}
