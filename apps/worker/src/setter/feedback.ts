// Setter round 3, track C: feedback on climbs. VEKT has no comment or star rating on a climb, so this is what climbers
// already give, per live climb: sends and tries, their grade against the set grade (the locked consensus and the scout
// votes), the styles they tagged against the setter's, and reactions on sends of it. `?mine=1` keeps the signed-in
// setter's climbs. Counts only: no climber names or ids leave this file.
import { Hono } from 'hono';
import { pieceName, type FeedbackClimb, type GymSlug, type SetterFeedback } from '@vekt/shared';
import type { Env } from '../index';
import { gymOf, requireStaff, type GymRef } from './access';
import { colorsOf, gradeOf, liveClimbs, setterTagsOf } from './reports';
import { NOT_VOID } from '../voids';

export const feedbackRoutes = new Hono<{ Bindings: Env }>();

const LIVE_JOIN = `FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
  WHERE w.gym_id = ? AND s.status != 'archived' AND s.ended_at IS NULL AND c.removed_at IS NULL`;

function strings(json: string | null): string[] {
  try {
    const v: unknown = JSON.parse(json ?? '[]');
    return Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : [];
  } catch {
    return [];
  }
}
const bump = (counts: Record<string, number>, key: string, by = 1) => void (counts[key] = (counts[key] ?? 0) + by);

/** Every live climb's feedback, each marked `mine` when `viewer` (a staff id) set it; with `mineOnly`, only those. */
export async function feedbackReport(db: D1Database, gym: GymRef, viewer: string, mineOnly: boolean, now = Date.now()): Promise<SetterFeedback> {
  const [rows, colors, people, votes, tags, scoutStyles, reactions] = await Promise.all([
    liveClimbs(db, gym.id, now),
    colorsOf(db, gym.id),
    db.prepare('SELECT id, name FROM setter_staff WHERE gym_id = ?').bind(gym.id).all<{ id: string; name: string }>(),
    db
      .prepare(`SELECT cs.climb_id, cs.grade_offset, count(*) AS n FROM climb_scouts cs JOIN (SELECT c.id ${LIVE_JOIN}) l ON l.id = cs.climb_id GROUP BY cs.climb_id, cs.grade_offset`)
      .bind(gym.id)
      .all<{ climb_id: string; grade_offset: number | null; n: number }>(),
    db
      .prepare(`SELECT t.climb_id, t.user_id, t.terrain, t.hold, t.movement FROM climb_tags t JOIN (SELECT c.id ${LIVE_JOIN}) l ON l.id = t.climb_id`)
      .bind(gym.id)
      .all<{ climb_id: string; user_id: string; terrain: string | null; hold: string | null; movement: string | null }>(),
    db
      .prepare(`SELECT cs.climb_id, cs.user_id, cs.styles_json FROM climb_scouts cs JOIN (SELECT c.id ${LIVE_JOIN}) l ON l.id = cs.climb_id`)
      .bind(gym.id)
      .all<{ climb_id: string; user_id: string; styles_json: string }>(),
    db
      .prepare(
        `SELECT a.climb_id, r.kind, count(*) AS n FROM reactions r JOIN ascents a ON a.id = r.target_id AND ${NOT_VOID}
         JOIN (SELECT c.id ${LIVE_JOIN}) l ON l.id = a.climb_id
         WHERE r.target_type = 'ascent' GROUP BY a.climb_id, r.kind`,
      )
      .bind(gym.id)
      .all<{ climb_id: string; kind: string; n: number }>(),
  ]);
  const names = new Map(people.results.map((p) => [p.id, p.name]));
  const voteBy = new Map<string, FeedbackClimb['votes']>();
  for (const v of votes.results) {
    const e = voteBy.get(v.climb_id) ?? { harder: 0, asSet: 0, easier: 0 };
    if (v.grade_offset === 1) e.harder += v.n;
    else if (v.grade_offset === -1) e.easier += v.n;
    else if (v.grade_offset === 0) e.asSet += v.n;
    voteBy.set(v.climb_id, e);
  }
  // A climber's styles for a climb: what they tagged after sending and what they picked when scouting it, each climber
  // once per style. Their ids are only used to count here and never leave this function.
  const styleSets = new Map<string, Map<string, Set<string>>>();
  const add = (climb: string, user: string, style: string) => {
    const byStyle = styleSets.get(climb) ?? new Map<string, Set<string>>();
    styleSets.set(climb, byStyle);
    const set = byStyle.get(style) ?? new Set<string>();
    byStyle.set(style, set);
    set.add(user);
  };
  for (const t of tags.results) for (const st of [t.terrain, t.hold, t.movement]) if (st) add(t.climb_id, t.user_id, st);
  for (const sc of scoutStyles.results) for (const st of strings(sc.styles_json)) add(sc.climb_id, sc.user_id, st);
  const reactBy = new Map<string, Record<string, number>>();
  for (const r of reactions.results) {
    const e = reactBy.get(r.climb_id) ?? {};
    bump(e, r.kind, r.n);
    reactBy.set(r.climb_id, e);
  }
  const climbs: FeedbackClimb[] = [];
  for (const r of rows) {
    const setterIds = r.linked ? strings(r.sc_setters) : [];
    const mine = setterIds.includes(viewer);
    if (mineOnly && !mine) continue;
    const known = r.linked && r.sc_color_id ? colors.get(r.sc_color_id) : undefined;
    const hex = (known?.hex ?? r.hold_color).toLowerCase();
    const second = (known ? known.hex2 : r.hold_color2)?.toLowerCase() ?? null;
    const climberStyles: Record<string, number> = {};
    for (const [style, set] of styleSets.get(r.id) ?? []) climberStyles[style] = set.size;
    climbs.push({
      id: r.id,
      setterClimbId: r.linked,
      wallName: pieceName(gym.slug as GymSlug, r.wall_name),
      colorName: known?.name ?? null,
      hex,
      hex2: second && second !== hex ? second : null,
      grade: gradeOf(r),
      consensus: r.consensus_grade,
      votes: voteBy.get(r.id) ?? { harder: 0, asSet: 0, easier: 0 },
      sends: r.sends,
      tries: r.tries,
      setterTags: [...new Set(setterTagsOf(r))],
      climberStyles,
      reactions: reactBy.get(r.id) ?? {},
      setters: setterIds.flatMap((id) => names.get(id) ?? []),
      mine,
    });
  }
  return { climbs };
}

feedbackRoutes.get('/gyms/:slug/feedback', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  const staff = await requireStaff(c, gym.id);
  return c.json(await feedbackReport(c.env.DB, gym, staff.staffId, c.req.query('mine') === '1'));
});
