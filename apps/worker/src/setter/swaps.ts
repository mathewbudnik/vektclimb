// Round 4, track W: swap the grade or the colour of two climbs of one setting day. Both climbs name the version they were
// read at and trade in one batch with a guard, so a half swap can't land; the other holder is told in the same batch.
import { Hono } from 'hono';
import { gradeLabelOf, SwapBodySchema, type SwapResult } from '@vekt/shared';
import type { Env } from '../index';
import { body, fail, requireStaff, sessionEmail } from './access';
import { CLIMB_COLS, toClimb, type ClimbRow } from './dto';
import { localDay } from './assignment';
import { climbWithGym, type ClimbWithGym } from './climbs';
import { staffName } from './staff';
import { wallRope } from './ropes';
import { afterResponse, boardLink, noticeInserts, pushNotices, wallFacts, type NoticeDraft } from './notify';

export const swapRoutes = new Hono<{ Bindings: Env }>();

const colourName = async (db: D1Database, id: string | null) =>
  id ? ((await db.prepare('SELECT name FROM setter_colors WHERE id = ?').bind(id).first<{ name: string }>())?.name.toLowerCase() ?? 'unpainted') : 'unpainted';

swapRoutes.post('/climbs/swap', async (c) => {
  const db = c.env.DB;
  const b = await body(c, SwapBodySchema);
  await sessionEmail(c);
  if (b.a.id === b.b.id) return fail(c, 400, 'invalid');
  const [a, z] = await Promise.all([climbWithGym(db, b.a.id), climbWithGym(db, b.b.id)]);
  if (!a || !z) return fail(c, 404, 'climb_not_found');
  if (a.gym_id !== z.gym_id) return fail(c, 400, 'mixed_gyms');
  const me = await requireStaff(c, a.gym_id);
  if (a.claimed_by !== me.staffId && z.claimed_by !== me.staffId && me.role !== 'admin') return c.json({ error: 'not_yours', holder: await staffName(db, a.claimed_by ?? z.claimed_by) }, 403);
  if (a.set_status !== 'pending' || z.set_status !== 'pending') return fail(c, 409, 'not_pending');
  if (a.stripped_at != null || z.stripped_at != null) return fail(c, 409, 'stale');
  if (a.version !== b.a.version || z.version !== b.b.version) return fail(c, 409, 'stale');
  const gym = await db.prepare('SELECT timezone FROM gyms WHERE id = ?').bind(a.gym_id).first<{ timezone: string }>();
  const dates = await db.prepare('SELECT set_date FROM setter_sets WHERE id IN (?, ?)').bind(a.set_id, z.set_id).all<{ set_date: number }>();
  const days = new Set(dates.results.map((r) => localDay(r.set_date, gym!.timezone)));
  if (days.size > 1) return fail(c, 400, 'different_day');
  const date = [...days][0]!;
  const [ropeA, ropeZ] = await Promise.all([wallRope(db, a.wall_id), wallRope(db, z.wall_id)]);
  const kindA = ropeA?.kind ?? 'boulder';
  const kindZ = ropeZ?.kind ?? 'boulder';
  if (b.what === 'grade' && kindA !== kindZ) return fail(c, 400, 'mixed_kinds');

  const grades = b.what === 'grade';
  const now = Date.now();
  const column = grades ? 'grade' : 'color_id';
  const give = (from: ClimbWithGym) => (grades ? from.grade : from.color_id);
  const update = (row: ClimbWithGym, value: number | string | null) =>
    db.prepare(`UPDATE setter_climbs SET ${column} = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?`).bind(value, now, row.id, row.version);

  // Each holder other than the actor hears what their climb became, in their own words.
  const drafts: NoticeDraft[] = [];
  for (const [mine, theirs, kind, theirKind] of [[a, z, kindA, kindZ], [z, a, kindZ, kindA]] as const) {
    if (!mine.claimed_by || mine.claimed_by === me.staffId) continue;
    const facts = await wallFacts(db, mine.gym_id, mine.wall_id, me.staffId);
    const colour = await colourName(db, mine.color_id);
    const text = grades
      ? `${facts.who} swapped grades with your ${colour} ${gradeLabelOf(mine.grade, kind)} on ${facts.wall}: it's now ${gradeLabelOf(theirs.grade, theirKind)}`
      : `${facts.who} swapped colours with your ${colour} ${gradeLabelOf(mine.grade, kind)} on ${facts.wall}: it's now ${await colourName(db, theirs.color_id)}`;
    drafts.push({ staffId: mine.claimed_by, kind: 'edited', text, link: boardLink(facts.slug, date, mine.wall_id) });
  }
  const both = { sql: 'EXISTS (SELECT 1 FROM setter_climbs WHERE id = ? AND version = ?) AND EXISTS (SELECT 1 FROM setter_climbs WHERE id = ? AND version = ?)', args: [a.id, a.version + 1, z.id, z.version + 1] };
  const notices = noticeInserts(db, a.gym_id, me.staffId, drafts, both, now);

  try {
    await db.batch([
      // The batch's own guard: a climb saved, deleted, stripped or gone live since the read aborts everything through the CHECK.
      db
        .prepare(
          `INSERT INTO setter_guard (n) SELECT count(*) FROM json_each(?) j
           LEFT JOIN setter_climbs sc ON sc.id = json_extract(j.value, '$.id') AND sc.version = json_extract(j.value, '$.version')
             AND sc.deleted_at IS NULL AND sc.stripped_at IS NULL
             AND EXISTS (SELECT 1 FROM setter_sets ss WHERE ss.id = sc.set_id AND ss.status = 'pending')
           WHERE sc.id IS NULL`,
        )
        .bind(JSON.stringify([b.a, b.b])),
      db.prepare('DELETE FROM setter_guard'),
      update(a, give(z)),
      update(z, give(a)),
      ...notices.statements,
    ]);
  } catch (e) {
    if (e instanceof Error && /CHECK constraint failed/i.test(`${e.message} ${(e.cause as Error | undefined)?.message ?? ''}`)) return fail(c, 409, 'stale');
    throw e;
  }
  afterResponse(c, pushNotices(c.env, notices.ids));
  const { results } = await db.prepare(`SELECT ${CLIMB_COLS} FROM setter_climbs WHERE id IN (?, ?)`).bind(a.id, z.id).all<ClimbRow>();
  const byId = new Map(results.map((r) => [r.id, toClimb(r)]));
  const result: SwapResult = { a: byId.get(a.id)!, b: byId.get(z.id)! };
  return c.json(result);
});
