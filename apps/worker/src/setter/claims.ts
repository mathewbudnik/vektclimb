// Claims on a setting day's board: a setter claims a stretch of a wall and takes planned climbs (slots) into it. The server
// never lets two setters hold the same stretch or slot: each claim and take is one conditional statement, read from
// `meta.changes`, backed by a primary key (stretches) and a unique index (places).
import { Hono } from 'hono';
import { ClaimStretchSchema, ReleaseStretchSchema, MoveSchema, ClimbStyleSchema, SETTER_STATUS, TakeSchema, gradeLabelOf, isSectionSpot, pieceName, placeInSections, type CheckSlot, type GymSlug } from '@vekt/shared';
import type { Env } from '../index';
import { body, fail, requireStaff, type C, type GymRef, type Staff } from './access';
import { localDay } from './assignment';
import { loadDay } from './day';
import { climbWithGym, type ClimbWithGym } from './climbs';
import { wallSettings } from './due';
import { parseJson, requireVektRun } from './sets';
import { afterResponse, boardLink, checkBefore, noticeInserts, pushNotices, stretchName, warningDrafts, type Guard, type NoticeDraft } from './notify';
import { wallRope } from './ropes';
import { wallOf } from './wall';

export const claimRoutes = new Hono<{ Bindings: Env }>();

type SetCtx = { id: string; wall_id: string; set_date: number; status: string; gym: GymRef };

/** Swallows only the unique index's refusal of a filled place (as a take that changed nothing); anything else is a real error. */
const placeRefused = (e: unknown): { meta: { changes: number } } => {
  if (e instanceof Error && /UNIQUE constraint failed/i.test(`${e.message} ${(e.cause as Error | undefined)?.message ?? ''}`)) return { meta: { changes: 0 } };
  throw e;
};

const nameOf = async (db: D1Database, staffId: string | null): Promise<string> =>
  (staffId && (await db.prepare('SELECT name FROM setter_staff WHERE id = ?').bind(staffId).first<{ name: string }>())?.name) || 'Someone';

/** A pending set the caller may claim in: 404, 403, 409 `not_run_by_vekt` and 409 `not_pending` come from here. */
async function pendingSet(c: C, setId: string): Promise<{ set: SetCtx; me: Staff }> {
  const set = await c.env.DB
    .prepare(
      `SELECT s.id, s.wall_id, s.set_date, s.status, g.id AS gym_id, g.slug, g.name, g.timezone
       FROM setter_sets s JOIN gyms g ON g.id = s.gym_id WHERE s.id = ?`,
    )
    .bind(setId)
    .first<{ id: string; wall_id: string; set_date: number; status: string; gym_id: string; slug: string; name: string; timezone: string }>();
  if (!set) return fail(c, 404, 'set_not_found');
  const me = await requireStaff(c, set.gym_id);
  await requireVektRun(c, set.gym_id);
  if (set.status !== 'pending') return fail(c, 409, 'not_pending');
  return { set: { ...set, gym: { id: set.gym_id, slug: set.slug as GymSlug, name: set.name, timezone: set.timezone } }, me };
}

const dayOf = async (c: C, set: SetCtx, me: Staff) => c.json(await loadDay(c.env.DB, set.gym, localDay(set.set_date, set.gym.timezone), me.staffId));

const dateOf = (set: SetCtx) => localDay(set.set_date, set.gym.timezone);
/** "Mon 8 Dec" for a YYYY-MM-DD day. */
export const shortDay = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const wallNameOf = async (db: D1Database, set: SetCtx) =>
  pieceName(set.gym.slug as GymSlug, (await db.prepare('SELECT name FROM walls WHERE id = ?').bind(set.wall_id).first<{ name: string }>())?.name ?? 'the wall');

/** Runs the event's statements and the notices together, in one batch, then pushes the notices that landed. */
async function withNotices(c: C, set: SetCtx, actor: string, event: D1PreparedStatement[], drafts: NoticeDraft[], guard: Guard | null): Promise<D1Result[]> {
  const { statements, ids } = noticeInserts(c.env.DB, set.gym.id, actor, drafts, guard, Date.now());
  const results = await c.env.DB.batch([...event, ...statements]);
  afterResponse(c, pushNotices(c.env, ids));
  return results;
}

