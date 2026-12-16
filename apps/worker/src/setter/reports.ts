// Reports for a head setter (round 2, stage 7; round 3 track C): what each setter set, the gym's live spread, how climbers
// took each live climb, and the gym's engagement over 12 months. Read-only. Spread, Climbs and Engagement read the game's
// own tables, so they work whether or not the gym is run in VEKT. Each report is a function too, so exports.ts writes
// the same rows as a CSV. Counts only: no climber names or ids.
import { Hono } from 'hono';
import {
  pieceName,
  type Engagement,
  type GymSlug,
  type SetterReportClimbsPlus,
  type SetterReportSettersPlus,
  type SetterReportSpread,
} from '@vekt/shared';
import type { Env } from '../index';
import { gymOf, requireStaff, type C, type GymRef } from './access';
import { WALL_NAME_SQL } from './admin';
import { localDay } from './assignment';
import { noonOn } from './day';
import { dayRange, daysBetween } from './days';
import { gymTargets } from './targets';
import { NOT_VOID } from '../voids';

export const reportRoutes = new Hono<{ Bindings: Env }>();

const DEFAULT_DAYS = 56;
const MAX_DAYS = 366;
const bump = (counts: Record<string, number>, key: string, by = 1) => void (counts[key] = (counts[key] ?? 0) + by);
const gradeKey = (grade: number | null) => (grade == null ? 'none' : String(grade));

/** A JSON list of strings back as one; anything else reads as empty. */
export function strings(json: string | null): string[] {
  try {
    const v: unknown = JSON.parse(json ?? '[]');
    return Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))] : [];
  } catch {
    return [];
  }
}

/** `from` and `to` as inclusive days in the gym's zone, at most 366 of them; the last 56 days ending today when missing. */
export const rangeOf = (c: C, timeZone: string) => dayRange(c, MAX_DAYS - 1, { days: DEFAULT_DAYS, timeZone });

type SetterRow = {
  id: string;
  set_id: string;
  wall_id: string;
  color_id: string | null;
  grade: number | null;
  setter_ids_json: string;
  tags_json: string;
  gem: number;
  date_set: number | null;
  set_date: number;
};

