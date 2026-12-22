// Resetting a wall (Plastic's wall reset): a new set planned from a colour × grade count grid, kept pending or put up
// straight away; filling in more climbs; adding one climb; publishing a pending set.
import { Hono } from 'hono';
import { z } from 'zod';
import { ChangeLiveSetSchema, DistributionSchema, NewClimbSchema, NewSetSchema, PublishSchema, SetEditSchema, type Distribution, type LiveSetChoices, type PublishProblem } from '@vekt/shared';
import type { Env } from '../index';
import { body, fail, requireStaff, type C } from './access';
import { dropDeletedClimbMedia } from './media';
import { noonOn } from './day';
import { CLIMB_COLS, loadSet, SET_COLS, toClimb, type ClimbRow, type SetRow } from './dto';
import { addLiveClimb, problemsOf, publishSet } from './publish';
import { wallRope } from './ropes';
import { wallOf } from './wall';
import { localDay } from './assignment';
import { climbText, shortDay } from './claims';
import { afterResponse, holderDrafts, noticeInserts, notifyNow, pushNotices, wallFacts, wallLink } from './notify';

export const setRoutes = new Hono<{ Bindings: Env }>();

/** Writes need the gym to be run in VEKT; otherwise the Plastic sync would overwrite them. */
export async function requireVektRun(c: C, gymId: string): Promise<void> {
  const g = await c.env.DB.prepare('SELECT run_by_vekt FROM setter_gyms WHERE gym_id = ?').bind(gymId).first<{ run_by_vekt: number }>();
  if (!g?.run_by_vekt) fail(c, 409, 'not_run_by_vekt');
}

/** The climbs a count grid asks for, colour by colour, easiest first, "none" (no grade) last. */
export function climbsOf(distribution: Distribution): { colorId: string; grade: number | null }[] {
  return distribution.flatMap(({ colorId, counts }) =>
    Object.entries(counts)
      .sort(([a], [b]) => (a === 'none' ? 99 : Number(a)) - (b === 'none' ? 99 : Number(b)))
      .flatMap(([g, n]) => Array.from({ length: n }, () => ({ colorId, grade: g === 'none' ? null : Number(g) }))),
  );
}

export async function checkColors(c: C, gymId: string, ids: string[]): Promise<void> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return;
  const { results } = await c.env.DB
    .prepare(`SELECT id FROM setter_colors WHERE gym_id = ? AND id IN (${unique.map(() => '?').join(',')})`)
    .bind(gymId, ...unique)
    .all<{ id: string }>();
  if (results.length !== unique.length) fail(c, 400, 'color_not_found');
}

/** The statements that insert blank climbs (status "Not set") into a setter set, keeping the grid's order, and their ids. */
export function climbInserts(db: D1Database, setId: string, wallId: string, rows: { colorId: string | null; grade: number | null }[], at: number) {
  const ids = rows.map(() => crypto.randomUUID());
  const insert = db.prepare(
    'INSERT INTO setter_climbs (id, set_id, wall_id, color_id, grade, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, ?)',
  );
  return { ids, statements: rows.map((r, i) => insert.bind(ids[i], setId, wallId, r.colorId, r.grade, at + i, at + i)) };
}

/** Insert blank climbs (status "Not set") into a setter set, keeping the grid's order; returns their ids. They are stamped after the set's newest row, so a tie in the clock never reorders them. */
export async function insertClimbs(db: D1Database, setId: string, wallId: string, rows: { colorId: string | null; grade: number | null }[], at: number) {
  const last = await db.prepare('SELECT max(created_at) AS newest FROM setter_climbs WHERE set_id = ?').bind(setId).first<{ newest: number | null }>();
  const { ids, statements } = climbInserts(db, setId, wallId, rows, Math.max(at, (last?.newest ?? -1) + 1));
  if (statements.length > 0) await db.batch(statements);
  return ids;
}

/** True for the refusal of a second pending set on one wall (the setter_sets_one_pending_uq index). */
export const isSecondPending = (e: unknown): boolean =>
  e instanceof Error && /UNIQUE constraint failed: setter_sets\.wall_id/i.test(`${e.message} ${(e.cause as Error | undefined)?.message ?? ''}`);

async function setWithGym(db: D1Database, id: string): Promise<SetRow | null> {
  return db.prepare(`SELECT ${SET_COLS} FROM setter_sets WHERE id = ?`).bind(id).first<SetRow>();
}