/** "red V4" (or "red 5.10a" on a rope wall). */
export async function climbText(db: D1Database, row: { color_id: string | null; grade: number | null; wall_id: string }): Promise<string> {
  const color = row.color_id ? (await db.prepare('SELECT name FROM setter_colors WHERE id = ?').bind(row.color_id).first<{ name: string }>())?.name : null;
  const rope = await wallRope(db, row.wall_id);
  return `${color?.toLowerCase() ?? 'unpainted'} ${gradeLabelOf(row.grade, rope?.kind ?? 'boulder')}`;
}

/** The climb with its set's gym, wall and status, as a pending-set claim route needs them. */
async function pendingClimb(c: C, id: string): Promise<{ row: ClimbWithGym; set: SetCtx; me: Staff }> {
  const row = await climbWithGym(c.env.DB, id);
  if (!row) return fail(c, 404, 'climb_not_found');
  const { set, me } = await pendingSet(c, row.set_id);
  return { row, set, me };
}

/** How many stretches the set's wall has (its slots over the stretch size), and the stretch size. */
async function stretchCount(db: D1Database, set: SetCtx): Promise<{ count: number; size: number }> {
  const [{ stretchSize }, n] = await Promise.all([
    wallSettings(db, set.wall_id),
    db.prepare('SELECT count(*) AS n FROM setter_climbs WHERE set_id = ? AND deleted_at IS NULL AND stripped_at IS NULL').bind(set.id).first<{ n: number }>(),
  ]);
  return { count: Math.ceil((n?.n ?? 0) / stretchSize), size: stretchSize };
}

type Pt = [number, number];

/**
 * A boulder wall's sections as the day shows them (round 4, track S): its line, its stretch size and how many stretches it
 * has, which is its slots over the stretch size or one past the last stretch still held, whichever is more. Null on a rope
 * wall, where a route's spot comes from its anchor, and on a wall with no line.
 */
async function sectionsFor(db: D1Database, setId: string, wallId: string): Promise<{ line: Pt[]; size: number; count: number; spot: (stretch: number, pos: number) => Pt } | null> {
  const [rope, wall, { stretchSize: size }, slots, last] = await Promise.all([
    wallRope(db, wallId),
    wallOf(db, wallId),
    wallSettings(db, wallId),
    db.prepare('SELECT count(*) AS n FROM setter_climbs WHERE set_id = ? AND deleted_at IS NULL AND stripped_at IS NULL').bind(setId).first<{ n: number }>(),
    db.prepare('SELECT max(n) AS n FROM setter_stretches WHERE set_id = ?').bind(setId).first<{ n: number | null }>(),
  ]);
  const line = wall ? (JSON.parse(wall.polyline_json) as Pt[]) : [];
  if (rope?.kind === 'rope' || line.length === 0) return null;
  const count = Math.max(Math.ceil((slots?.n ?? 0) / size), (last?.n ?? -1) + 1, 1);
  return { line, size, count, spot: (stretch, pos) => placeInSections(line, count, size, stretch, pos) };
}

/**
 * Gives every climb held in a stretch of this set its spot: the middle of its place in its section. A climb with no spot
 * gets one; a spot the app worked out under another stretch count (the plan changed since) is worked out again; a spot a
 * setter tapped is left where it is. Run after each claim, take, move and release, and safe to run at any time: track P
 * or a plan save may call it before reading spots. Versions don't move, so nobody's open sheet is refused over it; the
 * write time does, past every other write in the set, so the day and wall reads (whose rev carries the newest write) hand the
 * new spots to everyone polling.
 */
export async function placeHeld(db: D1Database, setId: string, wallId: string): Promise<void> {
  const s = await sectionsFor(db, setId, wallId);
  if (!s) return;
  const { results } = await db
    .prepare('SELECT id, stretch, pos, pin_x, pin_y FROM setter_climbs WHERE set_id = ? AND stretch IS NOT NULL AND pos >= 0 AND deleted_at IS NULL AND stripped_at IS NULL')
    .bind(setId)
    .all<{ id: string; stretch: number; pos: number; pin_x: number | null; pin_y: number | null }>();
  const at = Date.now();
  const writes = results.flatMap((c) => {
    const want = s.spot(c.stretch, c.pos);
    const has = c.pin_x != null && c.pin_y != null;
    if (has && c.pin_x === want[0] && c.pin_y === want[1]) return [];
    if (has && !isSectionSpot(s.line, s.size, c.stretch, c.pos, [c.pin_x!, c.pin_y!])) return [];
    // only while the climb is still at this place with the spot that was read
    return [
      db
        .prepare(
          `UPDATE setter_climbs SET pin_x = ?, pin_y = ?, updated_at = max((SELECT max(updated_at) FROM setter_climbs WHERE set_id = ?) + 1, ?)
           WHERE id = ? AND stretch = ? AND pos = ? AND pin_x IS ? AND pin_y IS ? AND EXISTS (SELECT 1 FROM setter_sets WHERE id = ? AND status = 'pending')`,
        )
        .bind(want[0], want[1], setId, at, c.id, c.stretch, c.pos, c.pin_x, c.pin_y, setId),
    ];
  });
  if (writes.length) await db.batch(writes);
}

