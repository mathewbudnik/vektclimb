// GET /api/me/sessions: the player's ascents at every gym, grouped by (gym, gym-local calendar day) (a "session"),
// newest first, over the last 12 weeks, plus sends per local week for the last 8 weeks. Derived at read time; nothing stored.
import { DEFAULT_GYM, LOG_REASONS, holdName, isGymSlug, pieceName, type PlayerSession, type SessionClimb, type Sessions } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import { sentOnTry } from '../projects';
import type { Env } from '../index';

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 84;
const WEEKS = 8;

type Row = {
  id: string; at: number; flash: number; repeat: number; tries_before: number | null; counts: number; hold_until: number | null; reason: string | null;
  label: string | null; color: string | null; wall: string; xp: number; slug: string; tz: string;
};

const localDay = (tz: string) => {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  return (ms: number) => fmt.format(ms);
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
      `SELECT a.id, a.logged_at AS at, a.is_flash AS flash, a.is_repeat AS repeat, a.tries_before, a.counts_for_territory AS counts, a.hold_until, a.reason,
              c.grade_label AS label, c.hold_color AS color, w.name AS wall, g.slug AS slug, g.timezone AS tz,
              COALESCE((SELECT sum(x.xp) FROM xp_ledger x WHERE x.kind IN ('send', 'capture', 'capture_wall') AND x.ref_id = a.id), 0) AS xp
       FROM ascents a JOIN climbs c ON c.id = a.climb_id JOIN walls w ON w.id = a.wall_id JOIN gyms g ON g.id = a.gym_id
       WHERE a.user_id = ? AND a.logged_at > ? AND a.logged_at <= ?
       ORDER BY a.logged_at DESC, a.id DESC`,
    )
    .bind(player.id, now - WINDOW_DAYS * DAY_MS, now)
    .all<Row>();

  const byDay = new Map<string, PlayerSession>();
  const perWeek = new Map(weekStarts.map((w) => [w, 0]));
  for (const r of results) {
    if (!isGymSlug(r.slug)) continue;
    const d = localDay(r.tz)(r.at);
    const wk = mondayOf(d);
    if (perWeek.has(wk)) perWeek.set(wk, (perWeek.get(wk) ?? 0) + 1);

    const scored = r.counts === 1 && (r.hold_until === null || r.hold_until <= now);
    const reasonParsed = LOG_REASONS.find((x) => x === r.reason) ?? null;
    const wall = pieceName(r.slug, r.wall);
    const climb: SessionClimb = {
      ascentId: r.id,
      at: r.at,
      grade: r.label ?? '',
      hold: r.color ? holdName(r.color) : '',
      wall,
      flash: r.flash === 1,
      sentOnTry: sentOnTry(r.tries_before, r.flash === 1, r.repeat === 1),
      scored,
      reason: scored ? null : reasonParsed,
    };
    const key = `${r.slug}|${d}`;
    let s = byDay.get(key);
    if (!s) byDay.set(key, (s = { gym: r.slug, day: d, start: r.at, end: r.at, sends: 0, flashes: 0, scored: 0, xp: 0, walls: [], climbs: [] }));
    s.start = Math.min(s.start, r.at);
    s.end = Math.max(s.end, r.at);
    s.sends += 1;
    s.flashes += climb.flash ? 1 : 0;
    s.scored += scored ? 1 : 0;
    s.xp += r.xp;
    if (!s.walls.includes(wall)) s.walls.push(wall);
    s.climbs.push(climb);
  }

  // Tries counted per (gym, day) over the same window; a day with none reads 0.
  const { results: tryRows } = await db
    .prepare(
      `SELECT g.slug AS slug, t.day AS day, sum(t.tries) AS n FROM climb_tries t JOIN gyms g ON g.id = t.gym_id
       WHERE t.user_id = ? AND t.day >= ? GROUP BY g.slug, t.day`,
    )
    .bind(player.id, dayString(Math.floor((now - WINDOW_DAYS * DAY_MS) / DAY_MS) - 1))
    .all<{ slug: string; day: string; n: number }>();
  const triesByDay = new Map(tryRows.map((t) => [`${t.slug}|${t.day}`, t.n]));
  for (const [key, s] of byDay) s.tries = triesByDay.get(key) ?? 0;

  const sessions = [...byDay.values()].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.end - a.end));
  return c.json({ sessions, weeks: weekStarts.map((weekStart) => ({ weekStart, sends: perWeek.get(weekStart) ?? 0 })) } satisfies Sessions);
});
