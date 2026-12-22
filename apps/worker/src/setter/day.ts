// A setting day: every wall's planned climbs for one date, read and saved whole (setter round 2, Plan the day).
// Saving creates and edits round 1's pending sets; it is all-or-nothing across walls.
import { Hono } from 'hono';
import { checkDay, DayPlanSchema, DayStringSchema, MAX_BOULDER_GRADE, pieceName, structureOf, type CheckInput, type CheckSlot, type GymSlug, type SetterDay } from '@vekt/shared';
import type { Env } from '../index';
import { body, fail, gymOf, requireStaff, type GymRef } from './access';
import { localDay } from './assignment';
import { listClashes, listColors } from './colors';
import { CLIMB_COLS, toClimb, type ClimbRow } from './dto';
import { ageOf, gymStaleWeeks, gymWallSettingsAndRopes } from './due';
import { checkColors, climbInserts, climbsOf, isSecondPending, requireVektRun } from './sets';
import { gymRopeTurnover, ropeChecks, rotationOf } from './ropes';
import { listStaff } from './staff';
import { unreadOf } from './notices';
import { NOT_RETIRED_SQL, WALL_NAME_SQL } from './admin';
import { placeHeld, shortDay } from './claims';
import { dropOrphanedMedia } from './media';
import { afterResponse, boardLink, holderDrafts, noticeInserts, pushNotices, type NoticeDraft } from './notify';
import { gymTargets, stampOf } from './targets';

export const dayRoutes = new Hono<{ Bindings: Env }>();

/** A real calendar day, not just the right shape (2026-13-45 is not). */
const isDay = (d: string) => DayStringSchema.safeParse(d).success;

/** The moment it is 12:00 on `date` in `timeZone`, found by correcting a UTC guess by the zone's offset there. */
export function noonOn(date: string, timeZone: string): number {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const asUtc = (ms: number) => {
    const p = Object.fromEntries(fmt.formatToParts(new Date(ms)).map((x) => [x.type, Number(x.value)]));
    return Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!);
  };
  const want = Date.parse(`${date}T12:00:00Z`);
  let ms = want;
  for (let i = 0; i < 3; i++) ms += want - asUtc(ms);
  return ms;
}

type WallRow = { id: string; name: string; shown: string }; // name: the stored (Plastic) name; shown: its label, else the name
type SetRow = { id: string; wall_id: string; set_date: number; status: 'pending' | 'current'; name: string; notes: string | null };
type ClimbOfSet = ClimbRow & { updated_at: number };
type StretchRow = { set_id: string; n: number; staff_id: string; claimed_at: number };

/** The setting day for `date`: see SetterDaySchema. */
export async function loadDay(db: D1Database, gym: GymRef, date: string, me: string): Promise<SetterDay> {
  return (await loadDayChecked(db, gym, date, me)).day;
}

