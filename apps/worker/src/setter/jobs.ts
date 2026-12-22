// The setting day's pieces of work (docs/plan/setting-day.md). Stripping only hides climbs; the wall's set stays open until
// Publish, so putting them back is exact. Who may change what is `editJob` (shared); this file saves it and moves climbs.
import { Hono } from 'hono';
import { editJob, holderOf, isSpotSet, JobEditSchema, NewJobSchema, pieceName, sectionsIn, SETTER_STATUS, SetClimbSchema, spotsSet, swapDocs, SwapSchema, swapStands, type GymSlug, type JobDoc, type JobsRead, type JobSpot, type SetterJob, type SwapSide } from '@vekt/shared';
import type { Env } from '../index';
import { endSetAndBank, startNewSet } from '../sets/lifecycle';
import { notifyRoom } from '../sets/fresh';
import { dropRecaps, putBackStatements } from '../sets/putBack';
import { body, fail, gymOf, requireStaff, type C, type GymRef, type Staff } from './access';
import { localDay } from './assignment';
import { colorHex, mirrorStatement } from './mirror';
import { gameGrade, PUBLISH_HOLD_MS } from './publish';
import { requireVektRun } from './sets';

export const jobRoutes = new Hono<{ Bindings: Env }>();

type JobRow = { id: string; gym_id: string; state: 'open' | 'up' | 'off'; version: number; doc_json: string; created_at: number; updated_at: number; down_at: number; up_at: number | null; busy_at: number | null };
const COLS = 'id, gym_id, state, version, doc_json, created_at, updated_at, down_at, up_at, busy_at';
const LIVE_SET = "SELECT id FROM sets WHERE wall_id = ? AND status != 'archived' AND ended_at IS NULL";
const list = (ids: string[]) => JSON.stringify(ids);
const IN = 'IN (SELECT value FROM json_each(?))';

const isGuard = (e: unknown) => e instanceof Error && /CHECK constraint failed/i.test(`${e.message} ${(e.cause as Error | undefined)?.message ?? ''}`);
/** Aborts the batch it is in unless `sql` counts zero. */
const guard = (db: D1Database, sql: string, ...args: (string | number | null)[]): D1PreparedStatement[] => [
  db.prepare(`INSERT INTO setter_guard (n) SELECT ${sql}`).bind(...args),
  db.prepare('DELETE FROM setter_guard'),
];
const docOf = (r: JobRow) => JSON.parse(r.doc_json) as JobDoc;
const busy = (r: JobRow, now: number) => r.busy_at !== null && r.busy_at > now - PUBLISH_HOLD_MS;

// ----- reading -----

/** The gym's open jobs, whatever day they were started, and the ones that went up today. */
export async function loadJobs(db: D1Database, gym: GymRef, me: Staff, now: number): Promise<JobsRead> {
  const { results } = await db
    .prepare(`SELECT ${COLS} FROM setter_jobs WHERE gym_id = ? AND (state = 'open' OR (state = 'up' AND up_at > ?)) ORDER BY created_at, id`)
    .bind(gym.id, now - 36 * 3_600_000)
    .all<JobRow>();
  const today = localDay(now, gym.timezone);
  const rows = results.filter((r) => r.state === 'open' || localDay(r.up_at!, gym.timezone) === today);
  const docs = rows.map(docOf);
  const [{ results: down }, { results: live }, { results: staff }] = await Promise.all([
    db
      .prepare(`SELECT c.id, s.wall_id, c.grade_label, c.hold_color, c.pin_x, c.pin_y, c.spatial_index FROM climbs c JOIN sets s ON s.id = c.set_id WHERE c.id ${IN}`)
      .bind(list(docs.flatMap((d) => d.down)))
      .all<{ id: string; wall_id: string; grade_label: string; hold_color: string; pin_x: number; pin_y: number; spatial_index: number }>(),
    db
      .prepare(`SELECT source_id, id FROM climbs WHERE removed_at IS NULL AND source_id ${IN}`)
      .bind(list(docs.flatMap((d) => d.spots.map((s) => s.id))))
      .all<{ source_id: string; id: string }>(),
    db.prepare('SELECT id, name FROM setter_staff WHERE gym_id = ? ORDER BY id').bind(gym.id).all<{ id: string; name: string }>(),
  ]);
  const downOf = new Map(down.map((c) => [c.id, c]));
  const liveOf = new Map(live.map((c) => [c.source_id, c.id]));
  const names = Object.fromEntries(staff.map((s) => [s.id, s.name]));
  const jobs = rows.map((r, i): SetterJob => ({
    ...docs[i]!,
    id: r.id,
    state: r.state as 'open' | 'up',
    version: r.version,
    at: r.created_at,
    upAt: r.up_at,
    busy: busy(r, now),
    climbs: docs[i]!.down.flatMap((id) => {
      const c = downOf.get(id);
      return c ? [{ id, wallId: c.wall_id, grade: c.grade_label, hex: c.hold_color, pin: [c.pin_x, c.pin_y] as [number, number], index: c.spatial_index }] : [];
    }),
    live: r.state === 'up' ? Object.fromEntries(docs[i]!.spots.flatMap((s) => (liveOf.has(s.id) ? [[s.id, liveOf.get(s.id)!]] : []))) : {},
  }));
  const rev = [today, ...jobs.map((j) => `${j.id.slice(0, 8)}.${j.version}${j.busy ? 'b' : ''}`), ...Object.values(names)].join('|');
  return { rev, me: me.staffId, admin: me.role === 'admin', timezone: gym.timezone, names, jobs };
}

