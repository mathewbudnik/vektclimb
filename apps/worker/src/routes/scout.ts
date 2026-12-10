// POST /api/climbs/:id/scout: a counting sender votes a new climb's grade and styles (Scout & Lock spec).
// The first 5 scouts lock it; the 5th vote locks in the same batch. Scoring stays on the setter's grade.
import { climbGradeHidden } from '../ratings';
import { SCOUT_CAP, SCOUT_XP, ScoutVoteSchema, shouldLock, type ScoutResponse } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import type { Env } from '../index';
import { lockStatements, toVote, type ScoutRow } from '../scout';

type ClimbRow = {
  id: string;
  grade_numeric: number | null;
  scout_locked_at: number | null;
  ended_at: number | null;
  gym_id: string;
};

export const scoutRoutes = new Hono<{ Bindings: Env }>();

scoutRoutes.post('/:id/scout', async (c) => {
  const player = await requirePlayer(c);
  const parsed = ScoutVoteSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: String(parsed.error.issues[0]?.path.join('.') || 'body') }, 400);
  const vote = parsed.data;
  const db = c.env.DB;
  const now = Date.now();
  c.header('Cache-Control', 'no-store');

  const climb = await db
    .prepare(
      `SELECT c.id, c.grade_numeric, c.scout_locked_at, s.ended_at, w.gym_id
       FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id WHERE c.id = ?`,
    )
    .bind(c.req.param('id'))
    .first<ClimbRow>();
  if (!climb) return c.json({ error: 'climb_not_found' }, 404);

  // A counting send: verified, in hours, and not held (or its hold has passed).
  const send = await db
    .prepare(
      `SELECT id FROM ascents WHERE user_id = ? AND climb_id = ? AND counts_for_territory = 1
         AND (hold_until IS NULL OR hold_until <= ?) ORDER BY effective_at LIMIT 1`,
    )
    .bind(player.id, climb.id, now)
    .first<{ id: string }>();
  if (!send) return c.json({ error: 'not_eligible' }, 403);

  const { results: existing } = await db
    .prepare('SELECT id, user_id, grade_offset, styles_json, at FROM climb_scouts WHERE climb_id = ? ORDER BY at, id')
    .bind(climb.id)
    .all<ScoutRow>();
  if (existing.some((s) => s.user_id === player.id)) return c.json({ error: 'already_scouted' }, 409);
  if (climb.scout_locked_at !== null || existing.length >= SCOUT_CAP) return c.json({ error: 'window_full' }, 409);

  const styles = [...new Set(vote.styles)];
  const id = crypto.randomUUID();
  const scoutNo = existing.length + 1;
  const mine: ScoutRow = { id, user_id: player.id, grade_offset: vote.gradeOffset, styles_json: JSON.stringify(styles), at: now };
  const full = scoutNo === SCOUT_CAP;

  // Both inserts re-check the cap, so two parallel 5th votes can't both land.
  const statements = [
    db
      .prepare(
        `INSERT INTO climb_scouts (id, climb_id, user_id, ascent_id, grade_offset, styles_json, at)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7 WHERE (SELECT count(*) FROM climb_scouts WHERE climb_id = ?2) < ?8`,
      )
      .bind(id, climb.id, player.id, send.id, vote.gradeOffset, JSON.stringify(styles), now, SCOUT_CAP),
    db
      .prepare(
        `INSERT INTO xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at)
         SELECT ?2, ?3, ?4, ?5, 'scout', ?1, ?6 WHERE EXISTS (SELECT 1 FROM climb_scouts WHERE id = ?1)`,
      )
      .bind(id, crypto.randomUUID(), player.id, climb.gym_id, SCOUT_XP, now),
  ];
  const all = [...existing, mine].map(toVote);
  if (full || shouldLock({ scouts: all.length, firstScoutAt: all[0]!.at, setEnded: climb.ended_at !== null && climb.ended_at <= now, now })) {
    statements.push(...lockStatements(db, { climbId: climb.id, gymId: climb.gym_id, setterGrade: climb.grade_numeric, scouts: all, now }));
  }
  // The grade answer also becomes the climber's open grade vote when they have none yet (K7); never overwrites,
  // and nothing is copied while the grade is hidden or the climb has none.
  const copied = (await climbGradeHidden(db, climb.id, now)) === false ? vote.gradeOffset : null;
  statements.push(
    db
      .prepare(
        `INSERT INTO climb_ratings (user_id, climb_id, stars, grade_vote, created_at, updated_at)
         SELECT ?1, ?2, NULL, ?3, ?4, ?4 WHERE ?3 IS NOT NULL AND EXISTS (SELECT 1 FROM climb_scouts WHERE id = ?5)
         ON CONFLICT (user_id, climb_id) DO UPDATE SET grade_vote = COALESCE(grade_vote, excluded.grade_vote)`,
      )
      .bind(player.id, climb.id, copied, now, id),
  );
  const results = await db.batch(statements);
  if ((results[0] as { meta: { changes: number } }).meta.changes === 0) return c.json({ error: 'window_full' }, 409);

  const locked = await db
    .prepare('SELECT consensus_grade, consensus_styles_json, scout_locked_at FROM climbs WHERE id = ?')
    .bind(climb.id)
    .first<{ consensus_grade: number | null; consensus_styles_json: string | null; scout_locked_at: number | null }>();
  const isLocked = locked?.scout_locked_at != null;
  const paid = await db
    .prepare("SELECT COALESCE(SUM(xp), 0) AS xp FROM xp_ledger WHERE ref_id = ? AND kind IN ('scout', 'scout_accurate')")
    .bind(id)
    .first<{ xp: number }>();
  const body: ScoutResponse = {
    scoutNo,
    scoutsSoFar: scoutNo,
    locked: isLocked,
    ...(isLocked && locked?.consensus_grade != null && { consensusGrade: locked.consensus_grade }),
    ...(isLocked && { consensusStyles: JSON.parse(locked?.consensus_styles_json ?? '[]') as string[] }),
    xp: paid?.xp ?? SCOUT_XP,
  };
  return c.json(body);
});
