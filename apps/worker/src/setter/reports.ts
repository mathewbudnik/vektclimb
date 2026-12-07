// Reports for a head setter (round 2, stage 7): what each setter set, the gym's live spread, how climbers took each live climb.
// Read-only. Spread and Climbs read the game's live climbs, so they work whether or not the gym is run in VEKT.
import { Hono } from 'hono';
import { DayStringSchema, pieceName, type GymSlug, type SetterReportClimbs, type SetterReportSetters, type SetterReportSpread } from '@vekt/shared';
import type { Env } from '../index';
import { fail, gymOf, requireStaff, type C } from './access';
import { localDay } from './assignment';
import { noonOn } from './day';
import { gymTargets } from './targets';

export const reportRoutes = new Hono<{ Bindings: Env }>();

const DAY_MS = 86_400_000;
const DEFAULT_DAYS = 56;
const MAX_DAYS = 366;

const shiftDay = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
const bump = (counts: Record<string, number>, key: string, by = 1) => void (counts[key] = (counts[key] ?? 0) + by);
const gradeKey = (grade: number | null) => (grade == null ? 'none' : String(grade));

/** A JSON list of strings back as one; anything else reads as empty. */
function strings(json: string | null): string[] {
  try {
    const v: unknown = JSON.parse(json ?? '[]');
    return Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : [];
  } catch {
    return [];
  }
}

/** `from` and `to` as inclusive days in the gym's zone; the last 56 days ending today when missing. */
function rangeOf(c: C, timeZone: string): { from: string; to: string } {
  const q = (name: string) => {
    const v = c.req.query(name);
    if (v === undefined) return undefined;
    return DayStringSchema.safeParse(v).success ? v : fail(c, 400, 'invalid');
  };
  const givenFrom = q('from');
  const to = q('to') ?? localDay(Date.now(), timeZone);
  const from = givenFrom ?? shiftDay(to, 1 - DEFAULT_DAYS);
  const span = daysBetween(from, to);
  if (span < 0 || span + 1 > MAX_DAYS) return fail(c, 400, 'invalid');
  return { from, to };
}

type SetterRow = { id: string; set_id: string; grade: number | null; setter_ids_json: string; tags_json: string; gem: number; date_set: number | null; set_date: number };

reportRoutes.get('/gyms/:slug/reports/setters', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  const { from, to } = rangeOf(c, gym.timezone);
  const db = c.env.DB;
  // The SQL window is wider than the range by a day and a half each side; the exact test is on the gym's local day below.
  const lo = noonOn(from, gym.timezone) - 36 * 3_600_000;
  const hi = noonOn(to, gym.timezone) + 36 * 3_600_000;
  const { results } = await db
    .prepare(
      `SELECT sc.id, sc.set_id, sc.grade, sc.setter_ids_json, sc.tags_json, sc.gem, sc.date_set, ss.set_date
       FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id
       WHERE ss.gym_id = ? AND ss.status IN ('current', 'past') AND sc.deleted_at IS NULL AND coalesce(sc.date_set, ss.set_date) BETWEEN ? AND ?`,
    )
    .bind(gym.id, lo, hi)
    .all<SetterRow>();
  const inRange = results.filter((r) => {
    const day = localDay(r.date_set ?? r.set_date, gym.timezone);
    return day >= from && day <= to;
  });

  const { results: people } = await db.prepare('SELECT id, name FROM setter_staff WHERE gym_id = ?').bind(gym.id).all<{ id: string; name: string }>();
  const names = new Map(people.map((p) => [p.id, p.name]));
  const by = new Map<string, SetterReportSetters['setters'][number] & { setIds: Set<string> }>();
  for (const r of inRange) {
    const tags = strings(r.tags_json);
    for (const id of strings(r.setter_ids_json)) {
      let s = by.get(id);
      if (!s) by.set(id, (s = { staffId: id, name: names.get(id) ?? 'Former setter', climbs: 0, sets: 0, gems: 0, grades: {}, styles: {}, setIds: new Set() }));
      s.climbs += 1;
      s.gems += r.gem ? 1 : 0;
      s.setIds.add(r.set_id);
      bump(s.grades, gradeKey(r.grade));
      for (const t of tags) bump(s.styles, t);
    }
  }
  const setters = [...by.values()]
    .map(({ setIds, ...s }) => ({ ...s, sets: setIds.size }))
    .sort((a, b) => b.climbs - a.climbs || a.name.localeCompare(b.name));
  const sg = await db.prepare('SELECT run_by_vekt FROM setter_gyms WHERE gym_id = ?').bind(gym.id).first<{ run_by_vekt: number }>();
  return c.json({ from, to, total: inRange.length, setters, runByVekt: sg?.run_by_vekt === 1 } satisfies SetterReportSetters);
});

type LiveRow = {
  id: string;
  wall_id: string;
  wall_name: string;
  grade_numeric: number | null;
  hold_color: string;
  set_at: number | null;
  started_at: number;
  style_tags_json: string;
  consensus_grade: number | null;
  sc_color_id: string | null;
  sc_grade: number | null;
  sc_setters: string | null;
  linked: number | null;
  sends: number;
  tries: number;
};

