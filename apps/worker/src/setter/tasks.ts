// The crew's task list, setters' days off, and the calendar that joins them with set dates (setter round 2, stage 6).
import { Hono } from 'hono';
import { DayOffBodySchema, pieceName, TaskBodySchema, type GymSlug, type SetterCalendar, type SetterTask, type TaskBody } from '@vekt/shared';
import type { Env } from '../index';
import { body, fail, gymOf, requireStaff, type C, type GymRef } from './access';
import { shownName, wallAdminFacts, WALL_NAME_SQL } from './admin';
import { localDay } from './assignment';
import { DAY_MS, dayMs, dayRange, shiftDay } from './days';
import { ageOf, wallsWithRotation } from './due';
import { afterResponse, noticeInserts, pushNotices, tasksLink } from './notify';

/** The write of a task, with a notice for its assignee (when someone else gave it) landing only if the task has them now. */
async function writeTask(c: C, gym: GymRef, actor: string, write: D1PreparedStatement, id: string, assignee: string | null, title: string): Promise<void> {
  const db = c.env.DB;
  if (!assignee || assignee === actor) return void (await write.run());
  const who = (await db.prepare('SELECT name FROM setter_staff WHERE id = ?').bind(actor).first<{ name: string }>())?.name ?? 'Someone';
  const { statements, ids } = noticeInserts(
    db,
    gym.id,
    actor,
    [{ staffId: assignee, kind: 'task', text: `${who} gave you a task: ${title}`, link: tasksLink(gym.slug) }],
    { sql: 'EXISTS (SELECT 1 FROM setter_tasks WHERE id = ? AND assignee = ?)', args: [id, assignee] },
    Date.now(),
  );
  await db.batch([write, ...statements]);
  afterResponse(c, pushNotices(c.env, ids));
}

export const taskRoutes = new Hono<{ Bindings: Env }>();

const MAX_RANGE_DAYS = 62;
const inList = (n: number) => Array.from({ length: n }, () => '?').join(',');

type TaskRow = {
  id: string;
  gym_id: string;
  wall_id: string | null;
  kind: SetterTask['kind'];
  title: string;
  due_day: string | null;
  assignee: string | null;
  done_at: number | null;
  done_by: string | null;
  created_by: string;
  created_at: number;
  wall_name: string | null;
};
const TASK_SELECT = `SELECT t.*, ${WALL_NAME_SQL} AS wall_name FROM setter_tasks t LEFT JOIN walls w ON w.id = t.wall_id`;

const toTask = (gym: GymRef, r: TaskRow): SetterTask => ({
  id: r.id,
  kind: r.kind,
  title: r.title,
  wallId: r.wall_id,
  wallName: r.wall_name == null ? null : pieceName(gym.slug as GymSlug, r.wall_name),
  dueDay: r.due_day,
  assignee: r.assignee,
  doneAt: r.done_at,
  doneBy: r.done_by,
  createdBy: r.created_by,
});

/** Name of each staff id, removed staff included. */
async function namesOf(db: D1Database, gymId: string, ids: Iterable<string>): Promise<Record<string, string>> {
  const want = [...new Set(ids)];
  if (!want.length) return {};
  const { results } = await db.prepare(`SELECT id, name FROM setter_staff WHERE gym_id = ? AND id IN (${inList(want.length)})`).bind(gymId, ...want).all<{ id: string; name: string }>();
  return Object.fromEntries(results.map((r) => [r.id, r.name]));
}

/** Open tasks first (earliest due day first, so the most overdue lead; no date last), then done ones, newest done first. */
const byUrgency = (a: TaskRow, b: TaskRow): number => {
  if ((a.done_at == null) !== (b.done_at == null)) return a.done_at == null ? -1 : 1;
  if (a.done_at != null) return b.done_at! - a.done_at;
  if ((a.due_day == null) !== (b.due_day == null)) return a.due_day == null ? 1 : -1;
  return (a.due_day ?? '').localeCompare(b.due_day ?? '') || a.created_at - b.created_at;
};

/** A task body's wall and assignee must belong to this gym. */
async function checkRefs(c: C, gymId: string, t: TaskBody): Promise<void> {
  if (t.wallId && !(await c.env.DB.prepare('SELECT 1 AS ok FROM walls WHERE id = ? AND gym_id = ?').bind(t.wallId, gymId).first())) fail(c, 404, 'wall_not_found');
  if (t.assignee && !(await c.env.DB.prepare('SELECT 1 AS ok FROM setter_staff WHERE id = ? AND gym_id = ? AND removed_at IS NULL').bind(t.assignee, gymId).first())) fail(c, 400, 'invalid');
}

async function loadTask(c: C, id: string): Promise<{ gym: GymRef; row: TaskRow }> {
  const row = await c.env.DB.prepare(`${TASK_SELECT} WHERE t.id = ?`).bind(id).first<TaskRow>();
  if (!row) return fail(c, 404, 'task_not_found');
  const gym = await c.env.DB.prepare('SELECT id, slug, name, timezone FROM gyms WHERE id = ?').bind(row.gym_id).first<GymRef>();
  return { gym: gym!, row };
}

