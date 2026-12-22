// The climb editor: PUT /api/setter/climbs/:id. Every edit names the version it was made from, so two setters
// saving the same climb can't silently overwrite each other (Plastic's worst bug, per the owner): the second gets 409.
import { Hono } from 'hono';
import { BulkTagSchema, ClimbEditSchema, EditManySchema, isBuiltinKey, type BulkTagResult, type MoveWalls } from '@vekt/shared';
import type { Env } from '../index';
import { body, fail, requireStaff, sessionEmail } from './access';
import { CLIMB_COLS, toClimb, type ClimbRow } from './dto';
import { mirrorStatement } from './mirror';
import { addFinishedClimb } from './publish';
import { checkTags } from './tagCheck';
import { listTags } from './tags';
import { staffName } from './staff';
import { localDay } from './assignment';
import { climbText, shortDay } from './claims';
import { afterResponse, boardLink, noticeInserts, pushNotices, wallFacts, type NoticeDraft } from './notify';
import { NOT_RETIRED_SQL, WALL_NAME_SQL } from './admin';
import { gymWallRopes } from './ropes';
import { labelPoint, wallOf } from './wall';
import { requireVektRun } from './sets';

export const climbRoutes = new Hono<{ Bindings: Env }>();

export type ClimbWithGym = ClimbRow & { gym_id: string; set_status: string };

export async function climbWithGym(db: D1Database, id: string): Promise<ClimbWithGym | null> {
  return db
    .prepare(
      `SELECT ${CLIMB_COLS.split(',').map((col) => `sc.${col.trim()}`).join(', ')}, ss.gym_id, ss.status AS set_status
       FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id WHERE sc.id = ? AND sc.deleted_at IS NULL`,
    )
    .bind(id)
    .first<ClimbWithGym>();
}

type MoveTarget = { wallId: string; name: string; setId: string; liveSetId: string | null };

/**
 * Where a climb can move (crew notes 2026-12-09, item 1): the gym's other walls of the same kind (boulder or rope) with a
 * set of the same status as the climb's (planned or up), set the same day in the gym's calendar. A live climb needs a
 * wall whose set is on the map too. Stripped climbs and climbs of past sets stay where they are.
 */
export async function moveTargets(db: D1Database, row: ClimbWithGym): Promise<MoveTarget[]> {
  if (row.stripped_at != null || row.set_status === 'past') return [];
  const own = await db
    .prepare('SELECT ss.set_date, g.timezone FROM setter_sets ss JOIN gyms g ON g.id = ss.gym_id WHERE ss.id = ?')
    .bind(row.set_id)
    .first<{ set_date: number; timezone: string }>();
  if (!own) return [];
  const { results } = await db
    .prepare(
      `SELECT s.id, s.wall_id, s.set_date, s.live_set_id, ${WALL_NAME_SQL} AS name FROM setter_sets s JOIN walls w ON w.id = s.wall_id
       WHERE s.gym_id = ? AND s.status = ? AND s.wall_id != ? AND s.deleted_at IS NULL AND ${NOT_RETIRED_SQL} ORDER BY w.display_order, name`,
    )
    .bind(row.gym_id, row.set_status, row.wall_id)
    .all<{ id: string; wall_id: string; set_date: number; live_set_id: string | null; name: string }>();
  const kinds = await gymWallRopes(db, row.gym_id);
  const kind = (wallId: string) => kinds.get(wallId)?.kind ?? 'boulder';
  const day = localDay(own.set_date, own.timezone);
  return results
    .filter((s) => localDay(s.set_date, own.timezone) === day && kind(s.wall_id) === kind(row.wall_id) && (!row.live_climb_id || s.live_set_id))
    .map((s) => ({ wallId: s.wall_id, name: s.name, setId: s.id, liveSetId: s.live_set_id }));
}

/** A live climb climbers have logged stays on its wall: each send holds the wall and set it was logged on (territory). */
const LOGGED_SQL = 'EXISTS (SELECT 1 FROM ascents WHERE climb_id = ?)';
async function logged(db: D1Database, row: ClimbWithGym): Promise<boolean> {
  if (!row.live_climb_id) return false;
  return !!(await db.prepare(`SELECT ${LOGGED_SQL} AS x`).bind(row.live_climb_id).first<{ x: number }>())?.x;
}