/** What each setter set from `from` to `to` (days in the gym's zone). Climbs of deleted sets don't count. */
export async function settersReport(db: D1Database, gym: GymRef, from: string, to: string): Promise<SetterReportSettersPlus> {
  // The SQL window is wider than the range by a day and a half each side; the exact test is on the gym's local day below.
  const lo = noonOn(from, gym.timezone) - 36 * 3_600_000;
  const hi = noonOn(to, gym.timezone) + 36 * 3_600_000;
  const { results } = await db
    .prepare(
      `SELECT sc.id, sc.set_id, sc.wall_id, sc.color_id, sc.grade, sc.setter_ids_json, sc.tags_json, sc.gem, sc.date_set, ss.set_date
       FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id
       WHERE ss.gym_id = ? AND ss.status IN ('current', 'past') AND ss.deleted_at IS NULL AND sc.deleted_at IS NULL
         AND coalesce(sc.date_set, ss.set_date) BETWEEN ? AND ?`,
    )
    .bind(gym.id, lo, hi)
    .all<SetterRow>();
  const inRange = results.filter((r) => {
    const day = localDay(r.date_set ?? r.set_date, gym.timezone);
    return day >= from && day <= to;
  });

  const { results: people } = await db.prepare('SELECT id, name FROM setter_staff WHERE gym_id = ?').bind(gym.id).all<{ id: string; name: string }>();
  const names = new Map(people.map((p) => [p.id, p.name]));
  type Acc = Omit<SetterReportSettersPlus['setters'][number], 'walls' | 'perSet' | 'topColor'> & { setIds: Set<string>; wallIds: Set<string>; colors: Record<string, number> };
  const by = new Map<string, Acc>();
  for (const r of inRange) {
    const tags = strings(r.tags_json);
    for (const id of strings(r.setter_ids_json)) {
      let s = by.get(id);
      if (!s) {
        s = { staffId: id, name: names.get(id) ?? 'Former setter', climbs: 0, sets: 0, gems: 0, grades: {}, styles: {}, setIds: new Set(), wallIds: new Set(), colors: {} };
        by.set(id, s);
      }
      s.climbs += 1;
      s.gems += r.gem ? 1 : 0;
      s.setIds.add(r.set_id);
      s.wallIds.add(r.wall_id);
      if (r.color_id) bump(s.colors, r.color_id);
      bump(s.grades, gradeKey(r.grade));
      for (const t of tags) bump(s.styles, t);
    }
  }
  const palette = await colorsOf(db, gym.id);
  const setters = [...by.values()]
    .map(({ setIds, wallIds, colors, ...s }) => {
      const [topId, topCount] = Object.entries(colors).sort((a, b) => b[1] - a[1] || (palette.get(a[0])?.name ?? '').localeCompare(palette.get(b[0])?.name ?? ''))[0] ?? [];
      const top = topId ? palette.get(topId) : undefined;
      return {
        ...s,
        sets: setIds.size,
        walls: wallIds.size,
        perSet: Math.round((s.climbs / Math.max(1, setIds.size)) * 10) / 10,
        topColor: top && topCount ? { name: top.name, hex: top.hex, count: topCount } : null,
      };
    })
    .sort((a, b) => b.climbs - a.climbs || a.name.localeCompare(b.name));
  const sg = await db.prepare('SELECT run_by_vekt FROM setter_gyms WHERE gym_id = ?').bind(gym.id).first<{ run_by_vekt: number }>();
  return { from, to, total: inRange.length, setters, runByVekt: sg?.run_by_vekt === 1 };
}

reportRoutes.get('/gyms/:slug/reports/setters', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  const { from, to } = rangeOf(c, gym.timezone);
  return c.json(await settersReport(c.env.DB, gym, from, to));
});

export type LiveRow = {
  id: string;
  wall_id: string;
  wall_name: string;
  grade_numeric: number | null;
  hold_color: string;
  hold_color2: string | null;
  set_at: number | null;
  started_at: number;
  style_tags_json: string;
  consensus_grade: number | null;
  sc_color_id: string | null;
  sc_grade: number | null;
  sc_setters: string | null;
  sc_tags: string | null; // the setter climb's tags: skills and the gym's own
  linked: string | null; // the setter climb's id
  sends: number;
  tries: number;
};

/**
 * The gym's live climbs with whatever VEKT knows about them. A climb with a setter_climbs row takes its colour, grade and
 * setters from it; one without (a gym still on Plastic) keeps its own grade and hold colour.
 */
export async function liveClimbs(db: D1Database, gymId: string, now = Date.now()): Promise<LiveRow[]> {
  const { results } = await db
    .prepare(
      `SELECT c.id, w.id AS wall_id, ${WALL_NAME_SQL} AS wall_name, c.grade_numeric, c.hold_color, c.hold_color2, c.set_at, s.started_at, c.style_tags_json, c.consensus_grade,
              sc.color_id AS sc_color_id, sc.grade AS sc_grade, sc.setter_ids_json AS sc_setters, sc.tags_json AS sc_tags, sc.id AS linked,
              (SELECT count(DISTINCT a.user_id) FROM ascents a WHERE a.climb_id = c.id AND (a.counts_for_territory = 1 OR a.reason = 'game_off') AND (a.hold_until IS NULL OR a.hold_until <= ?) AND ${NOT_VOID}) AS sends,
              (SELECT coalesce(sum(t.tries), 0) FROM climb_tries t WHERE t.climb_id = c.id) AS tries
       FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
       LEFT JOIN setter_climbs sc ON sc.id = (SELECT x.id FROM setter_climbs x WHERE x.live_climb_id = c.id AND x.deleted_at IS NULL ORDER BY x.created_at DESC, x.id DESC LIMIT 1)
       WHERE w.gym_id = ? AND s.status != 'archived' AND s.ended_at IS NULL AND c.removed_at IS NULL
         AND s.id NOT IN (SELECT live_set_id FROM setter_sets WHERE deleted_at IS NOT NULL AND live_set_id IS NOT NULL)
       ORDER BY w.display_order, w.name, c.spatial_index`,
    )
    .bind(now, gymId)
    .all<LiveRow>();
  return results;
}