/** The day and the input its warnings were checked with (without `me`), so a caller can check a changed copy (track B's notices). */
export async function loadDayChecked(db: D1Database, gym: GymRef, date: string, me: string): Promise<{ day: SetterDay; check: Omit<CheckInput, 'me'> }> {
  const slug = gym.slug as GymSlug;
  // Every read the day needs, sent at once (D37c). Only the rope checks (they need the walls' kinds) and the names of
  // holders who left the team wait, side by side.
  const [{ results: walls }, { results: sets }, { results: climbs }, { results: stretchRows }, live, colors, clashes, staff, { settings, ropes }, staleWeeks, ropeTurnover, targets] = await Promise.all([
    db.prepare(`SELECT w.id, w.name, ${WALL_NAME_SQL} AS shown FROM walls w WHERE w.gym_id = ? AND ${NOT_RETIRED_SQL} ORDER BY w.display_order, w.name`).bind(gym.id).all<WallRow>(),
    db.prepare("SELECT id, wall_id, set_date, status, name, notes FROM setter_sets WHERE gym_id = ? AND status IN ('pending', 'current') ORDER BY created_at").bind(gym.id).all<SetRow>(),
    db
      .prepare(
        `SELECT ${CLIMB_COLS}, updated_at FROM setter_climbs WHERE deleted_at IS NULL
           AND set_id IN (SELECT id FROM setter_sets WHERE gym_id = ? AND status IN ('pending', 'current')) ORDER BY created_at, id`,
      )
      .bind(gym.id)
      .all<ClimbOfSet>(),
    db
      .prepare(`SELECT set_id, n, staff_id, claimed_at FROM setter_stretches WHERE set_id IN (SELECT id FROM setter_sets WHERE gym_id = ? AND status IN ('pending', 'current'))`)
      .bind(gym.id)
      .all<StretchRow>(),
    db
      .prepare(
        `SELECT max(c.grade_numeric) AS g FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
         WHERE w.gym_id = ? AND s.status != 'archived' AND s.ended_at IS NULL AND c.removed_at IS NULL`,
      )
      .bind(gym.id)
      .first<{ g: number | null }>(),
    listColors(db, gym.id),
    listClashes(db, gym.id),
    listStaff(db, gym.id),
    gymWallSettingsAndRopes(db, gym.id),
    gymStaleWeeks(db, gym.id),
    gymRopeTurnover(db, gym.id),
    gymTargets(db, gym.id),
  ]);
  const isRopeWall = (wallId: string) => ropes.get(wallId)?.kind === 'rope';
  const today = localDay(Date.now(), gym.timezone);
  const wallSets = walls.map((w) => settings.get(w.id)!);
  const stretchSizes = wallSets.map((s) => s.stretchSize);
  // The count grid's last column: V10, or past it when a colour, a planned or a live climb goes higher (never past V17).
  // Boulder walls only: a rope wall's grid always runs the whole route scale (published routes have no grade_numeric).
  const maxGrade = Math.min(
    MAX_BOULDER_GRADE,
    Math.max(10, live?.g ?? 0, ...colors.map((x) => x.gradeEnd ?? 0), ...climbs.filter((x) => x.stripped_at == null && !isRopeWall(x.wall_id)).map((x) => x.grade ?? 0)),
  );

  const onDate = (s: SetRow) => localDay(s.set_date, gym.timezone) === date;
  // rev is built from separate fields so two different boards can't share one: climb count, sum of versions (every write bumps
  // one), newest climb write, stretch count, sum of stretch claim times, and a stamp of what the warnings and board read
  // besides the climbs: the gym's and walls' targets, colours (names, families), clash pairs, stretch sizes, names and the live climbs of walls with nothing on this date.
  let climbCount = 0;
  let versions = 0;
  let newest = 0;
  let stretchCount = 0;
  let claimTimes = 0;
  const heldBy = new Set<string>();
  const setFacts: (string | null)[][] = []; // which set is on this date and which is elsewhere, per wall, with name, notes and status: a move or rename changes no climb
  const liveSeen: (string | number | null)[][] = []; // live climbs on walls with nothing on this date: the duplicate check reads their colour and grade
  const ages: (number | null)[][] = []; // age and rotation per wall: they change with the calendar, not a write, so they are in the rev
  const day: SetterDay['walls'] = walls.map((w, i) => {
    const own = sets.filter((s) => s.wall_id === w.id);
    const set = own.find((s) => s.status === 'pending' && onDate(s)) ?? own.find((s) => s.status === 'current' && onDate(s)) ?? null;
    const other = own.find((s) => s.status === 'pending' && !onDate(s));
    const current = own.find((s) => s.status === 'current');
    const structure = structureOf(slug, w.name);
    const setClimbs = set ? climbs.filter((c) => c.set_id === set.id) : [];
    const setStretches = set ? stretchRows.filter((r) => r.set_id === set.id) : [];
    // the wall's pending set on another date is read too (a save moves and resizes it), so its climbs count towards the rev
    setFacts.push([w.id, ...[set, other].flatMap((x) => (x ? [x.id, x.name, x.notes, x.status] : [null, null, null, null]))]);
    const otherClimbs = other ? climbs.filter((c) => c.set_id === other.id) : [];
    for (const c of [...setClimbs, ...otherClimbs]) {
      climbCount += 1;
      versions += c.version;
      newest = Math.max(newest, c.updated_at);
      if (c.claimed_by) heldBy.add(c.claimed_by);
    }
    for (const r of setStretches) {
      stretchCount += 1;
      claimTimes += r.claimed_at;
      heldBy.add(r.staff_id);
    }
    const slotCount = setClimbs.filter((c) => c.stripped_at == null).length;
    const holderOf = new Map(setStretches.map((r) => [r.n, r.staff_id]));
    // a plan that shrank can leave held stretches past the end; they stay listed so their holders can see and release them
    const shown = Math.max(Math.ceil(slotCount / stretchSizes[i]!), ...setStretches.map((r) => r.n + 1));
    const liveClimbs = current ? climbs.filter((c) => c.set_id === current.id && c.stripped_at == null).map((c) => ({ id: c.id, colorId: c.color_id, grade: c.grade })) : [];
    if (!set) liveSeen.push(...liveClimbs.map((c) => [c.id, c.colorId, c.grade]));
    const ageDays = ageOf(current?.set_date ?? null, gym.timezone, today);
    const { rotationWeeks, limitWeeks } = rotationOf(wallSets[i]!.rotationWeeks, ropes.get(w.id)?.kind, staleWeeks, ropeTurnover);
    ages.push([ageDays, rotationWeeks, limitWeeks ?? null]);
    return {
      id: w.id,
      name: pieceName(slug, w.shown),
      structure: structure.name,
      wallOrder: structure.order,
      stretchSize: stretchSizes[i]!,
      targets: wallSets[i]!.gradeTargets ?? null,
      stretches: Array.from({ length: shown }, (_, n) => ({ n, staffId: holderOf.get(n) ?? null })),
      set: set ? { id: set.id, status: set.status, climbs: setClimbs.map(toClimb) } : null,
      otherPending: other ? { setDate: other.set_date, climbs: climbs.filter((c) => c.set_id === other.id && c.stripped_at == null).map(toClimb) } : null,
      live: liveClimbs,
      ageDays,
      rotationWeeks,
      ...(limitWeeks === undefined ? {} : { limitWeeks }),
    };
  });

  const names = Object.fromEntries(staff.map((p) => [p.id, p.name]));
  const away = [...heldBy].filter((id) => !(id in names));
  const [rope] = await Promise.all([
    ropeChecks(db, gym.id, ropes), // kinds, anchors and blend groups change the warnings without a climb write
    away.length
      ? db
          .prepare(`SELECT id, name FROM setter_staff WHERE gym_id = ? AND id IN (${away.map(() => '?').join(',')}) ORDER BY id`)
          .bind(gym.id, ...away)
          .all<{ id: string; name: string }>()
          .then(({ results }) => {
            for (const r of results) names[r.id] = r.name;
          })
      : null,
  ]);
  const out: SetterDay = { date, rev: [climbCount, versions, newest, stretchCount, claimTimes, stampOf([targets, wallSets.map((s) => s.gradeTargets ?? null), colors, clashes, stretchSizes, names, maxGrade, liveSeen, setFacts, ages, rope])].join('-'), me, targets, maxGrade, walls: day, colors, clashes, staff, names, warnings: [] };
  const check: Omit<CheckInput, 'me'> = {
    slots: daySlots(out),
    colors: colors.map((c) => ({ id: c.id, name: c.name, family: c.family })),
    clashes,
    staffNames: names,
    stretchSize: Object.fromEntries(day.map((w) => [w.id, w.stretchSize])),
    ...rope,
  };
  out.warnings = checkDay({ ...check, me });
  return { day: out, check };
}

