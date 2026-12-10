// K7: the climb page's ratings block. The crowd's numbers are computed only for a part the viewer has voted on,
// and only shown from RATING_MIN_VOTES votes, so nothing here is safe to cache or share across viewers.
import { RATING_MIN_VOTES, type ClimbRating } from '@vekt/shared';
import { hiddenGradeSets } from './setter/climberView';
import { NOT_VOID } from './voids';

/** Climbers whose rating counts: real, not deleted, with a live send of the climb. */
const CROWD = `FROM climb_ratings r JOIN players p ON p.id = r.user_id
  WHERE r.climb_id = ? AND p.is_character = 0 AND p.deleted_at IS NULL
    AND EXISTS (SELECT 1 FROM ascents a WHERE a.user_id = r.user_id AND a.climb_id = r.climb_id AND ${NOT_VOID})`;

/** Whether the gym hides this climb's set grade right now; null when the climb is unknown. */
export async function climbGradeHidden(db: D1Database, climbId: string, now: number): Promise<boolean | null> {
  const row = await db
    .prepare(
      `SELECT w.gym_id, s.started_at, coalesce(sw.kind, w.kind) AS kind
       FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id LEFT JOIN setter_walls sw ON sw.wall_id = w.id
       WHERE c.id = ?`,
    )
    .bind(climbId)
    .first<{ gym_id: string; started_at: number; kind: string }>();
  if (!row) return null;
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
  const [stars, grade] = await Promise.all([
    own.stars === null
      ? null
      : db.prepare(`SELECT count(r.stars) AS votes, avg(r.stars) AS average ${CROWD}`).bind(climbId).first<{ votes: number; average: number | null }>(),
    own.grade_vote === null || gradeHidden
      ? null
      : db
          .prepare(
            `SELECT count(r.grade_vote) AS votes, coalesce(sum(r.grade_vote = -1), 0) AS softer,
                    coalesce(sum(r.grade_vote = 0), 0) AS as_set, coalesce(sum(r.grade_vote = 1), 0) AS harder ${CROWD}`,
          )
          .bind(climbId)
          .first<{ votes: number; softer: number; as_set: number; harder: number }>(),
  ]);
  return {
    canRate: true,
    canVoteGrade,
    mine,
    stars: stars && {
      votes: stars.votes,
      average: stars.votes >= RATING_MIN_VOTES && stars.average !== null ? Math.round(stars.average * 10) / 10 : null,
    },
    grade: grade && {
      votes: grade.votes,
      ...(grade.votes >= RATING_MIN_VOTES
        ? { softer: grade.softer, asSet: grade.as_set, harder: grade.harder }
        : { softer: null, asSet: null, harder: null }),
    },
  };
}
