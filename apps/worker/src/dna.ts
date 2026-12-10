// Climber DNA reads: the player's sends as one DnaClimb per climb, and the cap (spec 2026-12-03 sections 1 and 2).
import { DNA_SKILLS, skillOf, type DnaClimb, type Strand } from '@vekt/shared';
import { gradeBadges } from './grade';
import { gymLeague } from './league';
import { NOT_VOID } from './voids';

type SendRow = {
  climb_id: string;
  grade: number | null;
  sent_at: number;
  own_vote: string | null;
  tag_terrain: string | null;
  tag_hold: string | null;
  tag_movement: string | null;
  locked_at: number | null;
  consensus: string | null;
};

/** The strings in a stored JSON array; malformed or not an array yields none. Ids are mapped later by skillOf. */
const tagsOf = (json: string | null): string[] => {
  if (!json) return [];
  try {
    const value: unknown = JSON.parse(json);
    return Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

const STRAND_ORDER: readonly Strand[] = ['terrain', 'holds', 'movement'];

/** The player's own tag per strand: their tag row's skill when set, else the first style of their scout vote in that strand. */
const ownTags = (r: SendRow): string[] => {
  const row: Record<Strand, string | null> = { terrain: r.tag_terrain, holds: r.tag_hold, movement: r.tag_movement };
  const voted = tagsOf(r.own_vote).map(skillOf);
  return STRAND_ORDER.flatMap((strand) => {
    const tagged = row[strand] === null ? null : skillOf(row[strand]);
    const pick = tagged ?? voted.find((skill) => skill !== null && DNA_SKILLS[strand].includes(skill)) ?? null;
    return pick ? [pick] : [];
  });
};

/**
 * Every climb the player has an accepted send of, territory or not, held sends left out; repeats collapse
 * to one entry dated by the latest send. Own tags are the player's tag row, per strand, else their scout vote; crowd tags count once locked.
 * Setter and wall tags stay empty: no gym has real setter or wall-terrain data yet.
 */
export async function dnaClimbs(db: D1Database, userId: string, now: number): Promise<DnaClimb[]> {
  const { results } = await db
    .prepare(
      `SELECT a.climb_id, c.grade_numeric AS grade, MAX(a.effective_at) AS sent_at,
              c.scout_locked_at AS locked_at, c.consensus_styles_json AS consensus,
              (SELECT cs.styles_json FROM climb_scouts cs WHERE cs.climb_id = a.climb_id AND cs.user_id = a.user_id) AS own_vote,
              t.terrain AS tag_terrain, t.hold AS tag_hold, t.movement AS tag_movement
       FROM ascents a JOIN climbs c ON c.id = a.climb_id
       LEFT JOIN climb_tags t ON t.climb_id = a.climb_id AND t.user_id = a.user_id
       WHERE a.user_id = ? AND (a.hold_until IS NULL OR a.hold_until <= ?) AND ${NOT_VOID}
       GROUP BY a.climb_id`,
    )
    .bind(userId, now)
    .all<SendRow>();
  return results.map((r) => ({
    climbId: r.climb_id,
    grade: r.grade,
    sentAt: r.sent_at,
    tags: { setter: [], own: ownTags(r), crowd: r.locked_at === null ? [] : tagsOf(r.consensus), wall: null },
  }));
}

/** The hardest verified send across every gym the player has sent at (the `hardest` grade badge), or null. */
export async function dnaCap(db: D1Database, userId: string, now: number): Promise<number | null> {
  const { results: gyms } = await db
    .prepare('SELECT DISTINCT gym_id FROM ascents WHERE user_id = ?')
    .bind(userId)
    .all<{ gym_id: string }>();
  const hardest = await Promise.all(
    gyms.map(async ({ gym_id }) => {
      const g = await gymLeague(db, gym_id);
      return g ? (await gradeBadges(db, gym_id, [userId], now, g.cfg)).get(userId)!.hardest : null;
    }),
  );
  const grades = hardest.filter((h): h is number => h !== null);
  return grades.length ? Math.max(...grades) : null;
}