/** What an edit changed, in the editor's words: "status, styles". Empty when nothing a setter would notice moved. */
export function changedFields(row: ClimbRow, e: { wallId?: string; status: number; tags: string[]; pin: [number, number] | null; setterIds: string[]; notes: string | null; name: string | null; risk: number; intensity: number; complexity: number; gem: boolean; benchmark: boolean; points: number | null; dateSet: number | null }): string[] {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const out: string[] = [];
  if (e.wallId && e.wallId !== row.wall_id) out.push('wall');
  if (row.status !== e.status) out.push('status');
  if (!same([row.pin_x, row.pin_y], [e.pin?.[0] ?? null, e.pin?.[1] ?? null])) out.push('spot');
  if (!same(JSON.parse(row.tags_json), e.tags)) out.push('styles');
  if (!same(JSON.parse(row.setter_ids_json), e.setterIds)) out.push('setters');
  if ((row.notes ?? null) !== e.notes) out.push('notes');
  if ((row.name ?? null) !== e.name) out.push('name');
  if (row.risk !== e.risk || row.intensity !== e.intensity || row.complexity !== e.complexity) out.push('scores');
  if (!!row.gem !== e.gem || !!row.benchmark !== e.benchmark || (row.points ?? null) !== e.points) out.push('gem, benchmark or points');
  if ((row.date_set ?? null) !== e.dateSet) out.push('date set');
  return out;
}

/** In a pending set, the holder of a climb someone else just edited (a head setter stepping in) is told what changed. */
async function editedDraft(db: D1Database, row: ClimbWithGym, actor: string, what: string[]): Promise<NoticeDraft[]> {
  if (row.set_status !== 'pending' || !row.claimed_by || row.claimed_by === actor || !what.length) return [];
  const facts = await wallFacts(db, row.gym_id, row.wall_id, actor);
  const set = await db.prepare('SELECT set_date FROM setter_sets WHERE id = ?').bind(row.set_id).first<{ set_date: number }>();
  const date = localDay(set!.set_date, facts.timezone);
  const text = `${facts.who} edited your ${await climbText(db, row)} on ${facts.wall} (${shortDay(date)}): ${what.join(', ')}`;
  return [{ staffId: row.claimed_by, kind: 'edited', text, link: boardLink(facts.slug, date, row.wall_id) }];
}

/** The ids given that are not an active staff member of the gym (setter reports count by these ids). */
async function notStaff(db: D1Database, gymId: string, ids: string[]): Promise<string[]> {
  const want = [...new Set(ids)];
  if (!want.length) return [];
  const { results } = await db
    .prepare('SELECT id FROM setter_staff WHERE gym_id = ? AND removed_at IS NULL AND id IN (SELECT value FROM json_each(?))')
    .bind(gymId, JSON.stringify(want))
    .all<{ id: string }>();
  const staff = new Set(results.map((r) => r.id));
  return want.filter((id) => !staff.has(id));
}

type TagRow = {
  id: string; gym_id: string; set_status: string; claimed_by: string | null; stripped_at: number | null;
  tags_json: string; version: number; live_climb_id: string | null;
};