taskRoutes.get('/gyms/:slug/tasks', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  const open = c.req.query('open') === '1';
  const { results } = await c.env.DB.prepare(`${TASK_SELECT} WHERE t.gym_id = ?${open ? ' AND t.done_at IS NULL' : ''}`).bind(gym.id).all<TaskRow>();
  results.sort(byUrgency);
  const names = await namesOf(c.env.DB, gym.id, results.flatMap((r) => [r.created_by, r.assignee, r.done_by].filter((x): x is string => x != null)));
  return c.json({ tasks: results.map((r) => toTask(gym, r)), names });
});

taskRoutes.post('/gyms/:slug/tasks', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id);
  const t = await body(c, TaskBodySchema);
  await checkRefs(c, gym.id, t);
  const id = crypto.randomUUID();
  const write = c.env.DB
    .prepare('INSERT INTO setter_tasks (id, gym_id, wall_id, kind, title, due_day, assignee, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, gym.id, t.wallId ?? null, t.kind, t.title, t.dueDay ?? null, t.assignee ?? null, me.staffId, Date.now());
  await writeTask(c, gym, me.staffId, write, id, t.assignee ?? null, t.title);
  return c.json(toTask(gym, (await loadTask(c, id)).row));
});

taskRoutes.put('/tasks/:id', async (c) => {
  const { gym, row } = await loadTask(c, c.req.param('id'));
  const me = await requireStaff(c, gym.id);
  const t = await body(c, TaskBodySchema);
  await checkRefs(c, gym.id, t);
  const write = c.env.DB
    .prepare('UPDATE setter_tasks SET wall_id = ?, kind = ?, title = ?, due_day = ?, assignee = ? WHERE id = ?')
    .bind(t.wallId ?? null, t.kind, t.title, t.dueDay ?? null, t.assignee ?? null, row.id);
  // only a change of assignee tells anyone; editing the title of a task already yours doesn't
  await writeTask(c, gym, me.staffId, write, row.id, t.assignee && t.assignee !== row.assignee ? t.assignee : null, t.title);
  return c.json(toTask(gym, (await loadTask(c, row.id)).row));
});

// Two phones ticking the same task: the UPDATE only lands on an open task, so the first ticker and time stay.
taskRoutes.post('/tasks/:id/done', async (c) => {
  const { gym, row } = await loadTask(c, c.req.param('id'));
  const me = await requireStaff(c, gym.id);
  await c.env.DB.prepare('UPDATE setter_tasks SET done_at = ?, done_by = ? WHERE id = ? AND done_at IS NULL').bind(Date.now(), me.staffId, row.id).run();
  return c.json(toTask(gym, (await loadTask(c, row.id)).row));
});

taskRoutes.post('/tasks/:id/undone', async (c) => {
  const { gym, row } = await loadTask(c, c.req.param('id'));
  await requireStaff(c, gym.id);
  await c.env.DB.prepare('UPDATE setter_tasks SET done_at = NULL, done_by = NULL WHERE id = ?').bind(row.id).run();
  return c.json(toTask(gym, (await loadTask(c, row.id)).row));
});

taskRoutes.delete('/tasks/:id', async (c) => {
  const { gym, row } = await loadTask(c, c.req.param('id'));
  const me = await requireStaff(c, gym.id);
  if (row.done_at != null) return fail(c, 409, 'done');
  if (row.created_by !== me.staffId && me.role !== 'admin') return fail(c, 403, 'not_yours');
  await c.env.DB.prepare('DELETE FROM setter_tasks WHERE id = ? AND done_at IS NULL').bind(row.id).run();
  return c.json({ ok: true });
});

/** `from` and `to` query params: two real days, from <= to, at most 62 days apart. */
const rangeOf = (c: C) => dayRange(c, MAX_RANGE_DAYS);

taskRoutes.get('/gyms/:slug/days-off', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  const { from, to } = rangeOf(c);
  const { results } = await c.env.DB
    .prepare(
      `SELECT d.staff_id AS staffId, d.day FROM setter_days_off d JOIN setter_staff s ON s.id = d.staff_id
       WHERE s.gym_id = ? AND d.day BETWEEN ? AND ? ORDER BY d.day, d.staff_id`,
    )
    .bind(gym.id, from, to)
    .all<{ staffId: string; day: string }>();
  return c.json(results);
});

taskRoutes.put('/gyms/:slug/days-off', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id);
  const b = await body(c, DayOffBodySchema);
  if (b.staffId !== me.staffId && me.role !== 'admin') return fail(c, 403, 'not_yours');
  if (!(await c.env.DB.prepare('SELECT 1 AS ok FROM setter_staff WHERE id = ? AND gym_id = ?').bind(b.staffId, gym.id).first())) return fail(c, 400, 'invalid');
  await c.env.DB
    .prepare(b.off ? 'INSERT OR IGNORE INTO setter_days_off (staff_id, day) VALUES (?, ?)' : 'DELETE FROM setter_days_off WHERE staff_id = ? AND day = ?')
    .bind(b.staffId, b.day)
    .run();
  return c.json({ staffId: b.staffId, day: b.day, off: b.off });
});