/**
 * The gym's live climbs with whatever VEKT knows about them. A climb with a setter_climbs row takes its colour, grade and
 * setters from it; one without (a gym still on Plastic) keeps its own grade and hold colour.
 */
async function liveClimbs(db: D1Database, gymId: string, now = Date.now()): Promise<LiveRow[]> {
  const { results } = await db
    .prepare(
      `SELECT c.id, w.id AS wall_id, w.name AS wall_name, c.grade_numeric, c.hold_color, c.set_at, s.started_at, c.style_tags_json, c.consensus_grade,
              sc.color_id AS sc_color_id, sc.grade AS sc_grade, sc.setter_ids_json AS sc_setters, sc.id AS linked,
              (SELECT count(DISTINCT a.user_id) FROM ascents a WHERE a.climb_id = c.id AND a.counts_for_territory = 1 AND (a.hold_until IS NULL OR a.hold_until <= ?)) AS sends,
              (SELECT coalesce(sum(t.tries), 0) FROM climb_tries t WHERE t.climb_id = c.id) AS tries
       FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
       LEFT JOIN setter_climbs sc ON sc.id = (SELECT x.id FROM setter_climbs x WHERE x.live_climb_id = c.id AND x.deleted_at IS NULL ORDER BY x.created_at DESC, x.id DESC LIMIT 1)
       WHERE w.gym_id = ? AND s.status != 'archived' AND s.ended_at IS NULL AND c.removed_at IS NULL
       ORDER BY w.display_order, w.name, c.spatial_index`,
    )
    .bind(now, gymId)
    .all<LiveRow>();
  return results;
}

const gradeOf = (r: LiveRow) => (r.linked ? r.sc_grade : r.grade_numeric);

async function colorsOf(db: D1Database, gymId: string) {
  const { results } = await db.prepare('SELECT id, name, hex FROM setter_colors WHERE gym_id = ?').bind(gymId).all<{ id: string; name: string; hex: string }>();
  return new Map(results.map((r) => [r.id, r]));
}

reportRoutes.get('/gyms/:slug/reports/spread', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  const db = c.env.DB;
  const [rows, colors, targets] = await Promise.all([liveClimbs(db, gym.id), colorsOf(db, gym.id), gymTargets(db, gym.id)]);
  const grades: Record<string, number> = {};
  const styles: Record<string, number> = {};
  const byColor = new Map<string, SetterReportSpread['colors'][number]>();
  const byWall = new Map<string, SetterReportSpread['walls'][number]>();
  for (const r of rows) {
    const g = gradeKey(gradeOf(r));
    bump(grades, g);
    for (const t of strings(r.style_tags_json)) bump(styles, t);
    const known = r.linked && r.sc_color_id ? colors.get(r.sc_color_id) : undefined;
    const hex = (known?.hex ?? r.hold_color).toLowerCase();
    const key = known ? known.id : hex;
    const entry = byColor.get(key) ?? { colorId: known?.id ?? null, name: known?.name ?? hex, hex, count: 0 };
    entry.count += 1;
    byColor.set(key, entry);
    const wall = byWall.get(r.wall_id) ?? { id: r.wall_id, name: pieceName(gym.slug as GymSlug, r.wall_name), total: 0, grades: {} };
    wall.total += 1;
    bump(wall.grades, g);
    byWall.set(r.wall_id, wall);
  }
  const payload: SetterReportSpread = {
    total: rows.length,
    grades,
    colors: [...byColor.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    styles,
    targets,
    walls: [...byWall.values()],
  };
  return c.json(payload);
});

reportRoutes.get('/gyms/:slug/reports/climbs', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  const db = c.env.DB;
  const [rows, colors] = await Promise.all([liveClimbs(db, gym.id), colorsOf(db, gym.id)]);
  const { results: people } = await db.prepare('SELECT id, name FROM setter_staff WHERE gym_id = ?').bind(gym.id).all<{ id: string; name: string }>();
  const names = new Map(people.map((p) => [p.id, p.name]));
  const today = localDay(Date.now(), gym.timezone);
  const payload: SetterReportClimbs = {
    climbs: rows.map((r) => {
      const known = r.linked && r.sc_color_id ? colors.get(r.sc_color_id) : undefined;
      const grade = gradeOf(r);
      const consensus = r.consensus_grade;
      // Climbers' consensus was settled against the grade the live climb carried, so stiffness is measured from that.
      return {
        id: r.id,
        wallName: pieceName(gym.slug as GymSlug, r.wall_name),
        colorName: known?.name ?? null,
        hex: (known?.hex ?? r.hold_color).toLowerCase(),
        grade,
        consensus,
        stiffness: r.grade_numeric != null && consensus != null ? consensus - r.grade_numeric : null,
        sends: r.sends,
        tries: r.tries,
        ageDays: Math.max(0, daysBetween(localDay(r.set_at ?? r.started_at, gym.timezone), today)),
        setters: r.linked ? strings(r.sc_setters).flatMap((id) => names.get(id) ?? []) : [],
      };
    }),
  };
  return c.json(payload);
});