/** Walls with climbs down for an open job, for the climber map's "Being set". */
export async function wallsWithJobs(db: D1Database, gymId: string): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT DISTINCT s.wall_id FROM setter_jobs j, json_each(j.doc_json, '$.down') d JOIN climbs c ON c.id = d.value JOIN sets s ON s.id = c.set_id
       WHERE j.gym_id = ? AND j.state = 'open'`,
    )
    .bind(gymId)
    .all<{ wall_id: string }>();
  return results.map((r) => r.wall_id);
}

const answer = async (c: C, gym: GymRef, me: Staff) => c.json(await loadJobs(c.env.DB, gym, me, Date.now()));

jobRoutes.get('/gyms/:slug/jobs', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id);
  const read = await loadJobs(c.env.DB, gym, me, Date.now());
  if (c.req.query('rev') === read.rev) return c.body(null, 204);
  return c.json(read);
});

// ----- moving climbs -----

/** Hides the climbs on both maps, stamped with `at` so only they come back. */
const hide = (db: D1Database, ids: string[], at: number): D1PreparedStatement[] => [
  db.prepare(`UPDATE climbs SET removed_at = ? WHERE removed_at IS NULL AND id ${IN}`).bind(at, list(ids)),
  db.prepare(`UPDATE setter_climbs SET stripped_at = ?1, version = version + 1, updated_at = ?1 WHERE stripped_at IS NULL AND deleted_at IS NULL AND live_climb_id ${IN.replace('?', '?2')}`).bind(at, list(ids)),
];
const unhide = (db: D1Database, ids: string[], downAt: number, at: number): D1PreparedStatement[] => [
  db.prepare(`UPDATE climbs SET removed_at = NULL WHERE removed_at = ? AND id ${IN}`).bind(downAt, list(ids)),
  db.prepare(`UPDATE setter_climbs SET stripped_at = NULL, version = version + 1, updated_at = ? WHERE stripped_at = ? AND live_climb_id ${IN}`).bind(at, downAt, list(ids)),
];
/** How many of the climbs are not up on an open set of this gym: anything but zero refuses a strip. */
const NOT_UP = `json_array_length(?1) - (SELECT count(*) FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
  WHERE c.id IN (SELECT value FROM json_each(?1)) AND c.removed_at IS NULL AND s.ended_at IS NULL AND s.status != 'archived' AND w.gym_id = ?2)`;

async function wallsOf(db: D1Database, climbIds: string[]): Promise<string[]> {
  const { results } = await db.prepare(`SELECT DISTINCT s.wall_id FROM climbs c JOIN sets s ON s.id = c.set_id WHERE c.id ${IN}`).bind(list(climbIds)).all<{ wall_id: string }>();
  return results.map((r) => r.wall_id);
}

/** Tells open maps these walls changed. 'restored': a job's climbs going and coming took nothing from anyone. */
async function redraw(env: Env, gym: GymRef, walls: string[], at: number): Promise<void> {
  for (const wallId of new Set(walls)) {
    const set = await env.DB.prepare(`${LIVE_SET} LIMIT 1`).bind(wallId).first<{ id: string }>();
    if (set) await notifyRoom(env, gym.slug, { type: 'restored', wallId, setId: set.id, at });
  }
}

/** Boulder walls of this gym only, and colors of this gym only. */
async function checkSpots(c: C, gym: GymRef, spots: Partial<Pick<JobSpot, 'wallId' | 'colorId'>>[]): Promise<void> {
  const walls = [...new Set(spots.flatMap((s) => (s.wallId ? [s.wallId] : [])))];
  const colors = [...new Set(spots.flatMap((s) => (s.colorId ? [s.colorId] : [])))];
  const w = await c.env.DB
    .prepare(`SELECT count(*) AS n FROM walls w LEFT JOIN setter_walls sw ON sw.wall_id = w.id WHERE w.gym_id = ? AND coalesce(sw.kind, w.kind) != 'rope' AND w.id ${IN}`)
    .bind(gym.id, list(walls))
    .first<{ n: number }>();
  if (w!.n !== walls.length) fail(c, 400, 'bad_wall');
  if (!colors.length) return;
  const k = await c.env.DB.prepare(`SELECT count(*) AS n FROM setter_colors WHERE gym_id = ? AND id ${IN}`).bind(gym.id, list(colors)).first<{ n: number }>();
  if (k!.n !== colors.length) fail(c, 400, 'bad_color');
}

/** New boulders' ids are the client's: one another gym's climb already has is refused. */
async function checkFresh(c: C, gym: GymRef, ids: string[]): Promise<void> {
  if (!ids.length) return;
  // Only another gym's ids: this gym's own (a taken-back job's boulders, an undone remove) may come back.
  const taken = await c.env.DB
    .prepare(
      `SELECT 1 AS x FROM setter_climbs sc JOIN walls w ON w.id = sc.wall_id WHERE sc.id ${IN} AND w.gym_id != ?
       UNION ALL SELECT 1 FROM climbs k JOIN sets s ON s.id = k.set_id JOIN walls w ON w.id = s.wall_id WHERE k.source_id ${IN} AND w.gym_id != ? LIMIT 1`,
    )
    .bind(list(ids), gym.id, list(ids), gym.id)
    .first();
  if (taken) fail(c, 409, 'invalid');
}
/** This gym's climbs on the climber map, and on the setter side. */
const OUR_SETS = (n: number) => `set_id IN (SELECT s.id FROM sets s JOIN walls w ON w.id = s.wall_id WHERE w.gym_id = ?${n})`;
const OUR_WALLS = (n: number) => `wall_id IN (SELECT id FROM walls WHERE gym_id = ?${n})`;

// ----- starting -----

jobRoutes.post('/gyms/:slug/jobs', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id);
  await requireVektRun(c, gym.id);
  const j = await body(c, NewJobSchema);
  const db = c.env.DB;
  if (new Set(j.spots.map((s) => s.id)).size !== j.spots.length || new Set(j.down).size !== j.down.length) return fail(c, 400, 'invalid');
  await checkSpots(c, gym, j.spots);
  const there = await db.prepare('SELECT gym_id FROM setter_jobs WHERE id = ?').bind(j.id).first<{ gym_id: string }>();
  if (there) return there.gym_id === gym.id ? answer(c, gym, me) : fail(c, 409, 'invalid');
  await checkFresh(c, gym, j.spots.map((s) => s.id));
  const at = Date.now();
  const who = j.kind === 'fill' ? j.spots.map(() => me.staffId) : Array.from({ length: sectionsIn(j.spots.length) }, () => null);
  const doc: JobDoc = { kind: j.kind, down: j.down, setters: j.setters, spots: j.spots, who };
  try {
    await db.batch([
      ...guard(db, NOT_UP, list(j.down), gym.id),
      db
        .prepare("INSERT INTO setter_jobs (id, gym_id, state, doc_json, created_by, created_at, updated_at, down_at) VALUES (?, ?, 'open', ?, ?, ?, ?, ?)")
        .bind(j.id, gym.id, JSON.stringify(doc), me.staffId, at, at, at),
      ...hide(db, j.down, at),
    ]);
  } catch (e) {
    if (isGuard(e)) return fail(c, 409, 'already_down'); // someone stripped one of them first
    if (/UNIQUE constraint failed/i.test(String(e))) return answer(c, gym, me); // the same press, twice at once
    throw e;
  }
  await redraw(c.env, gym, await wallsOf(db, j.down), at);
  return answer(c, gym, me);
});

// ----- changing -----

async function jobOf(c: C, id: string): Promise<{ row: JobRow; gym: GymRef; me: Staff }> {
  const row = await c.env.DB.prepare(`SELECT ${COLS} FROM setter_jobs WHERE id = ?`).bind(id).first<JobRow>();
  if (!row) return fail(c, 404, 'job_not_found');
  const gym = (await c.env.DB.prepare('SELECT id, slug, name, timezone FROM gyms WHERE id = ?').bind(row.gym_id).first<GymRef>())!;
  const me = await requireStaff(c, gym.id);
  await requireVektRun(c, gym.id);
  return { row, gym, me };
}
const nameOf = async (db: D1Database, id: string | undefined) => (id ? ((await db.prepare('SELECT name FROM setter_staff WHERE id = ?').bind(id).first<{ name: string }>())?.name ?? null) : null);

jobRoutes.post('/jobs/:id/edit', async (c) => {
  const { row: first, gym, me } = await jobOf(c, c.req.param('id'));
  const e = await body(c, JobEditSchema);
  const db = c.env.DB;
  if (e.op === 'resize') await checkSpots(c, gym, e.spots);
  if (e.op === 'add') await checkSpots(c, gym, [e.spot]);
  if (e.op === 'set' && e.colorId) await checkSpots(c, gym, [{ colorId: e.colorId }]);
  const had = new Set(docOf(first).spots.map((s) => s.id));
  if (e.op === 'resize' || e.op === 'add') await checkFresh(c, gym, (e.op === 'add' ? [e.spot] : e.spots).map((s) => s.id).filter((id) => !had.has(id)));
  let row = first;
  // Another setter's edit may land between the read and the write: read again and apply this one to that.
  for (let go = 0; go < 12; go++) {
    // Up already: a grade or a color can still be put right, and the climb on the map follows.
    const fix = row.state === 'up' && e.op === 'set';
    if (row.state !== 'open' && !fix) return fail(c, 409, row.state === 'up' ? 'is_up' : 'put_back');
    if (busy(row, Date.now())) return fail(c, 409, 'publishing');
    const done = editJob(docOf(row), e, me.staffId, me.role === 'admin');
    if ('error' in done) return c.json({ error: done.error, holder: await nameOf(db, done.holder) }, 409);
    const doc = JSON.stringify(done.doc);
    if (doc === row.doc_json) return answer(c, gym, me);
    if (fix) {
      const was = docOf(row).spots;
      const changed = done.doc.spots.filter((s, i) => JSON.stringify(s) !== JSON.stringify(was[i]));
      if (changed.some((s) => !isSpotSet(s))) return fail(c, 409, 'is_up');
      const at = Date.now();
      const rows = await Promise.all(changed.map(async (s) => ({ s, ...(await colorHex(db, s.colorId)) })));
      try {
        await db.batch([
          ...turn(db, row, 'up', at, { upAt: row.up_at! }),
          db.prepare('UPDATE setter_jobs SET doc_json = ? WHERE id = ?').bind(doc, row.id),
          ...rows.flatMap(({ s, hex, hex2 }) => [
            db.prepare(`UPDATE climbs SET grade_label = ?1, grade_numeric = ?2, hold_color = ?3, hold_color2 = ?4 WHERE source_id = ?5 AND removed_at IS NULL AND ${OUR_SETS(6)}`).bind(gameGrade(s.grade, null).label, s.grade, hex, hex2 ?? hex, s.id, gym.id),
            db.prepare(`UPDATE setter_climbs SET grade = ?1, color_id = ?2, version = version + 1, updated_at = ?3 WHERE id = ?4 AND ${OUR_WALLS(5)}`).bind(s.grade, s.colorId, at, s.id, gym.id),
          ]),
        ]);
      } catch (err) {
        if (!isGuard(err)) throw err;
        row = (await db.prepare(`SELECT ${COLS} FROM setter_jobs WHERE id = ?`).bind(row.id).first<JobRow>())!;
        continue;
      }
      await redraw(c.env, gym, changed.map((s) => s.wallId), at);
      return answer(c, gym, me);
    }
    const saved = await db
      .prepare("UPDATE setter_jobs SET doc_json = ?, version = version + 1, updated_at = ?, busy_at = NULL WHERE id = ? AND version = ? AND state = 'open'")
      .bind(doc, Date.now(), row.id, row.version)
      .run();
    if (saved.meta.changes) return answer(c, gym, me);
    row = (await db.prepare(`SELECT ${COLS} FROM setter_jobs WHERE id = ?`).bind(row.id).first<JobRow>())!;
  }
  return fail(c, 409, 'busy');
});

// A climb that is up and not one of today's boulders: a new grade or color, straight onto the climber map.
jobRoutes.post('/gyms/:slug/climbs/:id/set', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id);
  await requireVektRun(c, gym.id);
  const e = await body(c, SetClimbSchema);
  const db = c.env.DB;
  const id = c.req.param('id');
  for (let go = 0; go < 12; go++) {
    const x = await db
      .prepare(
        `SELECT sc.id, sc.version, sc.live_climb_id, sc.color_id, sc.grade, sc.pin_x, sc.pin_y, sc.tags_json, sc.wall_id FROM setter_climbs sc
         JOIN setter_sets ss ON ss.id = sc.set_id AND ss.gym_id = ?2 AND ss.status = 'current' JOIN climbs k ON k.id = sc.live_climb_id AND k.removed_at IS NULL
         WHERE sc.live_climb_id = ?1 AND sc.deleted_at IS NULL AND sc.stripped_at IS NULL`,
      )
      .bind(id, gym.id)
      .first<{ id: string; version: number; live_climb_id: string; color_id: string | null; grade: number | null; pin_x: number | null; pin_y: number | null; tags_json: string; wall_id: string }>();
    if (!x) return fail(c, 409, 'climb_gone');
    await checkSpots(c, gym, [{ wallId: x.wall_id, colorId: e.colorId ?? null }]);
    const next = { ...x, grade: e.grade === undefined ? x.grade : e.grade, color_id: e.colorId === undefined ? x.color_id : e.colorId };
    if (next.grade === x.grade && next.color_id === x.color_id) return answer(c, gym, me);
    const at = Date.now();
    try {
      await db.batch([
        ...guard(db, '1 - (SELECT count(*) FROM setter_climbs WHERE id = ? AND version = ? AND stripped_at IS NULL AND deleted_at IS NULL)', x.id, x.version),
        db.prepare('UPDATE setter_climbs SET grade = ?, color_id = ?, version = version + 1, updated_at = ? WHERE id = ?').bind(next.grade, next.color_id, at, x.id),
        (await mirrorStatement(db, next))!,
      ]);
    } catch (err) {
      if (isGuard(err)) continue; // someone saved it a moment ago: read it again and change that
      throw err;
    }
    await redraw(c.env, gym, [x.wall_id], at);
    return answer(c, gym, me);
  }
  return fail(c, 409, 'busy');
});

type UpClimb = { id: string; set_id: string; wall_id: string; spatial_index: number; pin_x: number; pin_y: number };
/** A side of a swap as it is on the climber map now: a job's boulder by its own id, any other climb by the map's. */
const upClimb = (db: D1Database, gym: GymRef, s: SwapSide) =>
  db
    .prepare(
      `SELECT c.id, c.set_id, s.wall_id, c.spatial_index, c.pin_x, c.pin_y FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
       WHERE c.${s.job ? 'source_id' : 'id'} = ? AND c.removed_at IS NULL AND s.ended_at IS NULL AND s.status != 'archived' AND w.gym_id = ?`,
    )
    .bind(s.id, gym.id)
    .first<UpClimb>();
type SetterSide = { id: string; version: number; set_id: string; wall_id: string; pin_x: number | null; pin_y: number | null; stretch: number | null; pos: number | null; setter_ids_json: string; claimed_by: string | null };

/**
 * Two climbs that are up trade places. Each keeps its own row, so its grade, color, tags, comments and sends go with it;
 * what changes hands is the wall, the set, the place in the row and the point on the floor. A send holds the wall and
 * set it counts for, and those go along, so its points are on the wall the climb is on and bank with that set. Its setter
 * goes with it, except between two of today's boulders (`sections`): there the credit is the section's, as publishing
 * writes it.
 */
async function tradePlaces(db: D1Database, x: UpClimb, y: UpClimb, sections: boolean, at: number): Promise<D1PreparedStatement[]> {
  const mine = (id: string) =>
    db.prepare('SELECT id, version, set_id, wall_id, pin_x, pin_y, stretch, pos, setter_ids_json, claimed_by FROM setter_climbs WHERE live_climb_id = ? AND deleted_at IS NULL AND stripped_at IS NULL').bind(id).first<SetterSide>();
  const [p, q] = [await mine(x.id), await mine(y.id)];
  const still = 'SELECT count(*) FROM climbs WHERE id = ? AND set_id = ? AND spatial_index = ? AND removed_at IS NULL';
  const move = (from: UpClimb, to: UpClimb) => [
    db.prepare('UPDATE climbs SET set_id = ?, spatial_index = ?, pin_x = ?, pin_y = ? WHERE id = ?').bind(to.set_id, to.spatial_index, to.pin_x, to.pin_y, from.id),
    ...(to.set_id === from.set_id ? [] : sendsAlong(db, from.id, to.set_id, to.wall_id)),
  ];
  const setter = (from: SetterSide, to: SetterSide) =>
    db
      .prepare('UPDATE setter_climbs SET set_id = ?, wall_id = ?, pin_x = ?, pin_y = ?, stretch = ?, pos = ?, setter_ids_json = ?, claimed_by = ?, version = version + 1, updated_at = ? WHERE id = ?')
      .bind(to.set_id, to.wall_id, to.pin_x, to.pin_y, to.stretch, to.pos, (sections ? to : from).setter_ids_json, (sections ? to : from).claimed_by, at, from.id);
  return [
    ...guard(db, `2 - (${still}) - (${still})`, x.id, x.set_id, x.spatial_index, y.id, y.set_id, y.spatial_index),
    ...move(x, y),
    ...move(y, x),
    ...(p && q
      ? [
          ...guard(db, '2 - (SELECT count(*) FROM setter_climbs WHERE (id = ? AND version = ?) OR (id = ? AND version = ?))', p.id, p.version, q.id, q.version),
          // No two climbs of a set may hold one place, not even between these statements.
          db.prepare('UPDATE setter_climbs SET stretch = NULL, pos = NULL WHERE id IN (?, ?)').bind(p.id, q.id),
          setter(p, q),
          setter(q, p),
        ]
      : []),
  ];
}
const sendsAlong = (db: D1Database, climbId: string, setId: string, wallId: string): D1PreparedStatement[] => [
  db.prepare('UPDATE ascents SET set_id = ?, wall_id = ? WHERE climb_id = ?').bind(setId, wallId, climbId),
  db.prepare('UPDATE character_sends SET set_id = ?, wall_id = ? WHERE climb_id = ?').bind(setId, wallId, climbId),
];

// Two climbs trade places: any two that are up, or any two boulders (or empty spots) of sets still going up.
jobRoutes.post('/gyms/:slug/swap', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id);
  await requireVektRun(c, gym.id);
  const e = await body(c, SwapSchema);
  const db = c.env.DB;
  await checkSpots(c, gym, [e.a, e.b].map((s) => ({ wallId: s.wallId })));
  const ids = [...new Set([e.a.job, e.b.job].filter((x): x is string => !!x))];
  for (let go = 0; go < 12; go++) {
    const { results: rows } = await db.prepare(`SELECT ${COLS} FROM setter_jobs WHERE gym_id = ? AND id ${IN}`).bind(gym.id, list(ids)).all<JobRow>();
    if (rows.length !== ids.length) return fail(c, 404, 'job_not_found');
    if (rows.some((r) => r.state === 'off')) return fail(c, 409, 'put_back');
    if (rows.some((r) => busy(r, Date.now()))) return fail(c, 409, 'publishing');
    const open = rows.filter((r) => r.state === 'open').length;
    // One up and one not: the climb that is up would have to leave the climbers' map until the other set is published.
    if (open && (open < rows.length || !e.a.job || !e.b.job)) return fail(c, 409, 'not_up');
    const docs = rows.map(docOf);
    const at = Date.now();
    let swap = e;
    let moves: D1PreparedStatement[] = [];
    let walls: string[] = [];
    if (open) {
      const all = docs.flatMap((d) => d.spots);
      const stands = swapStands({ a: all.find((s) => s.id === e.a.id), b: all.find((s) => s.id === e.b.id) }, e);
      if (stands === 'done') return answer(c, gym, me);
      if (stands === 'moved') return fail(c, 409, 'changed');
    } else {
      const [x, y] = [await upClimb(db, gym, e.a), await upClimb(db, gym, e.b)];
      const at_ = (k: UpClimb | null) => (k ? { wallId: k.wall_id, order: k.spatial_index } : undefined);
      const stands = swapStands({ a: at_(x), b: at_(y) }, e);
      if (stands === 'done') return answer(c, gym, me);
      if (stands === 'moved') return fail(c, 409, 'changed');
      moves = await tradePlaces(db, x!, y!, !!(e.a.job && e.b.job), at);
      walls = [x!.wall_id, y!.wall_id];
      swap = { a: { ...e.a, pin: [x!.pin_x, x!.pin_y] }, b: { ...e.b, pin: [y!.pin_x, y!.pin_y] } };
    }
    const next = swapDocs(docs, swap);
    try {
      await db.batch([
        ...rows.flatMap((r, i) => [...turn(db, r, r.state, at, r.state === 'up' ? { upAt: r.up_at! } : {}), db.prepare('UPDATE setter_jobs SET doc_json = ? WHERE id = ?').bind(JSON.stringify(next[i]), r.id)]),
        ...moves,
      ]);
    } catch (err) {
      if (isGuard(err)) continue; // someone else's change landed first: read again
      throw err;
    }
    await redraw(c.env, gym, walls, at);
    return answer(c, gym, me);
  }
  return fail(c, 409, 'busy');
});

/** Moves a job's state in the same batch as its climbs; the whole batch is dropped if the job moved since it was read. */
const turn = (db: D1Database, row: JobRow, to: 'open' | 'up' | 'off', at: number, set: { downAt?: number; upAt?: number } = {}): D1PreparedStatement[] => [
  ...guard(db, '1 - (SELECT count(*) FROM setter_jobs WHERE id = ? AND version = ? AND state = ?)', row.id, row.version, row.state),
  db
    .prepare('UPDATE setter_jobs SET state = ?1, version = version + 1, updated_at = ?2, busy_at = NULL, down_at = coalesce(?3, down_at), up_at = CASE WHEN ?1 = \'up\' THEN coalesce(?5, ?2) ELSE up_at END WHERE id = ?4')
    .bind(to, at, set.downAt ?? null, row.id, set.upAt ?? null),
];

// Put the climbs back (or take an unpublished fill off).
jobRoutes.post('/jobs/:id/off', async (c) => {
  const { row, gym, me } = await jobOf(c, c.req.param('id'));
  if (row.state === 'off') return answer(c, gym, me);
  if (row.state === 'up') return fail(c, 409, 'is_up');
  const now = Date.now();
  if (busy(row, now)) return fail(c, 409, 'publishing');
  const db = c.env.DB;
  const doc = docOf(row);
  const { results: ended } = await db
    .prepare(`SELECT DISTINCT s.id, s.wall_id, s.ended_at FROM climbs c JOIN sets s ON s.id = c.set_id WHERE s.ended_at IS NOT NULL AND c.id ${IN}`)
    .bind(list(doc.down))
    .all<{ id: string; wall_id: string; ended_at: number }>();
  const reopen: D1PreparedStatement[] = [];
  for (const old of ended) {
    // This job's publish opened a new set and was taken back since: that set goes, unless something else is up on it.
    const now_ = await db
      .prepare(`SELECT s.id, (SELECT count(*) FROM climbs c WHERE c.set_id = s.id AND c.removed_at IS NULL) AS up FROM sets s WHERE s.id IN (${LIVE_SET})`)
      .bind(old.wall_id)
      .first<{ id: string; up: number }>();
    if (now_?.up) return fail(c, 409, 'newer_climbs');
    if (now_) {
      reopen.push(
        ...guard(db, '(SELECT count(*) FROM climbs WHERE set_id = ? AND removed_at IS NULL)', now_.id),
        db.prepare("UPDATE sets SET status = 'archived', ended_at = ? WHERE id = ?").bind(now, now_.id),
        db.prepare("UPDATE setter_sets SET status = 'past', ended_at = ?1, deleted_at = ?1 WHERE live_set_id = ?2").bind(now, now_.id),
      );
    }
    reopen.push(db.prepare("UPDATE setter_sets SET status = 'current', ended_at = NULL WHERE live_set_id = ? AND deleted_at IS NULL").bind(old.id), ...putBackStatements(db, old.id, old.ended_at));
  }
  try {
    const walls = await wallsOf(db, doc.down);
    await db.batch([...turn(db, row, 'off', now), ...reopen, ...unhide(db, doc.down, row.down_at, now), ...walls.map((w) => oldAge(db, gym, w, row.created_at))]);
  } catch (e) {
    if (isGuard(e)) return fail(c, 409, 'changed');
    throw e;
  }
  for (const old of ended) await dropRecaps(c.env, old.id);
  await redraw(c.env, gym, await wallsOf(db, doc.down), now);
  return answer(c, gym, me);
});

// Back to work on a job: after it was put back (undo), or after it went up (take it back).
jobRoutes.post('/jobs/:id/open', async (c) => {
  const { row, gym, me } = await jobOf(c, c.req.param('id'));
  if (row.state === 'open') return answer(c, gym, me);
  const db = c.env.DB;
  const doc = docOf(row);
  const at = Date.now();
  const spots = doc.spots.map((s) => s.id);
  let walls: string[];
  let moves: D1PreparedStatement[];
  if (row.state === 'off') {
    walls = await wallsOf(db, doc.down);
    moves = [...guard(db, NOT_UP, list(doc.down), gym.id), ...hide(db, doc.down, at)];
  } else {
    walls = doc.spots.map((s) => s.wallId);
    moves = [
      // A boulder of it that came down for another job would come back with that job, so this one waits.
      ...guard(
        db,
        `(SELECT count(*) FROM setter_jobs j, json_each(j.doc_json, '$.down') d JOIN climbs c ON c.id = d.value WHERE j.gym_id = ? AND j.state = 'open' AND c.source_id ${IN})`,
        gym.id,
        list(spots),
      ),
      db.prepare(`UPDATE climbs SET removed_at = ?1 WHERE removed_at IS NULL AND source_id ${IN.replace('?', '?2')} AND ${OUR_SETS(3)}`).bind(at, list(spots), gym.id),
      db.prepare(`UPDATE setter_climbs SET deleted_at = ?1, updated_at = ?1 WHERE deleted_at IS NULL AND id ${IN.replace('?', '?2')} AND ${OUR_WALLS(3)}`).bind(at, list(spots), gym.id),
    ];
  }
  try {
    await db.batch([...moves, ...turn(db, row, 'open', at, row.state === 'off' ? { downAt: at } : {})]);
  } catch (e) {
    if (isGuard(e)) return fail(c, 409, row.state === 'off' ? 'already_down' : 'in_use');
    throw e;
  }
  await redraw(c.env, gym, walls, at);
  return answer(c, gym, me);
});

// ----- publishing -----

const oldAge = (db: D1Database, gym: GymRef, wallId: string, since: number): D1PreparedStatement => {
  const oldest = '(SELECT min(date_set) FROM setter_climbs WHERE set_id = setter_sets.id AND stripped_at IS NULL AND deleted_at IS NULL)';
  return db.prepare(`UPDATE setter_sets SET set_date = ${oldest} WHERE wall_id = ? AND gym_id = ? AND status = 'current' AND set_date >= ? AND set_date > ${oldest}`).bind(wallId, gym.id, since);
};

/**
 * A wall's setting day is its oldest standing climb's, when that is later than the day it has: a wall set again in two
 * halves counts as reset once its last old climb is gone. `oldAge` gives the old day back with the climbs.
 */
const ageWall = (db: D1Database, gym: GymRef, wallId: string, at: number): D1PreparedStatement =>
  db
    .prepare(
      `UPDATE setter_sets SET set_date = ?1 WHERE wall_id = ?2 AND gym_id = ?3 AND status = 'current' AND set_date < ?4
         AND EXISTS (SELECT 1 FROM setter_climbs WHERE set_id = setter_sets.id AND stripped_at IS NULL AND deleted_at IS NULL)
         AND NOT EXISTS (SELECT 1 FROM setter_climbs WHERE set_id = setter_sets.id AND stripped_at IS NULL AND deleted_at IS NULL AND coalesce(date_set, 0) < ?4)`,
    )
    .bind(at, wallId, gym.id, at - 12 * 3_600_000);

/** Puts one wall's boulders up. Safe to run again after being cut off at any point. */
async function putUp(env: Env, gym: GymRef, row: JobRow, doc: JobDoc, wallId: string, spots: JobSpot[], at: number): Promise<void> {
  const db = env.DB;
  const ids = list(doc.spots.map((s) => s.id));
  const open = await db
    .prepare(
      `SELECT s.id,
         (SELECT count(*) FROM climbs c WHERE c.set_id = s.id AND (c.removed_at IS NULL OR c.source_id ${IN})) AS keep,
         (SELECT count(*) FROM setter_jobs j, json_each(j.doc_json, '$.down') d JOIN climbs c ON c.id = d.value WHERE j.gym_id = ? AND j.state = 'open' AND j.id != ? AND c.set_id = s.id) AS held
       FROM sets s WHERE s.id IN (${LIVE_SET})`,
    )
    .bind(ids, gym.id, row.id, wallId)
    .first<{ id: string; keep: number; held: number }>();
  const rows = await Promise.all(
    spots.map(async (s) => {
      const { hex, hex2 } = await colorHex(db, s.colorId);
      return { s, hex, hex2: hex2 ?? hex, label: gameGrade(s.grade, null).label, by: holderOf(doc, doc.spots.indexOf(s)) };
    }),
  );
  let setId = open?.id;
  if (open && !open.keep && !open.held) {
    await endSetAndBank(env, wallId, at);
    await db.prepare("UPDATE setter_sets SET status = 'past', ended_at = ? WHERE wall_id = ? AND status = 'current'").bind(at, wallId).run();
    setId = undefined;
  }
  // Up once, taken back, then swapped onto this wall: the same climb comes along, with its sends.
  const { results: moved } = await db
    .prepare(`SELECT c.id, c.source_id FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id WHERE s.wall_id != ? AND w.gym_id = ? AND s.ended_at IS NULL AND s.status != 'archived' AND c.source_id ${IN}`)
    .bind(wallId, gym.id, list(spots.map((s) => s.id)))
    .all<{ id: string; source_id: string }>();
  if (!setId) {
    ({ setId } = await startNewSet(
      env,
      wallId,
      rows.filter(({ s }) => !moved.some((m) => m.source_id === s.id)).map(({ s, hex, hex2, label }) => ({ sourceId: s.id, spatialIndex: s.order, pinX: s.pin[0], pinY: s.pin[1], gradeLabel: label, gradeNumeric: s.grade, gradeSource: 'setter', holdColor: hex, holdColor2: hex2, setAt: at })),
      at,
    ));
  }
  const name = (await db.prepare('SELECT name FROM walls WHERE id = ?').bind(wallId).first<{ name: string }>())!.name;
  const own = '(SELECT id FROM setter_sets WHERE live_set_id = ? AND deleted_at IS NULL ORDER BY created_at LIMIT 1)';
  await db.batch([
    ...moved.flatMap((m) => [db.prepare('UPDATE climbs SET set_id = ? WHERE id = ?').bind(setId, m.id), ...sendsAlong(db, m.id, setId, wallId)]),
    // The setter side of the set that is up: there already on a wall that was run in VEKT, made here on a fresh one.
    db.prepare("UPDATE setter_sets SET status = 'past', ended_at = ? WHERE wall_id = ? AND status = 'current' AND live_set_id IS NOT ?").bind(at, wallId, setId),
    db
      .prepare(
        `INSERT INTO setter_sets (id, gym_id, wall_id, name, set_date, status, created_by, created_at, published_at, live_set_id)
         SELECT ?1, ?2, ?3, ?4, ?5, 'current', 'job', ?5, ?5, ?6 WHERE NOT EXISTS (SELECT 1 FROM setter_sets WHERE live_set_id = ?6 AND deleted_at IS NULL)`,
      )
      .bind(crypto.randomUUID(), gym.id, wallId, `${pieceName(gym.slug as GymSlug, name)} ${localDay(at, gym.timezone)}`, at, setId),
    // Cleared since it was last up: stays off.
    db.prepare(`UPDATE climbs SET removed_at = ? WHERE removed_at IS NULL AND set_id = ? AND source_id ${IN} AND source_id NOT ${IN}`).bind(at, setId, ids, list(spots.map((s) => s.id))),
    ...rows.flatMap(({ s, hex, hex2, label, by }) => [
      db
        .prepare('UPDATE climbs SET removed_at = NULL, spatial_index = ?, pin_x = ?, pin_y = ?, grade_label = ?, grade_numeric = ?, hold_color = ?, hold_color2 = ?, set_at = ? WHERE set_id = ? AND source_id = ?')
        .bind(s.order, s.pin[0], s.pin[1], label, s.grade, hex, hex2, at, setId, s.id),
      db
        .prepare(
          `INSERT INTO climbs (id, set_id, source_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, grade_source, hold_color, hold_color2, set_at, style_tags_json, is_feature)
           SELECT ?1, ?2, ?3, ?11, ?4, ?5, ?6, ?7, 'setter', ?8, ?9, ?10, '[]', 0
           WHERE NOT EXISTS (SELECT 1 FROM climbs WHERE set_id = ?2 AND source_id = ?3)`,
        )
        .bind(crypto.randomUUID(), setId, s.id, s.pin[0], s.pin[1], label, s.grade, hex, hex2, at, s.order),
      db
        .prepare(
          `INSERT INTO setter_climbs (id, set_id, wall_id, color_id, grade, status, setter_ids_json, claimed_by, claimed_at, pin_x, pin_y, date_set, live_climb_id, created_at, updated_at)
           VALUES (?1, ${own.replace('?', '?2')}, ?3, ?4, ?5, ${SETTER_STATUS.COMPLETE}, ?6, ?7, ?8, ?9, ?10, ?8, (SELECT id FROM climbs WHERE set_id = ?2 AND source_id = ?1), ?8, ?8)
           ON CONFLICT (id) DO UPDATE SET set_id = excluded.set_id, wall_id = excluded.wall_id, color_id = excluded.color_id, grade = excluded.grade, setter_ids_json = excluded.setter_ids_json, claimed_by = excluded.claimed_by,
             pin_x = excluded.pin_x, pin_y = excluded.pin_y, date_set = excluded.date_set, live_climb_id = excluded.live_climb_id, deleted_at = NULL, stripped_at = NULL, version = version + 1, updated_at = excluded.updated_at`,
        )
        .bind(s.id, setId, wallId, s.colorId, s.grade, JSON.stringify(by ? [by] : []), by, at, s.pin[0], s.pin[1]),
    ]),
    ageWall(db, gym, wallId, at),
  ]);
}

jobRoutes.post('/jobs/:id/publish', async (c) => {
  const { row, gym, me } = await jobOf(c, c.req.param('id'));
  if (row.state === 'up') return answer(c, gym, me);
  if (row.state === 'off') return fail(c, 409, 'put_back');
  const doc = docOf(row);
  const ready = spotsSet(doc);
  if (!ready.length) return fail(c, 409, 'nothing_set');
  // A set goes up whole (owner, 2026-12-20): never half of it.
  if (ready.length < doc.spots.length) return fail(c, 409, 'not_finished');
  const db = c.env.DB;
  // A boulder whose id another gym's climb has would pull that climb into this set: never.
  const theirs = await db.prepare(`SELECT 1 AS x FROM setter_climbs sc JOIN walls w ON w.id = sc.wall_id WHERE sc.id ${IN} AND w.gym_id != ? LIMIT 1`).bind(list(ready.map((s) => s.id)), gym.id).first();
  if (theirs) return fail(c, 409, 'invalid');
  const at = Date.now();
  // The lease: a second press, or an edit, stands back until this one is done or a minute has passed.
  const lease = await db
    .prepare("UPDATE setter_jobs SET busy_at = ?1 WHERE id = ?2 AND version = ?3 AND state = 'open' AND (busy_at IS NULL OR busy_at <= ?1 - ?4)")
    .bind(at, row.id, row.version, PUBLISH_HOLD_MS)
    .run();
  if (!lease.meta.changes) return fail(c, 409, 'publishing');
  const walls = [...new Set(ready.map((s) => s.wallId))];
  try {
    for (const wallId of walls) await putUp(c.env, gym, row, doc, wallId, ready.filter((s) => s.wallId === wallId), at);
    await db.batch(turn(db, row, 'up', at));
  } catch (e) {
    // What went up stays up; the job is free again at once, and the next press finishes it.
    await db.prepare('UPDATE setter_jobs SET busy_at = NULL WHERE id = ? AND busy_at = ?').bind(row.id, at).run();
    if (isGuard(e)) return fail(c, 409, 'changed');
    throw e;
  }
  await redraw(c.env, gym, walls, at);
  return answer(c, gym, me);
});
