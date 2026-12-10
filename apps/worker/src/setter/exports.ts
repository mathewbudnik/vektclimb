// Setter round 3, track C: CSV exports. Setting data between two dates (one row per climb), and each report tab as a
// CSV with the same filter and sort as the screen. Any staff may export. Sent as a file (Content-Disposition); no climber
// names or ids in any of them.
import { Hono } from 'hono';
import {
  filterClimbs,
  gradeLabelOf,
  pieceName,
  QUICK_FILTERS,
  SORT_KEYS,
  sortClimbs,
  STATUS_NAMES,
  toCsv,
  type GymSlug,
  type QuickFilter,
  type SortKey,
} from '@vekt/shared';
import type { Env } from '../index';
import { fail, gymOf, requireStaff, type C, type GymRef } from './access';
import { WALL_NAME_SQL } from './admin';
import { localDay } from './assignment';
import { noonOn } from './day';
import { dayRange } from './days';
import { climberViewRoutes } from './climberView';
import { feedbackReport, feedbackRoutes } from './feedback';
import { climbsReport, colorsOf, engagementReport, rangeOf, settersReport, spreadReport } from './reports';
import { tagNamer } from './tags';

export const exportRoutes = new Hono<{ Bindings: Env }>();

/** Every wall is a boulder wall on this branch; once track R lands, the wall's kind goes here. */
const grade = (g: number | null) => gradeLabelOf(g, 'boulder');
const list = (xs: string[]) => xs.join('; ');

function csvFile(c: C, name: string, body: string) {
  return new Response(body, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${name}"`,
      'cache-control': 'private, no-store',
    },
  });
}

type SettingRow = {
  wall_name: string;
  color_id: string | null;
  grade: number | null;
  setter_ids_json: string;
  tags_json: string;
  status: number;
  date_set: number | null;
  set_date: number;
  stripped_at: number | null;
};