// Tag many climbs: one read for all ids, one batch for every change. Climbs that can't be tagged are reported, not an error.
climbRoutes.post('/climbs/tag', async (c) => {
  const db = c.env.DB;
  const b = await body(c, BulkTagSchema);
  await sessionEmail(c); // signed out is 401 before anything else is said
  const ids = [...new Set(b.ids)];
  const { results } = await db
    .prepare(
      `SELECT sc.id, ss.gym_id, ss.status AS set_status, sc.claimed_by, sc.stripped_at, sc.tags_json, sc.version, sc.live_climb_id
       FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id
       WHERE sc.id IN (SELECT value FROM json_each(?)) AND sc.deleted_at IS NULL`,
    )
    .bind(JSON.stringify(ids))
    .all<TagRow>();
  const gyms = [...new Set(results.map((r) => r.gym_id))];
  if (gyms.length > 1) return fail(c, 400, 'mixed_gyms');
  const result: BulkTagResult = { changed: [], skipped: [], saved: [] };
  if (gyms.length === 0) {
    result.skipped = ids.map((id) => ({ id, reason: 'not_found' }));
    return c.json(result);
  }
  const me = await requireStaff(c, gyms[0]!);
  await requireVektRun(c, gyms[0]!);
  // Every key to add must be a live tag at the gym; one read (skipped when all are skills, which no gym can retire),
  // and nothing is written if one isn't.
  if (b.add.some((t) => !isBuiltinKey(t))) {
    const live = new Set((await listTags(db, gyms[0]!)).filter((t) => !t.retired).map((t) => t.key));
    const unknown = b.add.find((t) => !live.has(t));
    if (unknown) return c.json({ error: 'unknown_tag', tag: unknown }, 400);
  }
  const byId = new Map(results.map((r) => [r.id, r]));
  const now = Date.now();
  const statements: D1PreparedStatement[] = [];
  const updateAt = new Map<string, number>(); // id -> index of its setter_climbs UPDATE in the batch
  const nextTags = new Map<string, string[]>();
  for (const id of ids) {
    const r = byId.get(id);
    // Stripped climbs and climbs in past sets are out of reach.
    if (!r || r.stripped_at != null || r.set_status === 'past') {
      result.skipped.push({ id, reason: 'not_found' });
      continue;
    }
    if (r.set_status === 'pending' && r.claimed_by && r.claimed_by !== me.staffId && me.role !== 'admin') {
      result.skipped.push({ id, reason: 'not_yours' });
      continue;
    }
    const had = JSON.parse(r.tags_json) as string[];
    const kept = had.filter((t) => !b.remove.includes(t));
    const next = [...new Set([...kept, ...b.add])];
    if (next.length === had.length && next.every((t, i) => t === had[i])) continue;
    // The climb editor's cap: nothing is written when one climb would go past it.
    if (next.length > 30) return c.json({ error: 'invalid', field: 'tags' }, 400);
    nextTags.set(id, next);
    const tags_json = JSON.stringify(next);
    updateAt.set(id, statements.length);
    statements.push(
      db.prepare('UPDATE setter_climbs SET tags_json = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?').bind(tags_json, now, id, r.version),
    );
    // A live climb on the map takes the new tags only if our save is the one now on the setter climb (same version
    // and same tags), so a save that slipped in between never leaves the map and the setter row disagreeing. Only
    // the tags move, so no colour lookup is needed.
    if (r.live_climb_id) {
      statements.push(
        db
          .prepare('UPDATE climbs SET style_tags_json = ? WHERE id = ? AND EXISTS (SELECT 1 FROM setter_climbs WHERE id = ? AND version = ? AND tags_json = ?)')
          .bind(JSON.stringify(next.filter(isBuiltinKey)), r.live_climb_id, id, r.version + 1, tags_json),
      );
    }
  }
  // A head setter tagging climbs others hold: each holder is told, guarded on that climb's save landing.
  const told: string[] = [];
  for (const [id] of updateAt) {
    const r = byId.get(id)!;
    if (r.set_status !== 'pending' || !r.claimed_by || r.claimed_by === me.staffId) continue;
    const drafts = await editedDraft(db, (await climbWithGym(db, id))!, me.staffId, ['styles']);
    const notices = noticeInserts(db, r.gym_id, me.staffId, drafts, { sql: 'EXISTS (SELECT 1 FROM setter_climbs WHERE id = ? AND version = ?)', args: [id, r.version + 1] }, now);
    statements.push(...notices.statements);
    told.push(...notices.ids);
  }
  if (statements.length) {
    const done = await db.batch(statements);
    afterResponse(c, pushNotices(c.env, told));
    // A climb someone else saved since we read it wasn't touched (and its mirror did nothing): report it.
    for (const [id, i] of updateAt) {
      if (done[i]!.meta.changes > 0) {
        result.changed.push(id);
        result.saved.push({ id, version: byId.get(id)!.version + 1, tags: nextTags.get(id)! });
      } else result.skipped.push({ id, reason: 'stale' });
    }
  }
  return c.json(result);
});

climbRoutes.get('/climbs/:id', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  await sessionEmail(c);
  const row = await climbWithGym(c.env.DB, c.req.param('id'));
  if (!row) return fail(c, 404, 'climb_not_found');
  await requireStaff(c, row.gym_id);
  return c.json(toClimb(row));
});