export const gradeOf = (r: LiveRow) => (r.linked ? r.sc_grade : r.grade_numeric);

/** A live climb's setter tags as stored keys: the setter climb's (gym tags included; the climber map holds only the
 *  skills), else, for a climb with no setter climb (a gym still on Plastic), the climb's own. */
export const setterTagsOf = (r: LiveRow): string[] => strings(r.linked ? r.sc_tags : r.style_tags_json);

export async function colorsOf(db: D1Database, gymId: string) {
  const { results } = await db.prepare('SELECT id, name, hex, hex2 FROM setter_colors WHERE gym_id = ?').bind(gymId).all<{ id: string; name: string; hex: string; hex2: string | null }>();
  return new Map(results.map((r) => [r.id, r]));
}

export async function spreadReport(db: D1Database, gym: GymRef): Promise<SetterReportSpread> {
  const [rows, colors, targets] = await Promise.all([liveClimbs(db, gym.id), colorsOf(db, gym.id), gymTargets(db, gym.id)]);
  const grades: Record<string, number> = {};
  const styles: Record<string, number> = {};
  const byColor = new Map<string, SetterReportSpread['colors'][number]>();
  const byWall = new Map<string, SetterReportSpread['walls'][number]>();
  for (const r of rows) {
    const g = gradeKey(gradeOf(r));
    bump(grades, g);
    for (const t of setterTagsOf(r)) bump(styles, t);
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
  return payload;
}

reportRoutes.get('/gyms/:slug/reports/spread', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  return c.json(await spreadReport(c.env.DB, gym));
});

/** The gym's live climbs with how climbers took them; `setterClimbId` opens a climb in the editor. */
export async function climbsReport(db: D1Database, gym: GymRef): Promise<SetterReportClimbsPlus> {
  const [rows, colors] = await Promise.all([liveClimbs(db, gym.id), colorsOf(db, gym.id)]);
  const { results: people } = await db.prepare('SELECT id, name FROM setter_staff WHERE gym_id = ?').bind(gym.id).all<{ id: string; name: string }>();
  const names = new Map(people.map((p) => [p.id, p.name]));
  const today = localDay(Date.now(), gym.timezone);
  return {
    climbs: rows.map((r) => {
      const setterIds = r.linked ? strings(r.sc_setters) : [];
      const known = r.linked && r.sc_color_id ? colors.get(r.sc_color_id) : undefined;
      const grade = gradeOf(r);
      const consensus = r.consensus_grade;
      // Climbers' consensus was settled against the grade the live climb carried, so stiffness is measured from that.
      const hex = (known?.hex ?? r.hold_color).toLowerCase();
      const second = (known ? known.hex2 : r.hold_color2)?.toLowerCase() ?? null; // the live climb stores its one colour twice when it has no second
      return {
        id: r.id,
        wallName: pieceName(gym.slug as GymSlug, r.wall_name),
        colorId: known?.id ?? null,
        colorName: known?.name ?? null,
        hex,
        hex2: second && second !== hex ? second : null,
        grade,
        consensus,
        stiffness: r.grade_numeric != null && consensus != null ? consensus - r.grade_numeric : null,
        sends: r.sends,
        tries: r.tries,
        ageDays: Math.max(0, daysBetween(localDay(r.set_at ?? r.started_at, gym.timezone), today)),
        setters: setterIds.flatMap((id) => names.get(id) ?? []),
        setterIds,
        setterClimbId: r.linked,
        tags: setterTagsOf(r),
      };
    }),
  };
}

