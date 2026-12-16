// Round 4, track W: swap the grade, the colour or everything of two climbs of one setting day. Both climbs name the version they were
// read at and trade in one batch with a guard, so a half swap can't land; the other holder is told in the same batch.
import { Hono } from 'hono';
import { ChangePairSchema, FinishedSchema, gradeLabelOf, MAX_BOULDER_GRADE, ROPE_GRADES, SETTER_STATUS, SwapBodySchema, type SwapResult } from '@vekt/shared';
import type { Env } from '../index';
import { body, fail, requireStaff, sessionEmail } from './access';
import { CLIMB_COLS, toClimb, type ClimbRow } from './dto';
import { localDay } from './assignment';
import { climbWithGym, type ClimbWithGym } from './climbs';
import { climbText } from './claims';
import { wallRope } from './ropes';
import { requireVektRun } from './sets';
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
  await requireVektRun(c, a.gym_id);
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
  if (b.what !== 'colour' && kindA !== kindZ) return fail(c, 400, 'mixed_kinds');

  const grades = b.what === 'grade';
  const now = Date.now();
  // 'all' trades the grade, the colour and the finished status together.
  const columns = b.what === 'all' ? 'grade = ?, color_id = ?, status = ?' : grades ? 'grade = ?' : 'color_id = ?';
  const give = (from: ClimbWithGym): (number | string | null)[] => (b.what === 'all' ? [from.grade, from.color_id, from.status] : grades ? [from.grade] : [from.color_id]);
  const update = (row: ClimbWithGym, from: ClimbWithGym) =>
    db.prepare(`UPDATE setter_climbs SET ${columns}, version = version + 1, updated_at = ? WHERE id = ? AND version = ?`).bind(...give(from), now, row.id, row.version);

  // Each holder other than the actor hears what their climb became, in their own words.
  const drafts: NoticeDraft[] = [];
  for (const [mine, theirs, kind, theirKind] of [[a, z, kindA, kindZ], [z, a, kindZ, kindA]] as const) {
    if (!mine.claimed_by || mine.claimed_by === me.staffId) continue;
    const facts = await wallFacts(db, mine.gym_id, mine.wall_id, me.staffId);
    const colour = await colourName(db, mine.color_id);
    const text = b.what === 'all'
      ? `${facts.who} swapped your ${colour} ${gradeLabelOf(mine.grade, kind)} on ${facts.wall} with a ${await colourName(db, theirs.color_id)} ${gradeLabelOf(theirs.grade, theirKind)}`
      : grades
      ? `${facts.who} swapped grades with your ${colour} ${gradeLabelOf(mine.grade, kind)} on ${facts.wall}: it's now ${gradeLabelOf(theirs.grade, theirKind)}`
      : `${facts.who} swapped colours with your ${colour} ${gradeLabelOf(mine.grade, kind)} on ${facts.wall}: it's now ${await colourName(db, theirs.color_id)}`;
    drafts.push({ staffId: mine.claimed_by, kind: 'edited', text, link: boardLink(facts.slug, date, mine.wall_id) });
  }
  const both = { sql: 'EXISTS (SELECT 1 FROM setter_climbs WHERE id = ? AND version = ?) AND EXISTS (SELECT 1 FROM setter_climbs WHERE id = ? AND version = ?)', args: [a.id, a.version + 1, z.id, z.version + 1] };
  const notices = noticeInserts(db, a.gym_id, me.staffId, drafts, both, now);

  try {
    const results = await db.batch([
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
      update(a, z),
      update(z, a),
      ...notices.statements,
    ]);
    if (results[2]!.meta.changes !== 1 || results[3]!.meta.changes !== 1) return fail(c, 409, 'stale');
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

// Any setter of the gym gives a climb of a planned set a new colour and grade; its holder is told.
swapRoutes.put('/climbs/:id/pair', async (c) => {
  const db = c.env.DB;
  const row = await climbWithGym(db, c.req.param('id'));
  if (!row) return fail(c, 404, 'climb_not_found');
  const me = await requireStaff(c, row.gym_id);
  await requireVektRun(c, row.gym_id);
  const b = await body(c, ChangePairSchema);
  if (row.set_status !== 'pending') return fail(c, 409, 'not_pending');
  if (row.stripped_at != null || row.version !== b.version) return fail(c, 409, 'stale');
  const colour = await db.prepare('SELECT retired_at FROM setter_colors WHERE id = ? AND gym_id = ?').bind(b.colorId, row.gym_id).first<{ retired_at: number | null }>();
  if (!colour) return fail(c, 400, 'color_not_found');
  if (colour.retired_at != null) return fail(c, 400, 'color_retired');
  const kind = (await wallRope(db, row.wall_id))?.kind === 'rope' ? 'rope' : 'boulder';
  const top = kind === 'rope' ? ROPE_GRADES.length - 1 : MAX_BOULDER_GRADE;
  if (b.grade != null && (b.grade < 0 || b.grade > top)) return fail(c, 400, 'bad_grade');

  const now = Date.now();
  const update = db
    .prepare(
      `UPDATE setter_climbs SET color_id = ?, grade = ?, version = version + 1, updated_at = ?
       WHERE id = ? AND version = ? AND deleted_at IS NULL AND stripped_at IS NULL
         AND EXISTS (SELECT 1 FROM setter_sets ss WHERE ss.id = setter_climbs.set_id AND ss.status = 'pending')
         AND EXISTS (SELECT 1 FROM setter_colors WHERE id = ? AND retired_at IS NULL)`,
    )
    .bind(b.colorId, b.grade, now, row.id, row.version, b.colorId);
  // Changing someone else's climb tells its holder, in the same batch and only if the change landed.
  const drafts: NoticeDraft[] = [];
  if (row.claimed_by && row.claimed_by !== me.staffId) {
    const facts = await wallFacts(db, row.gym_id, row.wall_id, me.staffId);
    const set = await db.prepare('SELECT set_date FROM setter_sets WHERE id = ?').bind(row.set_id).first<{ set_date: number }>();
    const next = await climbText(db, { color_id: b.colorId, grade: b.grade, wall_id: row.wall_id });
    drafts.push({ staffId: row.claimed_by, kind: 'edited', text: `${facts.who} changed your ${await climbText(db, row)} on ${facts.wall} to ${next}`, link: boardLink(facts.slug, localDay(set!.set_date, facts.timezone), row.wall_id) });
  }
  const notices = noticeInserts(db, row.gym_id, me.staffId, drafts, { sql: 'EXISTS (SELECT 1 FROM setter_climbs WHERE id = ? AND version = ?)', args: [row.id, row.version + 1] }, now);
  const [res] = await db.batch([update, ...notices.statements]);
  if (res!.meta.changes === 0) return fail(c, 409, 'stale');
  afterResponse(c, pushNotices(c.env, notices.ids));
  return c.json(toClimb((await climbWithGym(db, row.id))!));
});

// Any setter of the gym marks a placed, graded, coloured boulder of a planned set finished, or clears it; its holder is told.
swapRoutes.put('/climbs/:id/finished', async (c) => {
  const db = c.env.DB;
  const row = await climbWithGym(db, c.req.param('id'));
  if (!row) return fail(c, 404, 'climb_not_found');
  const me = await requireStaff(c, row.gym_id);
  await requireVektRun(c, row.gym_id);
  const b = await body(c, FinishedSchema);
  if (row.set_status !== 'pending') return fail(c, 409, 'not_pending');
  if (row.stripped_at != null || row.version !== b.version) return fail(c, 409, 'stale');
  const ready = row.color_id != null && row.grade != null && row.stretch != null && row.pos != null;
  if (b.finished && !ready) return fail(c, 409, 'not_ready');

  const now = Date.now();
  const update = db
    .prepare(
      `UPDATE setter_climbs SET status = ?, version = version + 1, updated_at = ?
       WHERE id = ? AND version = ? AND deleted_at IS NULL AND stripped_at IS NULL
         AND EXISTS (SELECT 1 FROM setter_sets ss WHERE ss.id = setter_climbs.set_id AND ss.status = 'pending')`,
    )
    .bind(b.finished ? SETTER_STATUS.COMPLETE : SETTER_STATUS.NOT_SET, now, row.id, row.version);
  // Finishing someone else's climb tells its holder, in the same batch and only if the change landed.
  const drafts: NoticeDraft[] = [];
  if (row.claimed_by && row.claimed_by !== me.staffId) {
    const facts = await wallFacts(db, row.gym_id, row.wall_id, me.staffId);
    const set = await db.prepare('SELECT set_date FROM setter_sets WHERE id = ?').bind(row.set_id).first<{ set_date: number }>();
    drafts.push({
      staffId: row.claimed_by,
      kind: 'edited',
      text: `${facts.who} marked your ${await climbText(db, row)} on ${facts.wall} ${b.finished ? 'finished' : 'not finished'}`,
      link: boardLink(facts.slug, localDay(set!.set_date, facts.timezone), row.wall_id),
    });
  }
  const notices = noticeInserts(db, row.gym_id, me.staffId, drafts, { sql: 'EXISTS (SELECT 1 FROM setter_climbs WHERE id = ? AND version = ?)', args: [row.id, row.version + 1] }, now);
  const [res] = await db.batch([update, ...notices.statements]);
  if (res!.meta.changes === 0) return fail(c, 409, 'stale');
  afterResponse(c, pushNotices(c.env, notices.ids));
  return c.json(toClimb((await climbWithGym(db, row.id))!));
});