setRoutes.post('/walls/:id/sets', async (c) => {
  const db = c.env.DB;
  const wall = await wallOf(db, c.req.param('id'));
  if (!wall) return fail(c, 404, 'wall_not_found');
  const me = await requireStaff(c, wall.gym_id);
  await requireVektRun(c, wall.gym_id);
  const b = await body(c, NewSetSchema);
  await checkColors(c, wall.gym_id, b.distribution.map((d) => d.colorId));
  const pending = await db.prepare("SELECT 1 AS x FROM setter_sets WHERE wall_id = ? AND status = 'pending'").bind(wall.id).first();
  if (pending) return fail(c, 409, 'pending_exists');
  const rows = climbsOf(b.distribution);
  if (b.setNow && rows.length === 0) return fail(c, 409, 'nothing_to_put_up');
  if (b.setNow && rows.some((r) => r.grade === null)) return fail(c, 409, 'not_ready');

  const at = Date.now();
  const id = crypto.randomUUID();
  try {
    // The set and its climbs together: a set is never left half made.
    await db.batch([
      db
        .prepare(
          `INSERT INTO setter_sets (id, gym_id, wall_id, name, set_date, notes, status, created_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
        )
        .bind(id, wall.gym_id, wall.id, b.name, b.setDate, b.notes, me.userId, at),
      ...climbInserts(db, id, wall.id, rows, at).statements,
    ]);
  } catch (e) {
    if (isSecondPending(e)) return fail(c, 409, 'pending_exists'); // another pending set landed since the check
    throw e;
  }
  if (b.setNow && (await publishSet(c.env, id, at)).lost) {
    // Another publish of this wall is going up: "set now" didn't happen, so the set it made goes too.
    await db.batch([
      db.prepare("DELETE FROM setter_climbs WHERE set_id = ? AND EXISTS (SELECT 1 FROM setter_sets WHERE id = ? AND status = 'pending')").bind(id, id),
      db.prepare("DELETE FROM setter_sets WHERE id = ? AND status = 'pending'").bind(id),
    ]);
    return fail(c, 409, 'not_pending');
  }
  return c.json(await loadSet(db, (await setWithGym(db, id))!));
});

setRoutes.put('/sets/:id', async (c) => {
  const db = c.env.DB;
  const set = await setWithGym(db, c.req.param('id'));
  if (!set) return fail(c, 404, 'set_not_found');
  const me = await requireStaff(c, set.gym_id);
  await requireVektRun(c, set.gym_id);
  const b = await body(c, SetEditSchema);
  if (b.setDate !== undefined && set.status !== 'pending') return fail(c, 409, 'not_pending');
  const zone = b.setDate === undefined ? null : await db.prepare('SELECT timezone FROM gyms WHERE id = ?').bind(set.gym_id).first<{ timezone: string }>();
  // the same wall keeps its one pending set, so a move can't clash with another; a set published since the read stays where it is
  const noon = zone ? noonOn(b.setDate!, zone.timezone) : null;
  const update = db
    .prepare(`UPDATE setter_sets SET name = ?, notes = ?, set_date = coalesce(?, set_date) WHERE id = ? AND (? = 0 OR status = 'pending')`)
    .bind(b.name, b.notes, noon, set.id, zone ? 1 : 0);
  let res: D1Result;
  if (zone && localDay(set.set_date, zone.timezone) !== b.setDate) {
    // a move to another day tells everyone holding a stretch or slot on it
    const f = await wallFacts(db, set.gym_id, set.wall_id, me.staffId);
    const drafts = await holderDrafts(db, set.id, 'plan', `${f.who} moved ${f.wall} from ${shortDay(localDay(set.set_date, f.timezone))} to ${shortDay(b.setDate!)}`, `/setter/${f.slug}/day/${b.setDate}#wall-${set.wall_id}`);
    const { statements, ids } = noticeInserts(db, set.gym_id, me.staffId, drafts, { sql: "EXISTS (SELECT 1 FROM setter_sets WHERE id = ? AND set_date = ? AND status = 'pending')", args: [set.id, noon] }, Date.now());
    res = (await db.batch([update, ...statements]))[0]!;
    afterResponse(c, pushNotices(c.env, ids));
  } else res = await update.run();
  if (res.meta.changes === 0) return fail(c, 409, 'not_pending');
  return c.json(await loadSet(db, (await setWithGym(db, set.id))!));
});

setRoutes.post('/sets/:id/fill', async (c) => {
  const db = c.env.DB;
  const set = await setWithGym(db, c.req.param('id'));
  if (!set) return fail(c, 404, 'set_not_found');
  await requireStaff(c, set.gym_id);
  await requireVektRun(c, set.gym_id);
  if (set.status === 'past') return fail(c, 409, 'set_is_past');
  const { distribution } = await body(c, z.object({ distribution: DistributionSchema }));
  await checkColors(c, set.gym_id, distribution.map((d) => d.colorId));
  const at = Date.now();
  const ids = await insertClimbs(db, set.id, set.wall_id, climbsOf(distribution), at);
  if (set.status === 'current') for (const id of ids) await addLiveClimb(c.env, id, at);
  return c.json(await loadSet(db, set));
});

/** A request body's JSON, or null when it isn't JSON (the schema then refuses it). */
export const parseJson = (t: string): unknown => {
  try {
    return JSON.parse(t);
  } catch {
    return null;
  }
};

/** The climbs a per-wall publish would put up that have no grade or no colour, each named ("purple V?"). */
async function missingGradeOrColour(db: D1Database, set: SetRow, finishedOnly: boolean) {
  const { results } = await db
    .prepare(`SELECT ${CLIMB_COLS} FROM setter_climbs WHERE set_id = ? AND deleted_at IS NULL AND stripped_at IS NULL${finishedOnly ? ' AND status >= 5' : ''} ORDER BY created_at, id`)
    .bind(set.id)
    .all<ClimbRow>();
  const rope = await wallRope(db, set.wall_id);
  const out: { climbId: string; text: string; problems: PublishProblem[] }[] = [];
  for (const row of results) {
    const problems = problemsOf(row, rope, []).filter((p) => p === 'no_grade' || p === 'no_colour');
    if (problems.length) out.push({ climbId: row.id, text: await climbText(db, row), problems });
  }
  return out;
}

setRoutes.post('/sets/:id/publish', async (c) => {
  const db = c.env.DB;
  const set = await setWithGym(db, c.req.param('id'));
  if (!set) return fail(c, 404, 'set_not_found');
  const me = await requireStaff(c, set.gym_id);
  await requireVektRun(c, set.gym_id);
  if (set.status !== 'pending') return fail(c, 409, 'not_pending');
  const text = (await c.req.text()).trim(); // no body at all means publish everything
  const parsed = PublishSchema.safeParse(text ? parseJson(text) : {});
  if (!parsed.success) return fail(c, 400, 'invalid');
  const { finishedOnly, allFinished } = parsed.data;
  if (finishedOnly && allFinished) return fail(c, 400, 'invalid');
  if (allFinished) {
    // Another setter may have un-finished a boulder since the board last read: nothing is published or noticed.
    const open = await db
      .prepare('SELECT id FROM setter_climbs WHERE set_id = ? AND deleted_at IS NULL AND stripped_at IS NULL AND status < 5')
      .bind(set.id)
      .all<{ id: string }>();
    if (open.results.length) return c.json({ error: 'not_ready', climbs: [] }, 409);
  }
  if (finishedOnly) {
    // Publishing the finished deletes the rest from the set: nothing to publish is refused, and so is deleting a slot someone
    // else holds, unless the caller is an admin.
    const { results } = await db
      .prepare('SELECT status, claimed_by FROM setter_climbs WHERE set_id = ? AND deleted_at IS NULL AND stripped_at IS NULL')
      .bind(set.id)
      .all<{ status: number; claimed_by: string | null }>();
    if (!results.some((r) => r.status >= 5)) return fail(c, 409, 'nothing_finished');
    const others = [...new Set(results.filter((r) => r.status < 5 && r.claimed_by && r.claimed_by !== me.staffId).map((r) => r.claimed_by!))];
    if (others.length && me.role !== 'admin') {
      const { results: people } = await db
        .prepare(`SELECT name FROM setter_staff WHERE id IN (${others.map(() => '?').join(',')}) ORDER BY name`)
        .bind(...others)
        .all<{ name: string }>();
      const f = await wallFacts(db, set.gym_id, set.wall_id, me.staffId);
      const link = `${wallLink(f.slug, set.wall_id)}?set=${set.id}`;
      await notifyNow(c, set.gym_id, me.staffId, others.map((staffId) => ({ staffId, kind: 'refused' as const, text: `${f.who} tried to publish ${f.wall}, but your climbs there aren’t finished`, link })));
      return c.json({ error: 'not_yours', holders: people.map((p) => p.name) }, 403);
    }
  }
  // Round 4: nothing goes on the map without a grade and a colour. (A climb with no spot is still spread along the wall
  // here; publishing the day is the path that holds a spotless climb back.)
  const notReady = await missingGradeOrColour(db, set, !!finishedOnly);
  if (notReady.length) return c.json({ error: 'not_ready', climbs: notReady }, 409);
  const f = await wallFacts(db, set.gym_id, set.wall_id, me.staffId);
  const drafts = await holderDrafts(db, set.id, 'live', `${f.who} published ${f.wall}. It’s live on the map.`, wallLink(f.slug, set.wall_id));
  const { statements, ids } = noticeInserts(db, set.gym_id, me.staffId, drafts, { sql: "EXISTS (SELECT 1 FROM setter_sets WHERE id = ? AND status = 'current')", args: [set.id] }, Date.now());
  if ((await publishSet(c.env, set.id, Date.now(), { finishedOnly, extra: statements })).lost) return fail(c, 409, 'not_pending');
  if (finishedOnly) await dropDeletedClimbMedia(c.env, { setId: set.id }, Date.now()); // the climbs it deleted take their media
  afterResponse(c, pushNotices(c.env, ids));
  return c.json(await loadSet(db, (await setWithGym(db, set.id))!));
});

setRoutes.post('/climbs', async (c) => {
  const db = c.env.DB;
  const b = await body(c, NewClimbSchema);
  const set = await setWithGym(db, b.setId);
  if (!set) return fail(c, 404, 'set_not_found');
  await requireStaff(c, set.gym_id);
  await requireVektRun(c, set.gym_id);
  if (set.status === 'past') return fail(c, 409, 'set_is_past');
  if (b.colorId) await checkColors(c, set.gym_id, [b.colorId]);
  const at = Date.now();
  const [id] = await insertClimbs(db, set.id, set.wall_id, [{ colorId: b.colorId, grade: b.grade }], at);
  if (set.status === 'current') await addLiveClimb(c.env, id!, at);
  const row = await db.prepare(`SELECT ${CLIMB_COLS} FROM setter_climbs WHERE id = ?`).bind(id).first<ClimbRow>();
  return c.json(toClimb(row!));
});

// ---- changing the live set (wall settings, admins): put an older set back up ----

/** The wall's set that's up and its older sets, each with how many climbs it puts up: the ones that were on the map and
 *  aren't stripped or deleted (a climb a publish held back never went up, so it stays off). */
async function liveSetChoices(db: D1Database, wallId: string): Promise<LiveSetChoices> {
  const { results } = await db
    .prepare(
      `SELECT s.id, s.name, s.set_date, s.status,
         (SELECT count(*) FROM setter_climbs sc WHERE sc.set_id = s.id AND sc.deleted_at IS NULL AND sc.stripped_at IS NULL AND sc.live_climb_id IS NOT NULL) AS climbs
       FROM setter_sets s WHERE s.wall_id = ? AND s.deleted_at IS NULL AND s.status IN ('current', 'past') ORDER BY s.set_date DESC, s.created_at DESC`,
    )
    .bind(wallId)
    .all<{ id: string; name: string; set_date: number; status: 'current' | 'past'; climbs: number }>();
  const choice = (r: (typeof results)[number]) => ({ id: r.id, name: r.name, setDate: r.set_date, climbs: r.climbs });
  const up = results.find((r) => r.status === 'current');
  return { current: up ? choice(up) : null, past: results.filter((r) => r.status === 'past').map(choice) };
}

setRoutes.get('/walls/:id/live-set', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const wall = await wallOf(c.env.DB, c.req.param('id'));
  if (!wall) return fail(c, 404, 'wall_not_found');
  await requireStaff(c, wall.gym_id, 'admin');
  return c.json(await liveSetChoices(c.env.DB, wall.id));
});

/**
 * Put a past set back up, as a reset would (Plastic's Change Set): the set that's up comes down and is banked, and a new
 * live set opens with the older set's climbs. Ascents are never touched: each stays on the climbs row it was logged on.
 * `expectCurrent` must still be the set that's up, so the confirm the admin read is the change that happens.
 */
setRoutes.post('/walls/:id/live-set', async (c) => {
  const db = c.env.DB;
  const wall = await wallOf(db, c.req.param('id'));
  if (!wall) return fail(c, 404, 'wall_not_found');
  await requireStaff(c, wall.gym_id, 'admin');
  await requireVektRun(c, wall.gym_id);
  const b = await body(c, ChangeLiveSetSchema);
  const choices = await liveSetChoices(db, wall.id);
  if ((choices.current?.id ?? null) !== b.expectCurrent) return fail(c, 409, 'changed');
  if (choices.current?.id === b.setId) return fail(c, 409, 'not_past');
  const target = choices.past.find((s) => s.id === b.setId);
  if (!target) return fail(c, 404, 'set_not_found');
  if (target.climbs === 0) return fail(c, 409, 'nothing_to_put_up');
  const out = await publishSet(c.env, target.id, Date.now(), { wasLive: true, extra: [db.prepare('UPDATE setter_sets SET ended_at = NULL WHERE id = ?').bind(target.id)] });
  if (out.lost) return fail(c, 409, 'changed');
  return c.json(await liveSetChoices(db, wall.id));
});