/** The day as check slots: this date's climbs, plus the live climbs of walls with nothing on this date (those stay up). */
export function daySlots(day: SetterDay): CheckSlot[] {
  return day.walls.flatMap((w): CheckSlot[] => {
    const base = { wallId: w.id, wallName: w.name, structure: w.structure, wallOrder: w.wallOrder, tags: [] };
    if (w.set) return w.set.climbs.filter((c) => !c.stripped).map((c) => ({ ...base, id: c.id, colorId: c.colorId, grade: c.grade, tags: c.tags, staffId: c.claimedBy, stretch: c.stretch, pos: c.pos, live: false }));
    return w.live.map((c) => ({ ...base, id: c.id, colorId: c.colorId, grade: c.grade, staffId: null, stretch: null, pos: null, live: true }));
  });
}

/**
 * The day as the caller reads it: their unread notice count rides on it (the setter bell), and in its rev too, so a new
 * notice isn't answered with a 204. A plan save compares revs without it: a notice changes nothing on the plan.
 */
async function withUnread(db: D1Database, loading: Promise<SetterDay>, staffId: string): Promise<SetterDay> {
  const [day, unread] = await Promise.all([loading, unreadOf(db, staffId)]);
  return { ...day, rev: `${day.rev}~u${unread}`, unread };
}
const planRev = (rev: string) => rev.replace(/~u\d+$/, '');

