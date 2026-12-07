// GET /api/me/sessions: the player's ascents at every gym, grouped by (gym, gym-local calendar day) (a "session"),
// newest first, over the last 12 weeks, plus sends per local week for the last 8 weeks. Derived at read time; nothing stored.
import { DEFAULT_GYM, isGymSlug, type PlayerSession, type Sessions } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import type { Env } from '../index';
import { groupSessions, localDay } from '../sessionGroups';

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 84;
const WEEKS = 8;

type Row = {
  id: string; userId: string; at: number; flash: 0 | 1; repeat: 0 | 1; tries_before: number | null; counts: 0 | 1; hold_until: number | null; reason: string | null;
  label: string | null; color: string | null; grade: number | null; wall: string; wallId: string; xp: number; slug: string; tz: string;
};

const FALLBACK_TZ = 'America/Chicago';
const dayNumber = (day: string) => Date.parse(`${day}T00:00:00Z`) / DAY_MS;
const dayString = (n: number) => new Date(n * DAY_MS).toISOString().slice(0, 10);
/** Monday on or before the given local day. */
const mondayOf = (day: string) => {
  const n = dayNumber(day);
  return dayString(n - ((new Date(n * DAY_MS).getUTCDay() + 6) % 7));
};

export const sessionsRoutes = new Hono<{ Bindings: Env }>();

sessionsRoutes.get('/', async (c) => {
  const player = await requirePlayer(c);
  const db = c.env.DB;
  const now = Date.now();
  c.header('Cache-Control', 'private, no-store');

  // The week chart uses the default gym's clock; each session's day uses its own gym's.
  const home = await db.prepare('SELECT timezone FROM gyms WHERE slug = ?').bind(DEFAULT_GYM).first<{ timezone: string }>();
  const thisMonday = dayNumber(mondayOf(localDay(home?.timezone ?? FALLBACK_TZ)(now)));
  const weekStarts = Array.from({ length: WEEKS }, (_, i) => dayString(thisMonday - 7 * (WEEKS - 1 - i)));

  const { results } = await db
    .prepare(
      `SELECT a.id, a.user_id AS userId, a.wall_id AS wallId, a.logged_at AS at, a.is_flash AS flash, a.is_repeat AS repeat, a.tries_before, a.counts_for_territory AS counts, a.hold_until, a.reason,
              c.grade_label AS label, c.hold_color AS color, c.grade_numeric AS grade, w.name AS wall, g.slug AS slug, g.timezone AS tz,
              COALESCE((SELECT sum(x.xp) FROM xp_ledger x WHERE x.kind IN ('send', 'capture', 'capture_wall') AND x.ref_id = a.id), 0) AS xp
       FROM ascents a JOIN climbs c ON c.id = a.climb_id JOIN walls w ON w.id = a.wall_id JOIN gyms g ON g.id = a.gym_id
       WHERE a.user_id = ? AND a.logged_at > ? AND a.logged_at <= ?
       ORDER BY a.logged_at DESC, a.id DESC`,
    )
    .bind(player.id, now - WINDOW_DAYS * DAY_MS, now)
    .all<Row>();

  const perWeek = new Map(weekStarts.map((w) => [w, 0]));
  for (const r of results) {
    if (!isGymSlug(r.slug)) continue;
    const wk = mondayOf(localDay(r.tz)(r.at));
    if (perWeek.has(wk)) perWeek.set(wk, (perWeek.get(wk) ?? 0) + 1);
  }

  const sessions: PlayerSession[] = groupSessions(
    results.map(({ hold_until, tries_before, ...r }) => ({ ...r, holdUntil: hold_until, triesBefore: tries_before })),
    { now, scoredOnly: false },
  ).map(({ userId: _u, climbs, ...s }) => ({ ...s, climbs: climbs.map(({ gradeNum: _g, color: _c, wallId: _w, ...k }) => k) }));

  // Tries counted per (gym, day) over the same window; a day with none reads 0.
  const { results: tryRows } = await db
    .prepare(
      `SELECT g.slug AS slug, t.day AS day, sum(t.tries) AS n FROM climb_tries t JOIN gyms g ON g.id = t.gym_id
       WHERE t.user_id = ? AND t.day >= ? GROUP BY g.slug, t.day`,
    )
    .bind(player.id, dayString(Math.floor((now - WINDOW_DAYS * DAY_MS) / DAY_MS) - 1))
    .all<{ slug: string; day: string; n: number }>();
  const triesByDay = new Map(tryRows.map((t) => [`${t.slug}|${t.day}`, t.n]));
  for (const s of sessions) s.tries = triesByDay.get(`${s.gym}|${s.day}`) ?? 0;

  // The check-in window per (gym, day), so the app can write an honest Apple Health workout. No coordinates are stored.
  const { results: visitRows } = await db
    .prepare('SELECT g.slug AS slug, v.local_day AS day, v.first_seen AS first, v.last_seen AS last FROM visits v JOIN gyms g ON g.id = v.gym_id WHERE v.user_id = ? AND v.local_day >= ?')
    .bind(player.id, dayString(Math.floor((now - WINDOW_DAYS * DAY_MS) / DAY_MS) - 1))
    .all<{ slug: string; day: string; first: number; last: number }>();
  const visitByDay = new Map(visitRows.map((v) => [`${v.slug}|${v.day}`, v]));
  for (const s of sessions) {
    const v = visitByDay.get(`${s.gym}|${s.day}`);
    if (v) Object.assign(s, { seenFrom: v.first, seenTo: v.last });
  }
  return c.json({ sessions, weeks: weekStarts.map((weekStart) => ({ weekStart, sends: perWeek.get(weekStart) ?? 0 })) } satisfies Sessions);
});