type SetRow = { id: string; wall_id: string; set_date: number; status: 'pending' | 'current'; wall_name: string };
type SlotRow = { set_id: string; claimed_by: string | null };

taskRoutes.get('/gyms/:slug/calendar', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  const { from, to } = rangeOf(c);
  const db = c.env.DB;
  // A day's start in the gym's zone is within a day of its UTC midnight, so fetch a day wider each side, then keep what localDay says.
  const { results: allSets } = await db
    .prepare(
      `SELECT s.id, s.wall_id, s.set_date, s.status, ${WALL_NAME_SQL} AS wall_name FROM setter_sets s JOIN walls w ON w.id = s.wall_id
       WHERE s.gym_id = ? AND s.status IN ('pending', 'current') AND s.set_date BETWEEN ? AND ? ORDER BY w.display_order, w.name`,
    )
    .bind(gym.id, dayMs(from) - 2 * DAY_MS, dayMs(to) + 3 * DAY_MS)
    .all<SetRow>();
  const sets = allSets.filter((s) => {
    const d = localDay(s.set_date, gym.timezone);
    return d >= from && d <= to;
  });
  const slots = sets.length
    ? (
        await db
          .prepare(`SELECT set_id, claimed_by FROM setter_climbs WHERE deleted_at IS NULL AND stripped_at IS NULL AND set_id IN (${inList(sets.length)})`)
          .bind(...sets.map((s) => s.id))
          .all<SlotRow>()
      ).results
    : [];
  const { results: off } = await db
    .prepare(`SELECT d.staff_id, d.day FROM setter_days_off d JOIN setter_staff s ON s.id = d.staff_id WHERE s.gym_id = ? AND d.day BETWEEN ? AND ? ORDER BY d.day, d.staff_id`)
    .bind(gym.id, from, to)
    .all<{ staff_id: string; day: string }>();
  const { results: due } = await db
    .prepare('SELECT due_day AS day, COUNT(*) AS n FROM setter_tasks WHERE gym_id = ? AND done_at IS NULL AND due_day BETWEEN ? AND ? GROUP BY due_day')
    .bind(gym.id, from, to)
    .all<{ day: string; n: number }>();

  const days = new Map<string, SetterCalendar['days'][number]>();
  const dayOf = (day: string) => {
    let d = days.get(day);
    if (!d) days.set(day, (d = { day, sets: [], off: [], tasks: 0, due: [], dueWalls: [], conflicts: [] }));
    return d;
  };
  const heldOnDay = new Map<string, Map<string, number>>(); // day -> staff id -> slots held
  for (const s of sets) {
    const day = localDay(s.set_date, gym.timezone);
    const mine = slots.filter((x) => x.set_id === s.id);
    dayOf(day).sets.push({ wallId: s.wall_id, wallName: pieceName(gym.slug as GymSlug, s.wall_name), status: s.status, slots: mine.length, taken: mine.filter((x) => x.claimed_by).length });
    const held = heldOnDay.get(day) ?? new Map<string, number>();
    for (const x of mine) if (x.claimed_by) held.set(x.claimed_by, (held.get(x.claimed_by) ?? 0) + 1);
    heldOnDay.set(day, held);
  }
  for (const o of off) dayOf(o.day).off.push(o.staff_id);
  for (const t of due) dayOf(t.day).tasks = t.n;
  // Walls coming due: their current set's day plus the rotation; one already over shows on today, when today is in range.
  const today = localDay(Date.now(), gym.timezone);
  const facts = await wallAdminFacts(db, gym.id); // a retired wall never comes due; a renamed one shows its label
  for (const w of await wallsWithRotation(db, gym.id)) {
    if (w.set_date == null || w.rotationWeeks === 0 || facts.get(w.id)?.retiredAt != null) continue;
    const comes = shiftDay(localDay(w.set_date, gym.timezone), w.rotationWeeks * 7);
    const shown = comes < today ? today : comes;
    if (shown >= from && shown <= to) {
      const name = shownName(gym.slug, w.name, facts.get(w.id)?.label ?? null);
      dayOf(shown).due.push(name);
      dayOf(shown).dueWalls.push({ id: w.id, name, ageDays: ageOf(w.set_date, gym.timezone, today), rotationWeeks: w.rotationWeeks, ...(w.limitWeeks === undefined ? {} : { limitWeeks: w.limitWeeks }) });
    }
  }

  const names = await namesOf(db, gym.id, [...off.map((o) => o.staff_id), ...[...heldOnDay.values()].flatMap((m) => [...m.keys()])]);
  for (const d of days.values()) {
    for (const id of d.off) {
      const n = heldOnDay.get(d.day)?.get(id) ?? 0;
      if (n) d.conflicts.push(`${names[id] ?? 'Someone'} is off but holds ${n} ${n === 1 ? 'slot' : 'slots'}`);
    }
  }
  const out: SetterCalendar = { days: [...days.values()].sort((a, b) => a.day.localeCompare(b.day)), names: {} };
  const shown = new Set(out.days.flatMap((d) => d.off));
  out.names = Object.fromEntries(Object.entries(names).filter(([id]) => shown.has(id)));
  return c.json(out);
});