dayRoutes.get('/gyms/:slug/day/:date', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id);
  const date = c.req.param('date');
  if (!isDay(date)) return fail(c, 400, 'invalid');
  const day = await withUnread(c.env.DB, loadDay(c.env.DB, gym, date, me.staffId), me.staffId);
  if (c.req.query('rev') === day.rev) return c.body(null, 204);
  return c.json(day);
});

type Pending = { id: string; wall_id: string; set_date: number; name: string };
type Slot = { id: string; set_id: string; color_id: string | null; grade: number | null; claimed_by: string | null };

const keyOf = (colorId: string | null, grade: number | null) => `${colorId}|${grade}`;
/** A guard for one set's statements, bound to its id: a set published between the read and the batch is left alone. */
const stillPending = "EXISTS (SELECT 1 FROM setter_sets WHERE id = ? AND status = 'pending')";
const isTaken = (s: Slot) => s.claimed_by != null;

dayRoutes.put('/gyms/:slug/day/:date', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id);
  await requireVektRun(c, gym.id);
  const date = c.req.param('date');
  if (!isDay(date)) return fail(c, 400, 'invalid');
  const plan = await body(c, DayPlanSchema);
  if (new Set(plan.walls.map((w) => w.wallId)).size !== plan.walls.length) return fail(c, 400, 'invalid');
  await checkColors(c, gym.id, plan.walls.flatMap((w) => w.distribution.map((d) => d.colorId)));
  const db = c.env.DB;

  const { results: gymWalls } = await db.prepare(`SELECT w.id, w.name, ${WALL_NAME_SQL} AS shown FROM walls w WHERE w.gym_id = ?`).bind(gym.id).all<WallRow>();
  const wallById = new Map(gymWalls.map((w) => [w.id, w]));
  if (plan.walls.some((w) => !wallById.has(w.wallId))) return fail(c, 404, 'wall_not_found');
  // A plan made from an older read of the day would undo what happened since: refuse it whole.
  if (planRev(plan.rev) !== (await loadDay(db, gym, date, me.staffId)).rev) return fail(c, 409, 'stale');

  const { results: pending } = await db
    .prepare("SELECT id, wall_id, set_date, name FROM setter_sets WHERE gym_id = ? AND status = 'pending'")
    .bind(gym.id)
    .all<Pending>();
  const { results: slots } = await db
    .prepare(
      `SELECT id, set_id, color_id, grade, claimed_by FROM setter_climbs
       WHERE deleted_at IS NULL AND stripped_at IS NULL AND set_id IN (SELECT id FROM setter_sets WHERE gym_id = ? AND status = 'pending') ORDER BY created_at DESC, id DESC`,
    )
    .bind(gym.id)
    .all<Slot>();
  // The newest created_at in each pending set, deleted rows too: a new row must sort after every row the set already has.
  const { results: newestRows } = await db
    .prepare("SELECT set_id, max(created_at) AS newest FROM setter_climbs WHERE set_id IN (SELECT id FROM setter_sets WHERE gym_id = ? AND status = 'pending') GROUP BY set_id")
    .bind(gym.id)
    .all<{ set_id: string; newest: number }>();
  const newestIn = new Map(newestRows.map((r) => [r.set_id, r.newest]));
  // Names of everyone who ever held a slot here, released from the team or not.
  const { results: people } = await db.prepare('SELECT id, name FROM setter_staff WHERE gym_id = ?').bind(gym.id).all<{ id: string; name: string }>();
  const staffName = new Map(people.map((p) => [p.id, p.name]));
  const holdersOf = (taken: Slot[]) => [...new Set(taken.map((s) => staffName.get(s.claimed_by!) ?? 'Someone'))];

  const at = Date.now();
  const statements: D1PreparedStatement[] = [];
  const holders: string[] = [];
  const planned = new Set(plan.walls.map((w) => w.wallId));
  const newWalls: string[] = []; // walls this save makes a first pending set for, in plan order
  const noon = noonOn(date, gym.timezone);
  // A slot someone takes between the read and this batch is left alone: the guard is the claim itself.
  const del = (setId: string, ids: string[]) =>
    ids.map((id) => db.prepare(`DELETE FROM setter_climbs WHERE id = ? AND claimed_by IS NULL AND ${stillPending}`).bind(id, setId));
  // round 1's climbInserts, but each insert lands only while the set is still pending
  const addTo = (setId: string, wallId: string, rows: { colorId: string | null; grade: number | null }[]) => {
    const insert = db.prepare(
      `INSERT INTO setter_climbs (id, set_id, wall_id, color_id, grade, status, created_at, updated_at) SELECT ?, ?, ?, ?, ?, 1, ?, ? WHERE ${stillPending}`,
    );
    const from = Math.max(at, (newestIn.get(setId) ?? -1) + 1);
    return rows.map((r, i) => insert.bind(crypto.randomUUID(), setId, wallId, r.colorId, r.grade, from + i, from + i, setId));
  };

  // Who holds stretches or slots on a wall this save replans or drops: told in the same batch, once the change has landed.
  const told: { setId: string; drafts: NoticeDraft[]; guard: string }[] = [];
  const actor = (await db.prepare('SELECT name FROM setter_staff WHERE id = ?').bind(me.staffId).first<{ name: string }>())?.name ?? 'Someone';
  const tell = async (setId: string, wallId: string, text: string, guard: string) =>
    told.push({ setId, guard, drafts: await holderDrafts(db, setId, 'plan', text, boardLink(gym.slug, date, wallId)) });

  for (const w of plan.walls) {
    const wall = wallById.get(w.wallId)!;
    const before = statements.length;
    const existing = pending.find((p) => p.wall_id === w.wallId);
    const want = new Map<string, { colorId: string; grade: number | null; n: number }>();
    for (const r of climbsOf(w.distribution)) {
      const k = keyOf(r.colorId, r.grade);
      want.set(k, { colorId: r.colorId, grade: r.grade, n: (want.get(k)?.n ?? 0) + 1 });
    }
    if (!existing) {
      newWalls.push(wall.id);
      const setId = crypto.randomUUID();
      statements.push(
        db
          .prepare("INSERT INTO setter_sets (id, gym_id, wall_id, name, set_date, notes, status, created_by, created_at) VALUES (?, ?, ?, ?, ?, NULL, 'pending', ?, ?)")
          .bind(setId, gym.id, wall.id, `${pieceName(gym.slug as GymSlug, wall.shown)} ${date}`, noon, me.userId, at),
        ...climbInserts(db, setId, wall.id, climbsOf(w.distribution), at).statements,
      );
      continue;
    }
    const was = localDay(existing.set_date, gym.timezone);
    if (was !== date) {
      // The name VEKT gave it ends in the day it was made for: it moves with the plan. A name a setter typed stays.
      const auto = `${pieceName(gym.slug as GymSlug, wall.shown)} ${was}`;
      const name = existing.name === auto ? `${pieceName(gym.slug as GymSlug, wall.shown)} ${date}` : existing.name;
      statements.push(db.prepare("UPDATE setter_sets SET set_date = ?, name = ? WHERE id = ? AND status = 'pending'").bind(noon, name, existing.id));
    }
    const mine = slots.filter((s) => s.set_id === existing.id && s.color_id != null); // newest first; slots with no colour are in no distribution
    const have = new Map<string, Slot[]>();
    for (const s of mine) have.set(keyOf(s.color_id, s.grade), [...(have.get(keyOf(s.color_id, s.grade)) ?? []), s]);
    const adds: { colorId: string | null; grade: number | null }[] = [];
    for (const k of new Set([...want.keys(), ...have.keys()])) {
      const rows = have.get(k) ?? [];
      const n = want.get(k)?.n ?? 0;
      if (n > rows.length) {
        const { colorId, grade } = want.get(k)!;
        adds.push(...Array.from({ length: n - rows.length }, () => ({ colorId, grade })));
      } else if (n < rows.length) {
        const free = rows.filter((s) => !isTaken(s));
        const drop = rows.length - n;
        if (free.length >= drop) statements.push(...del(existing.id, free.slice(0, drop).map((s) => s.id)));
        else holders.push(...holdersOf(rows.filter(isTaken)));
      }
    }
    if (adds.length) statements.push(...addTo(existing.id, wall.id, adds));
    if (statements.length > before) await tell(existing.id, wall.id, `${actor} changed the plan for ${pieceName(gym.slug as GymSlug, wall.shown)} (${shortDay(date)})`, "EXISTS (SELECT 1 FROM setter_sets WHERE id = ? AND status = 'pending')");
  }

  for (const p of pending) {
    if (planned.has(p.wall_id) || localDay(p.set_date, gym.timezone) !== date) continue;
    const mine = slots.filter((s) => s.set_id === p.id);
    const taken = mine.filter(isTaken);
    if (taken.length) holders.push(...holdersOf(taken));
    else {
      // Nothing is taken as far as this read knows; each delete re-checks, so a slot taken since keeps its set. Only live slots
      // count: a stripped or deleted one keeps claimed_by as a record, and those rows go with the set whoever had them, but only while the set itself is going (a live slot taken since keeps them).
      const noClaims = 'NOT EXISTS (SELECT 1 FROM setter_climbs WHERE set_id = ? AND claimed_by IS NOT NULL AND deleted_at IS NULL AND stripped_at IS NULL)';
      statements.push(
        db.prepare(`DELETE FROM setter_stretches WHERE set_id = ? AND ${noClaims} AND ${stillPending}`).bind(p.id, p.id, p.id),
        db.prepare(`DELETE FROM setter_climbs WHERE set_id = ? AND (deleted_at IS NOT NULL OR stripped_at IS NOT NULL) AND ${noClaims} AND ${stillPending}`).bind(p.id, p.id, p.id),
        db.prepare(`DELETE FROM setter_climbs WHERE set_id = ? AND ${noClaims} AND ${stillPending}`).bind(p.id, p.id, p.id),
        db.prepare("DELETE FROM setter_sets WHERE id = ? AND status = 'pending' AND NOT EXISTS (SELECT 1 FROM setter_climbs WHERE set_id = ?)").bind(p.id, p.id),
      );
      const name = pieceName(gym.slug as GymSlug, wallById.get(p.wall_id)?.shown ?? 'a wall');
      await tell(p.id, p.wall_id, `${actor} dropped ${name} from ${shortDay(date)}`, 'NOT EXISTS (SELECT 1 FROM setter_sets WHERE id = ?)');
    }
  }

  if (holders.length) return c.json({ error: 'slot_taken', holders: [...new Set(holders)] }, 409);
  const pushIds: string[] = [];
  for (const t of told) {
    const n = noticeInserts(db, gym.id, me.staffId, t.drafts, { sql: t.guard, args: [t.setId] }, at);
    statements.push(...n.statements);
    pushIds.push(...n.ids);
  }
  if (statements.length) {
    try {
      await db.batch(statements);
      afterResponse(c, pushNotices(c.env, pushIds));
      await dropOrphanedMedia(c.env, gym.id, at); // the slots and sets this save deleted take their media
    } catch (e) {
      if (isSecondPending(e)) {
        // a pending set landed on a wall since the read; the batch rolled back. Say which of the new walls it was.
        const hit = await db
          .prepare(`SELECT wall_id FROM setter_sets WHERE status = 'pending' AND wall_id IN (SELECT value FROM json_each(?))`)
          .bind(JSON.stringify(newWalls))
          .all<{ wall_id: string }>();
        const first = newWalls.find((id) => hit.results.some((r) => r.wall_id === id)) ?? newWalls[0]!;
        return c.json({ error: 'pending_exists', wall: pieceName(gym.slug as GymSlug, wallById.get(first)!.shown) }, 409);
      }
      throw e;
    }
  }
  // A wall with more or fewer climbs has more or fewer stretches: climbs already held get their spots for the new count now.
  for (const w of plan.walls) {
    const set = pending.find((p) => p.wall_id === w.wallId);
    if (set) await placeHeld(db, set.id, set.wall_id);
  }
  return c.json(await withUnread(db, loadDay(db, gym, date, me.staffId), me.staffId));
});