const strings = (json: string): string[] => {
  try {
    const v: unknown = JSON.parse(json);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

export const SETTING_HEADER = ['Wall', 'Colour', 'Grade', 'Setters', 'Style', 'Date set', 'Date stripped', 'Status'];

/** One row per climb set from `from` to `to` (days in the gym's zone), from published sets that weren't deleted. */
export async function settingData(db: D1Database, gym: GymRef, from: string, to: string): Promise<string> {
  const lo = noonOn(from, gym.timezone) - 36 * 3_600_000;
  const hi = noonOn(to, gym.timezone) + 36 * 3_600_000;
  const { results } = await db
    .prepare(
      `SELECT ${WALL_NAME_SQL} AS wall_name, sc.color_id, sc.grade, sc.setter_ids_json, sc.tags_json, sc.status, sc.date_set, ss.set_date, sc.stripped_at
       FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id JOIN walls w ON w.id = sc.wall_id
       WHERE ss.gym_id = ? AND ss.status IN ('current', 'past') AND ss.deleted_at IS NULL AND sc.deleted_at IS NULL
         AND coalesce(sc.date_set, ss.set_date) BETWEEN ? AND ?
       ORDER BY coalesce(sc.date_set, ss.set_date), w.display_order, sc.created_at, sc.id`,
    )
    .bind(gym.id, lo, hi)
    .all<SettingRow>();
  const [colors, people, tagName] = await Promise.all([
    colorsOf(db, gym.id),
    db.prepare('SELECT id, name FROM setter_staff WHERE gym_id = ?').bind(gym.id).all<{ id: string; name: string }>(),
    tagNamer(db, gym.id),
  ]);
  const names = new Map(people.results.map((p) => [p.id, p.name]));
  const rows = results.flatMap((r) => {
    const day = localDay(r.date_set ?? r.set_date, gym.timezone);
    if (day < from || day > to) return [];
    return [
      [
        pieceName(gym.slug as GymSlug, r.wall_name),
        r.color_id ? (colors.get(r.color_id)?.name ?? '') : '',
        grade(r.grade),
        list(strings(r.setter_ids_json).map((id) => names.get(id) ?? 'Former setter')),
        list(strings(r.tags_json).map(tagName)),
        day,
        r.stripped_at ? localDay(r.stripped_at, gym.timezone) : '',
        STATUS_NAMES[r.status] ?? String(r.status),
      ],
    ];
  });
  return toCsv(SETTING_HEADER, rows);
}

exportRoutes.get('/gyms/:slug/export/setting.csv', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  const { from, to } = dayRange(c, 365);
  return csvFile(c, `${gym.slug}-setting-${from}-to-${to}.csv`, await settingData(c.env.DB, gym, from, to));
});

const pick = <T extends string>(v: string | undefined, allowed: readonly T[]): T | null => (allowed.includes(v as T) ? (v as T) : null);

export const CLIMBS_HEADER = ['Wall', 'Colour', 'Grade', 'Climbers’ grade', 'Stiffness', 'Sends', 'Tries', 'Days up', 'Setters'];

/** The Climbs tab as shown: `filter`, `sort` and `dir` as on screen (sends, lowest first, when missing). */
export async function climbsCsv(db: D1Database, gym: GymRef, filter: QuickFilter | null, sort: SortKey, dir: 'asc' | 'desc'): Promise<string> {
  const report = await climbsReport(db, gym);
  const rows = sortClimbs(filterClimbs(report.climbs, filter), sort, dir);
  return toCsv(
    CLIMBS_HEADER,
    rows.map((r) => [r.wallName, r.colorName ?? r.hex ?? '', grade(r.grade), r.consensus == null ? '' : grade(r.consensus), r.stiffness ?? '', r.sends, r.tries, r.ageDays, list(r.setters)]),
  );
}

exportRoutes.get('/gyms/:slug/export/:report{[a-z]+\\.csv}', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  const staff = await requireStaff(c, gym.id);
  const db = c.env.DB;
  const report = c.req.param('report').replace(/\.csv$/, '');
  const file = (body: string) => csvFile(c, `${gym.slug}-${report}.csv`, body);
  // Climbs store tag keys; every CSV prints the gym's names for them.
  const tagNameOf = () => tagNamer(db, gym.id);
  switch (report) {
    case 'setters': {
      const { from, to } = rangeOf(c, gym.timezone);
      const [r, tagName] = await Promise.all([settersReport(db, gym, from, to), tagNameOf()]);
      return csvFile(
        c,
        `${gym.slug}-setters-${from}-to-${to}.csv`,
        toCsv(
          ['Setter', 'Climbs', 'Sets', 'Walls', 'Climbs per set', 'Gems', 'Most-set colour', 'Grades', 'Styles'],
          r.setters.map((s) => [
            s.name,
            s.climbs,
            s.sets,
            s.walls,
            s.perSet,
            s.gems,
            s.topColor ? `${s.topColor.name} (${s.topColor.count})` : '',
            list(Object.entries(s.grades).map(([g, n]) => `${g === 'none' ? 'V?' : grade(Number(g))} ${n}`)),
            list(Object.entries(s.styles).map(([t, n]) => `${tagName(t)} ${n}`)),
          ]),
        ),
      );
    }
    case 'spread': {
      const [r, tagName] = await Promise.all([spreadReport(db, gym), tagNameOf()]);
      const gradeName = (g: string) => (g === 'none' ? 'V?' : grade(Number(g)));
      return file(
        toCsv(['Section', 'Name', 'Climbs'], [
          ...Object.entries(r.grades).map(([g, n]) => ['Grade', gradeName(g), n]),
          ...r.colors.map((k) => ['Colour', k.name, k.count]),
          ...Object.entries(r.styles).map(([t, n]) => ['Style', tagName(t), n]),
          ...r.walls.map((w) => ['Wall', w.name, w.total]),
        ]),
      );
    }
    case 'climbs': {
      const sort = pick(c.req.query('sort'), SORT_KEYS) ?? 'sends';
      const dir = c.req.query('dir') === 'desc' ? 'desc' : 'asc';
      return file(await climbsCsv(db, gym, pick(c.req.query('filter'), QUICK_FILTERS), sort, dir));
    }
    case 'feedback': {
      const [r, tagName] = await Promise.all([feedbackReport(db, gym, staff.staffId, c.req.query('mine') === '1'), tagNameOf()]);
      return file(
        toCsv(
          ['Wall', 'Colour', 'Grade', 'Climbers’ grade', 'Votes harder', 'Votes as set', 'Votes easier', 'Sends', 'Tries', 'Setter styles', 'Climber styles', 'Reactions', 'Setters'],
          r.climbs.map((f) => [
            f.wallName,
            f.colorName ?? f.hex,
            grade(f.grade),
            f.consensus == null ? '' : grade(f.consensus),
            f.votes.harder,
            f.votes.asSet,
            f.votes.easier,
            f.sends,
            f.tries,
            list(f.setterTags.map(tagName)),
            list(Object.entries(f.climberStyles).map(([t, n]) => `${tagName(t)} ${n}`)),
            list(Object.entries(f.reactions).map(([k, n]) => `${k} ${n}`)),
            list(f.setters),
          ]),
        ),
      );
    }
    case 'engagement': {
      const r = await engagementReport(db, gym);
      return file(toCsv(['Month', 'Active climbers', 'Check-in days', 'Sends', 'Tries'], r.months.map((m) => [m.month, m.activeClimbers, m.visits, m.sends, m.tries])));
    }
    default:
      return fail(c, 404, 'no_such_report');
  }
});

/** Track C's routes in one, so routes.ts takes one line: what climbers see, feedback and exports (reports.ts is mounted already). */
export const dataRoutes = new Hono<{ Bindings: Env }>();
dataRoutes.route('/', climberViewRoutes);
dataRoutes.route('/', feedbackRoutes);
dataRoutes.route('/', exportRoutes);