/**
 * The one statement a take is: it moves the slot into (stretch, pos) only if nobody holds the slot and nobody holds that place.
 * `meta.changes` is 1 for the one setter who got it, 0 for everyone else.
 */
export const takeStatement = (db: D1Database, climbId: string, setId: string, staffId: string, stretch: number, pos: number, tag: string | null, at: number) =>
  db
    .prepare(
      `UPDATE setter_climbs SET claimed_by = ?, claimed_at = ?, stretch = ?, pos = ?, setter_ids_json = ?, tags_json = ?, version = version + 1, updated_at = ?
       WHERE id = ? AND claimed_by IS NULL AND deleted_at IS NULL AND stripped_at IS NULL
         AND EXISTS (SELECT 1 FROM setter_stretches WHERE set_id = ? AND n = ? AND staff_id = ?)
         AND EXISTS (SELECT 1 FROM setter_sets WHERE id = ? AND status = 'pending')
         AND NOT EXISTS (SELECT 1 FROM setter_climbs WHERE set_id = ? AND stretch = ? AND pos = ? AND deleted_at IS NULL)`,
    )
    .bind(staffId, at, stretch, pos, JSON.stringify([staffId]), JSON.stringify(tag ? [tag] : []), at, climbId, setId, stretch, staffId, setId, setId, stretch, pos);

/** The statement that empties a stretch's slots, but only those still held by the holder it was read for. */
export const stretchSlotsRelease = (db: D1Database, setId: string, n: number, holder: string, at: number) =>
  releaseWhere(db, 'set_id = ? AND stretch = ? AND claimed_by = ?', at, setId, n, holder);

/** Back in the pool as it was planned. */
const releaseWhere = (db: D1Database, where: string, at: number, ...args: (string | number)[]) =>
  db
    .prepare(
      `UPDATE setter_climbs SET claimed_by = NULL, claimed_at = NULL, stretch = NULL, pos = NULL, setter_ids_json = '[]', tags_json = '[]',
         pin_x = NULL, pin_y = NULL, status = 1, version = version + 1, updated_at = ?
       WHERE ${where}`,
    )
    .bind(at, ...args);