climbRoutes.get('/climbs/:id/walls', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  await sessionEmail(c);
  const row = await climbWithGym(c.env.DB, c.req.param('id'));
  if (!row) return fail(c, 404, 'climb_not_found');
  await requireStaff(c, row.gym_id);
  const out: MoveWalls = { walls: (await moveTargets(c.env.DB, row)).map((t) => ({ id: t.wallId, name: t.name })), logged: await logged(c.env.DB, row) };
  return c.json(out);
});

climbRoutes.put('/climbs/:id', async (c) => {
  const db = c.env.DB;
  await sessionEmail(c);
  const id = c.req.param('id');
  const row = await climbWithGym(db, id);
  if (!row) return fail(c, 404, 'climb_not_found');
  const me = await requireStaff(c, row.gym_id);
  await requireVektRun(c, row.gym_id);
  // As in bulk edit: a past set's climbs are history, and a stripped climb is off the wall.
  if (row.set_status === 'past' || row.stripped_at != null) return fail(c, 409, 'not_editable');
  const e = await body(c, ClimbEditSchema);
  const unknownTag = await checkTags(db, row.gym_id, e.tags, JSON.parse(row.tags_json) as string[]);
  if (unknownTag) return c.json({ error: 'unknown_tag', tag: unknownTag }, 400);
  // In a pending set the day's plan owns colour and grade, and a taken slot belongs to its holder (an admin may step in).
  // The holder always stays among the setters. A current set keeps round 1's rules.
  const pending = row.set_status === 'pending';
  if (pending && row.claimed_by && row.claimed_by !== me.staffId && me.role !== 'admin') return c.json({ error: 'not_yours', holder: await staffName(db, row.claimed_by) }, 403);
  if (pending && (e.colorId !== row.color_id || e.grade !== row.grade)) return fail(c, 409, 'planned_in_day');
  const setterIds = pending && row.claimed_by && !e.setterIds.includes(row.claimed_by) ? [row.claimed_by, ...e.setterIds] : e.setterIds;
  // A setter already credited on the climb stays creditable after leaving the team; anyone new must be on it.
  const had = JSON.parse(row.setter_ids_json) as string[];
  if ((await notStaff(db, row.gym_id, e.setterIds)).some((s) => !had.includes(s))) return fail(c, 400, 'setter_not_found');
  if (e.colorId) {
    const ok = await db.prepare('SELECT 1 AS x FROM setter_colors WHERE id = ? AND gym_id = ?').bind(e.colorId, row.gym_id).first();
    if (!ok) return fail(c, 400, 'color_not_found');
  }
  // A move takes the climb to that wall's set of the same day. Its spot, its place in a stretch, its claim and its
  // anchor belong to the old wall, so they are left behind; setters, status, tags and the rest go with it.
  let move: MoveTarget | null = null;
  if (e.wallId && e.wallId !== row.wall_id) {
    if (row.stripped_at != null) return fail(c, 409, 'not_editable');
    move = (await moveTargets(db, row)).find((t) => t.wallId === e.wallId) ?? null;
    if (!move) return fail(c, 409, 'wall_not_in_day');
    if (await logged(db, row)) return fail(c, 409, 'logged');
  }
  const pin = move ? null : e.pin;
  const next = {
    live_climb_id: row.stripped_at == null ? row.live_climb_id : null,
    color_id: e.colorId,
    grade: e.grade,
    pin_x: pin?.[0] ?? null,
    pin_y: pin?.[1] ?? null,
    tags_json: JSON.stringify(e.tags),
  };
  const update = db
    .prepare(
      `UPDATE setter_climbs SET color_id = ?, grade = ?, status = ?, setter_ids_json = ?, tags_json = ?, risk = ?, intensity = ?,
         complexity = ?, notes = ?, name = ?, gem = ?, benchmark = ?, points = ?, pin_x = ?, pin_y = ?, date_set = ?,
         ${move ? 'set_id = ?, wall_id = ?, stretch = NULL, pos = NULL, claimed_by = NULL, claimed_at = NULL, anchor = NULL,' : ''}
         version = version + 1, updated_at = ?
       WHERE id = ? AND version = ?${move && row.live_climb_id ? ` AND NOT ${LOGGED_SQL}` : ''}`,
    )
    .bind(
      e.colorId, e.grade, e.status, JSON.stringify(setterIds), next.tags_json, e.risk, e.intensity, e.complexity, e.notes, e.name,
      e.gem ? 1 : 0, e.benchmark ? 1 : 0, e.points, next.pin_x, next.pin_y, e.dateSet, ...(move ? [move.setId, move.wallId] : []), Date.now(), id, e.version,
      ...(move && row.live_climb_id ? [row.live_climb_id] : []),
    );
  // A live climb goes to the new wall's live set, after its last climb, at the wall's label until it is placed again
  // (the map needs a spot). Only if the save above landed: the new version on the new set (a version match alone could be
  // someone else's save that beat this one).
  const statements: D1PreparedStatement[] = [update];
  if (move && next.live_climb_id && move.liveSetId) {
    const at = labelPoint((await wallOf(db, move.wallId))!);
    statements.push(
      db
        .prepare(
          `UPDATE climbs SET set_id = ?, spatial_index = (SELECT coalesce(max(spatial_index), -1) + 1 FROM climbs WHERE set_id = ?), pin_x = ?, pin_y = ?
           WHERE id = ? AND EXISTS (SELECT 1 FROM setter_climbs WHERE id = ? AND version = ? AND set_id = ?)`,
        )
        .bind(move.liveSetId, move.liveSetId, at[0], at[1], next.live_climb_id, id, e.version + 1, move.setId),
    );
  }
  // The holder hears about it in the same batch, and only if this save is the one that landed.
  const drafts = await editedDraft(db, row, me.staffId, changedFields(row, e));
  // A move's notice also checks the new set, so a refused move never tells the holder their climb moved.
  const landed = move
    ? { sql: 'EXISTS (SELECT 1 FROM setter_climbs WHERE id = ? AND version = ? AND set_id = ?)', args: [id, e.version + 1, move.setId] }
    : { sql: 'EXISTS (SELECT 1 FROM setter_climbs WHERE id = ? AND version = ?)', args: [id, e.version + 1] };
  const notices = noticeInserts(db, row.gym_id, me.staffId, drafts, landed, Date.now());
  statements.push(...notices.statements);
  const [res] = await db.batch(statements);
  if (res!.meta.changes === 0) return fail(c, 409, 'stale');
  afterResponse(c, pushNotices(c.env, notices.ids));
  // Only a save that went through reaches the live climb, and only while it is still the newest save: if another
  // setter saved again meanwhile, their own write carries their values.
  const mirror = await mirrorStatement(db, next, { id, version: e.version + 1 });
  if (mirror) await mirror.run();
  await addFinishedClimb(c.env, row, next, Date.now());
  return c.json(toClimb((await climbWithGym(db, id))!));
});