reportRoutes.get('/gyms/:slug/reports/climbs', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  return c.json(await climbsReport(c.env.DB, gym));
});

const monthOf = (day: string) => day.slice(0, 7);

/** The 12 months ending with this one, oldest first, as YYYY-MM. */
export function lastMonths(today: string, n = 12): string[] {
  const [y, m] = today.split('-').map(Number) as [number, number];
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });
}

/**
 * The last 12 months at the gym from VEKT's own tables: climbers who sent, tried or checked in each month (distinct
 * per month and over the year), check-in days (`visits`), sends (`ascents` that count) and tries (`climb_tries`), sends by
 * the grade the climb carried, and the live climbs nobody has sent or tried. Counts only.
 */
export async function engagementReport(db: D1Database, gym: GymRef, now = Date.now()): Promise<Engagement> {
  const today = localDay(now, gym.timezone);
  const months = lastMonths(today);
  const firstDay = `${months[0]}-01`;
  // Sends are kept by the gym's local day; the SQL window is a day wider, and the exact test is on the local day below.
  const lo = noonOn(firstDay, gym.timezone) - 36 * 3_600_000;
  const [sends, tries, visits, live] = await Promise.all([
    db
      .prepare(
        `SELECT a.user_id, a.effective_at, c.grade_numeric FROM ascents a LEFT JOIN climbs c ON c.id = a.climb_id
         WHERE a.gym_id = ? AND (a.counts_for_territory = 1 OR a.reason = 'game_off') AND ${NOT_VOID} AND a.effective_at >= ?`,
      )
      .bind(gym.id, lo)
      .all<{ user_id: string; effective_at: number; grade_numeric: number | null }>(),
    db.prepare('SELECT user_id, day, tries FROM climb_tries WHERE gym_id = ? AND day >= ?').bind(gym.id, firstDay).all<{ user_id: string; day: string; tries: number }>(),
    db.prepare('SELECT user_id, local_day FROM visits WHERE gym_id = ? AND local_day >= ?').bind(gym.id, firstDay).all<{ user_id: string; local_day: string }>(),
    liveClimbs(db, gym.id, now),
  ]);
  const by = new Map(months.map((m) => [m, { month: m, people: new Set<string>(), visits: 0, sends: 0, tries: 0 }]));
  const everyone = new Set<string>();
  const sendsByGrade: Record<string, number> = {};
  for (const s of sends.results) {
    const e = by.get(monthOf(localDay(s.effective_at, gym.timezone)));
    if (!e) continue;
    e.sends += 1;
    e.people.add(s.user_id);
    everyone.add(s.user_id);
    bump(sendsByGrade, gradeKey(s.grade_numeric));
  }
  for (const t of tries.results) {
    const e = by.get(monthOf(t.day));
    if (!e) continue;
    e.tries += t.tries;
    if (t.tries > 0) {
      e.people.add(t.user_id);
      everyone.add(t.user_id);
    }
  }
  for (const v of visits.results) {
    const e = by.get(monthOf(v.local_day));
    if (!e) continue;
    e.visits += 1;
    e.people.add(v.user_id);
    everyone.add(v.user_id);
  }
  return {
    from: months[0]!,
    to: months[months.length - 1]!,
    months: [...by.values()].map(({ people, ...m }) => ({ ...m, activeClimbers: people.size })),
    activeClimbers: everyone.size,
    sendsByGrade,
    liveClimbs: live.length,
    untriedLive: live.filter((r) => r.sends === 0 && r.tries === 0).length,
  };
}

reportRoutes.get('/gyms/:slug/reports/engagement', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  return c.json(await engagementReport(c.env.DB, gym));
});