claimRoutes.post('/sets/:id/stretches/:n/claim', async (c) => {
  const db = c.env.DB;
  const { set, me } = await pendingSet(c, c.req.param('id'));
  const n = Number(c.req.param('n'));
  const { count } = await stretchCount(db, set);
  if (!Number.isInteger(n) || n < 0 || n >= count) return fail(c, 400, 'no_such_stretch');
  // No body at all is a claim for yourself; a head setter (admin) may name an active setter of the gym to assign it to.
  const text = (await c.req.text()).trim();
  const parsed = ClaimStretchSchema.safeParse(text ? parseJson(text) : {});
  if (!parsed.success) return fail(c, 400, 'invalid');
  const { staffId } = parsed.data;
  if (staffId && staffId !== me.staffId) {
    if (me.role !== 'admin') return fail(c, 403, 'admin_only');
    const active = await db.prepare('SELECT 1 AS ok FROM setter_staff WHERE id = ? AND gym_id = ? AND removed_at IS NULL').bind(staffId, set.gym.id).first();
    if (!active) return fail(c, 400, 'invalid');
  }
  const holder = staffId ?? me.staffId;
  // A head setter giving the stretch to someone else tells them, in the same batch as the claim, only if this claim made it.
  let drafts: NoticeDraft[] = [];
  if (holder !== me.staffId) {
    const date = dateOf(set);
    drafts = [{ staffId: holder, kind: 'assigned', text: `${await nameOf(db, me.staffId)} gave you ${stretchName(await wallRope(db, set.wall_id), n)} on ${await wallNameOf(db, set)} (${shortDay(date)})`, link: boardLink(set.gym.slug, date, set.wall_id) }];
  }
  const insert = async () => {
    const at = Date.now();
    // Only while the set is still planned: its plan may have been reset (resetPlan.ts) since the read.
    const stmt = db
      .prepare("INSERT INTO setter_stretches (set_id, n, staff_id, claimed_at) SELECT ?1, ?2, ?3, ?4 WHERE EXISTS (SELECT 1 FROM setter_sets WHERE id = ?1 AND status = 'pending') ON CONFLICT DO NOTHING")
      .bind(set.id, n, holder, at);
    if (!drafts.length) return stmt.run();
    const guard = { sql: 'EXISTS (SELECT 1 FROM setter_stretches WHERE set_id = ? AND n = ? AND staff_id = ? AND claimed_at = ?)', args: [set.id, n, holder, at] };
    return (await withNotices(c, set, me.staffId, [stmt], drafts, guard))[0]!;
  };
  const holderNow = () => db.prepare('SELECT staff_id FROM setter_stretches WHERE set_id = ? AND n = ?').bind(set.id, n).first<{ staff_id: string }>();
  if ((await insert()).meta.changes === 0) {
    let held = await holderNow();
    if (!held && (await insert()).meta.changes === 0) held = await holderNow(); // released in between: try once more
    if (!held) await pendingSet(c, set.id); // the plan went: refused as any set that isn't planned
    if (!held || held.staff_id !== holder) return c.json({ error: 'taken', holder: await nameOf(db, held?.staff_id ?? null) }, 409);
  }
  await placeHeld(db, set.id, set.wall_id);
  return dayOf(c, set, me);
});

claimRoutes.post('/sets/:id/stretches/:n/release', async (c) => {
  const db = c.env.DB;
  const { set, me } = await pendingSet(c, c.req.param('id'));
  const n = Number(c.req.param('n'));
  if (!Number.isInteger(n) || n < 0) return fail(c, 400, 'no_such_stretch');
  // No body releases as it always has; `unlessFinished` keeps a stretch with a finished boulder in it (the map board).
  const text = (await c.req.text()).trim();
  const parsed = ReleaseStretchSchema.safeParse(text ? parseJson(text) : {});
  if (!parsed.success) return fail(c, 400, 'invalid');
  const held = await db.prepare('SELECT staff_id FROM setter_stretches WHERE set_id = ? AND n = ?').bind(set.id, n).first<{ staff_id: string }>();
  if (held) {
    if (held.staff_id !== me.staffId && me.role !== 'admin') return fail(c, 403, 'not_yours');
    // The batch's own guard, checked in the write itself: a boulder finished in the stretch by now aborts the whole batch.
    const guard = parsed.data.unlessFinished
      ? [
          db
            .prepare('INSERT INTO setter_guard (n) SELECT count(*) FROM setter_climbs WHERE set_id = ? AND stretch = ? AND status >= ? AND deleted_at IS NULL AND stripped_at IS NULL')
            .bind(set.id, n, SETTER_STATUS.COMPLETE),
          db.prepare('DELETE FROM setter_guard'),
        ]
      : [];
    const event = [
      ...guard,
      stretchSlotsRelease(db, set.id, n, held.staff_id, Date.now()),
      db.prepare('DELETE FROM setter_stretches WHERE set_id = ? AND n = ? AND staff_id = ?').bind(set.id, n, held.staff_id),
    ];
    try {
      if (held.staff_id === me.staffId) await db.batch(event);
      else {
        const date = dateOf(set);
        const words = `${await nameOf(db, me.staffId)} released your ${stretchName(await wallRope(db, set.wall_id), n)} on ${await wallNameOf(db, set)} (${shortDay(date)}). Its climbs are back in the pool.`;
        await withNotices(c, set, me.staffId, event, [{ staffId: held.staff_id, kind: 'released', text: words, link: boardLink(set.gym.slug, date, set.wall_id) }], null);
      }
    } catch (e) {
      if (guard.length && e instanceof Error && /CHECK constraint failed/i.test(`${e.message} ${(e.cause as Error | undefined)?.message ?? ''}`)) return fail(c, 409, 'has_finished');
      throw e;
    }
    // letting go of a stretch past the end of a shrunk plan changes how many sections the wall has
    await placeHeld(db, set.id, set.wall_id);
  }
  return dayOf(c, set, me);
});