// Bulk edit (round 3, track A): one change (status, colour, grade, setters, date set) to many climbs, all or none. Each climb
// names the version it was read at; if any moved since, nothing is written and the answer is 409 `stale`. The same rules as
// the climb editor: colour and grade of a planned set are the plan's, and a taken slot is its holder's (or an admin's).
climbRoutes.post('/climbs/edit-many', async (c) => {
  const db = c.env.DB;
  const b = await body(c, EditManySchema);
  await sessionEmail(c);
  const ids = [...new Set(b.climbs.map((x) => x.id))];
  if (ids.length !== b.climbs.length) return fail(c, 400, 'invalid');
  const { results } = await db
    .prepare(
      `SELECT ${CLIMB_COLS.split(',').map((col) => `sc.${col.trim()}`).join(', ')}, ss.gym_id, ss.status AS set_status
       FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id WHERE sc.id IN (SELECT value FROM json_each(?)) AND sc.deleted_at IS NULL`,
    )
    .bind(JSON.stringify(ids))
    .all<ClimbWithGym>();
  const gyms = [...new Set(results.map((r) => r.gym_id))];
  if (gyms.length > 1) return fail(c, 400, 'mixed_gyms');
  if (results.length !== ids.length || gyms.length === 0) return fail(c, 404, 'climb_not_found');
  const me = await requireStaff(c, gyms[0]!);
  await requireVektRun(c, gyms[0]!);
  const s = b.set;
  if (results.some((r) => r.set_status === 'past' || r.stripped_at != null)) return fail(c, 409, 'not_editable');
  if (results.some((r) => r.set_status === 'pending') && (s.colorId !== undefined || s.grade !== undefined)) return fail(c, 409, 'planned_in_day');
  const theirs = results.find((r) => r.set_status === 'pending' && r.claimed_by && r.claimed_by !== me.staffId && me.role !== 'admin');
  if (theirs) return c.json({ error: 'not_yours', holder: await staffName(db, theirs.claimed_by) }, 403);
  if (s.colorId) {
    const ok = await db.prepare('SELECT 1 AS x FROM setter_colors WHERE id = ? AND gym_id = ?').bind(s.colorId, gyms[0]).first();
    if (!ok) return fail(c, 400, 'color_not_found');
  }
  if (s.setterIds) {
    const gone = await notStaff(db, gyms[0]!, s.setterIds);
    if (results.some((r) => gone.some((g) => !(JSON.parse(r.setter_ids_json) as string[]).includes(g)))) return fail(c, 400, 'setter_not_found');
  }
  const asked = new Map(b.climbs.map((x) => [x.id, x.version]));
  if (results.some((r) => r.version !== asked.get(r.id))) return fail(c, 409, 'stale');

  const now = Date.now();
  const statements: D1PreparedStatement[] = [
    // The batch's own guard: a climb saved (or deleted) since the read makes the count non-zero and rolls everything back.
    db
      .prepare(
        `INSERT INTO setter_guard (n) SELECT count(*) FROM json_each(?) j
         LEFT JOIN setter_climbs sc ON sc.id = json_extract(j.value, '$.id') AND sc.version = json_extract(j.value, '$.version') AND sc.deleted_at IS NULL
         WHERE sc.id IS NULL`,
      )
      .bind(JSON.stringify(b.climbs)),
    db.prepare('DELETE FROM setter_guard'),
  ];
  for (const r of results) {
    // The holder of a taken slot always stays among its setters.
    const setterIds = s.setterIds && r.set_status === 'pending' && r.claimed_by && !s.setterIds.includes(r.claimed_by) ? [r.claimed_by, ...s.setterIds] : s.setterIds;
    const next = {
      status: s.status ?? r.status,
      color_id: s.colorId !== undefined ? s.colorId : r.color_id,
      grade: s.grade !== undefined ? s.grade : r.grade,
      setter_ids_json: setterIds ? JSON.stringify(setterIds) : r.setter_ids_json,
      date_set: s.dateSet !== undefined ? s.dateSet : r.date_set,
    };
    statements.push(
      db
        .prepare(
          `UPDATE setter_climbs SET status = ?, color_id = ?, grade = ?, setter_ids_json = ?, date_set = ?, version = version + 1, updated_at = ?
           WHERE id = ? AND version = ?`,
        )
        .bind(next.status, next.color_id, next.grade, next.setter_ids_json, next.date_set, now, r.id, r.version),
    );
    if (s.colorId !== undefined || s.grade !== undefined) {
      const mirror = await mirrorStatement(db, { live_climb_id: r.live_climb_id, color_id: next.color_id, grade: next.grade, pin_x: r.pin_x, pin_y: r.pin_y, tags_json: r.tags_json });
      if (mirror) statements.push(mirror);
    }
  }
  try {
    await db.batch(statements);
  } catch (e) {
    if (e instanceof Error && /CHECK constraint failed/i.test(`${e.message} ${(e.cause as Error | undefined)?.message ?? ''}`)) return fail(c, 409, 'stale');
    throw e;
  }
  for (const r of results) await addFinishedClimb(c.env, r, { grade: s.grade !== undefined ? s.grade : r.grade, color_id: s.colorId !== undefined ? s.colorId : r.color_id }, now);
  const { results: after } = await db
    .prepare(`SELECT ${CLIMB_COLS} FROM setter_climbs WHERE id IN (SELECT value FROM json_each(?))`)
    .bind(JSON.stringify(ids))
    .all<ClimbRow>();
  return c.json({ climbs: after.map(toClimb) });
});