claimRoutes.post('/climbs/:id/take', async (c) => {
  const db = c.env.DB;
  const { row, set, me } = await pendingClimb(c, c.req.param('id'));
  const t = await body(c, TakeSchema);
  const mine = await db.prepare('SELECT staff_id FROM setter_stretches WHERE set_id = ? AND n = ?').bind(set.id, t.stretch).first<{ staff_id: string }>();
  if (mine?.staff_id !== me.staffId) return fail(c, 403, 'not_your_stretch');
  const { size } = await stretchCount(db, set);
  if (t.pos >= size) return fail(c, 400, 'invalid');
  // The warnings this take adds, for the setters they name, land with the take only if it went through.
  const date = dateOf(set);
  const check = await checkBefore(db, set.gym, date, me.staffId);
  const drafts = warningDrafts(check, placeSlot(row.id, me.staffId, t.stretch, t.pos, t.tag), me.staffId, (wallId) => boardLink(set.gym.slug, date, wallId));
  const guard = { sql: 'EXISTS (SELECT 1 FROM setter_climbs WHERE id = ? AND claimed_by = ? AND stretch = ? AND pos = ?)', args: [row.id, me.staffId, t.stretch, t.pos] };
  const res = await withNotices(c, set, me.staffId, [takeStatement(db, row.id, set.id, me.staffId, t.stretch, t.pos, t.tag, Date.now())], drafts, guard)
    .then((r) => r[0]!)
    .catch(placeRefused); // the unique index refused a place another take just filled
  if (res.meta.changes === 0) {
    const now = await db
      .prepare(
        `SELECT sc.claimed_by, sc.stretch, sc.pos, sc.stripped_at, ss.status AS set_status FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id
         WHERE sc.id = ? AND sc.deleted_at IS NULL`,
      )
      .bind(row.id)
      .first<{ claimed_by: string | null; stretch: number | null; pos: number | null; stripped_at: number | null; set_status: string }>();
    // A stripped slot keeps claimed_by as a record, so it is checked before anything keyed on the holder.
    if (!now || now.stripped_at != null) return fail(c, 404, 'climb_not_found');
    const again = now.claimed_by === me.staffId && now.stretch === t.stretch && now.pos === t.pos; // a retry of a take that went through
    if (!again) {
      if (now.set_status !== 'pending') return fail(c, 409, 'not_pending'); // published since the read
      if (now.claimed_by === me.staffId) return fail(c, 409, 'use_move'); // already hers, at another place
      if (now.claimed_by) return c.json({ error: 'taken', holder: await nameOf(db, now.claimed_by) }, 409);
      const stretchNow = await db.prepare('SELECT staff_id FROM setter_stretches WHERE set_id = ? AND n = ?').bind(set.id, t.stretch).first<{ staff_id: string }>();
      if (stretchNow?.staff_id !== me.staffId) return fail(c, 403, 'not_your_stretch');
      return fail(c, 409, 'place_full');
    }
  }
  // the climb's spot on the wall: nobody places a dot by hand
  await placeHeld(db, set.id, set.wall_id);
  return dayOf(c, set, me);
});

claimRoutes.post('/climbs/:id/release', async (c) => {
  const { row, set, me } = await pendingClimb(c, c.req.param('id'));
  if (row.claimed_by && row.claimed_by !== me.staffId && me.role !== 'admin') return fail(c, 403, 'not_yours');
  if (row.claimed_by) {
    const event = releaseWhere(c.env.DB, 'id = ? AND claimed_by = ?', Date.now(), row.id, row.claimed_by);
    if (row.claimed_by === me.staffId) await event.run();
    else {
      const date = dateOf(set);
      const text = `${await nameOf(c.env.DB, me.staffId)} put your ${await climbText(c.env.DB, row)} on ${await wallNameOf(c.env.DB, set)} back in the pool (${shortDay(date)})`;
      const guard = { sql: 'NOT EXISTS (SELECT 1 FROM setter_climbs WHERE id = ? AND claimed_by = ?)', args: [row.id, row.claimed_by] };
      await withNotices(c, set, me.staffId, [event], [{ staffId: row.claimed_by, kind: 'released', text, link: boardLink(set.gym.slug, date, set.wall_id) }], guard);
    }
  }
  return dayOf(c, set, me);
});

claimRoutes.post('/climbs/:id/move', async (c) => {
  const db = c.env.DB;
  const { row, set, me } = await pendingClimb(c, c.req.param('id'));
  const { pos } = await body(c, MoveSchema);
  if (row.claimed_by !== me.staffId || row.stretch == null || row.pos == null) return fail(c, 403, 'not_yours');
  const { size } = await stretchCount(db, set);
  if (pos >= size) return fail(c, 400, 'invalid');
  if (pos !== row.pos) {
    const other = await db
      .prepare('SELECT id, stretch, pos, pin_x, pin_y FROM setter_climbs WHERE set_id = ? AND stretch = ? AND pos = ? AND deleted_at IS NULL')
      .bind(set.id, row.stretch, pos)
      .first<{ id: string; stretch: number; pos: number; pin_x: number | null; pin_y: number | null }>();
    const at = Date.now();
    // A spot the app worked out follows the climb to its new place; one the setter tapped stays where they put it.
    const sections = await sectionsFor(db, set.id, set.wall_id);
    const follows = (c: { stretch: number | null; pos: number | null; pin_x: number | null; pin_y: number | null }) =>
      sections != null && (c.pin_x == null || c.pin_y == null || isSectionSpot(sections.line, sections.size, c.stretch!, c.pos!, [c.pin_x, c.pin_y]));
    const spotAt = (c: Parameters<typeof follows>[0], to: number): Pt | null => (follows(c) ? sections!.spot(row.stretch!, to) : null);
    const set_ = (id: string, to: number, from: number, spot: Pt | null = null) =>
      db
        .prepare(
          `UPDATE setter_climbs SET pos = ?, pin_x = coalesce(?, pin_x), pin_y = coalesce(?, pin_y), version = version + 1, updated_at = ?
           WHERE id = ? AND pos = ? AND claimed_by = ? AND stretch = ?`,
        )
        .bind(to, spot?.[0] ?? null, spot?.[1] ?? null, at, id, from, me.staffId, row.stretch);
    const date = dateOf(set);
    const check = await checkBefore(db, set.gym, date, me.staffId);
    const from = row.pos;
    const moved = (slots: CheckSlot[]) => slots.map((s) => (s.id === row.id ? { ...s, pos } : s.id === other?.id ? { ...s, pos: from } : s));
    const drafts = warningDrafts(check, moved, me.staffId, (wallId) => boardLink(set.gym.slug, date, wallId));
    const guard = { sql: 'EXISTS (SELECT 1 FROM setter_climbs WHERE id = ? AND pos = ? AND claimed_by = ?)', args: [row.id, pos, me.staffId] };
    try {
      // A swap parks this climb on place -1 first so the unique index never sees two on one place.
      await withNotices(c, set, me.staffId, other ? [set_(row.id, -1, row.pos), set_(other.id, row.pos, pos, spotAt(other, row.pos)), set_(row.id, pos, -1, spotAt(row, pos))] : [set_(row.id, pos, row.pos, spotAt(row, pos))], drafts, guard);
    } catch (e) {
      placeRefused(e);
      return fail(c, 409, 'place_full');
    }
    await placeHeld(db, set.id, set.wall_id);
  }
  return dayOf(c, set, me);
});

claimRoutes.post('/climbs/:id/style', async (c) => {
  const { row, set, me } = await pendingClimb(c, c.req.param('id'));
  const { tag } = await body(c, ClimbStyleSchema);
  if (row.claimed_by !== me.staffId) return fail(c, 403, 'not_yours');
  await c.env.DB
    .prepare('UPDATE setter_climbs SET tags_json = ?, version = version + 1, updated_at = ? WHERE id = ? AND claimed_by = ?')
    .bind(JSON.stringify(tag ? [tag] : []), Date.now(), row.id, me.staffId)
    .run();
  return dayOf(c, set, me);
});

/** The day's check slots with one pool slot taken into (stretch, pos) by `staffId`. */
const placeSlot = (id: string, staffId: string, stretch: number, pos: number, tag: string | null) => (slots: CheckSlot[]) =>
  slots.map((s) => (s.id === id ? { ...s, staffId, stretch, pos, tags: tag ? [tag] : [] } : s));
