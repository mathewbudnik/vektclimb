// GET /api/me/sessions: the player's ascents grouped by gym-local calendar day (a "session"), newest first,
// over the last 12 weeks, plus sends per gym-local week for the last 8 weeks. Derived at read time; nothing stored.
import { LOG_REASONS, holdName, type PlayerSession, type SessionClimb, type Sessions } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import type { Env } from '../index';

const GYM_SLUG = 'sst'; // pilot: one gym
const DAY_MS = 86_400_000;
const WINDOW_DAYS = 84;
const WEEKS = 8;

type Row = {
  id: string; at: number; flash: number; counts: number; hold_until: number | null; reason: string | null;
  label: string | null; color: string | null; wall: string; xp: number;
};

const localDay = (tz: string) => {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  return (ms: number) => fmt.format(ms);
};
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

  const gym = await db.prepare('SELECT id, timezone FROM gyms WHERE slug = ?').bind(GYM_SLUG).first<{ id: string; timezone: string }>();
  if (!gym) return c.json({ sessions: [], weeks: [] } satisfies Sessions);

  const day = localDay(gym.timezone);
  const thisMonday = dayNumber(mondayOf(day(now)));
  const weekStarts = Array.from({ length: WEEKS }, (_, i) => dayString(thisMonday - 7 * (WEEKS - 1 - i)));

  const { results } = await db
    .prepare(
      `SELECT a.id, a.logged_at AS at, a.is_flash AS flash, a.counts_for_territory AS counts, a.hold_until, a.reason,
              c.grade_label AS label, c.hold_color AS color, w.name AS wall,
              COALESCE((SELECT sum(x.xp) FROM xp_ledger x WHERE x.kind = 'send' AND x.ref_id = a.id), 0) AS xp
       FROM ascents a JOIN climbs c ON c.id = a.climb_id JOIN walls w ON w.id = a.wall_id
       WHERE a.user_id = ? AND a.gym_id = ? AND a.logged_at > ? AND a.logged_at <= ?
       ORDER BY a.logged_at DESC, a.id DESC`,
    )
    .bind(player.id, gym.id, now - WINDOW_DAYS * DAY_MS, now)
    .all<Row>();

  const byDay = new Map<string, PlayerSession>();
  const perWeek = new Map(weekStarts.map((w) => [w, 0]));
  for (const r of results) {
    const d = day(r.at);
    const wk = mondayOf(d);
    if (perWeek.has(wk)) perWeek.set(wk, (perWeek.get(wk) ?? 0) + 1);

    const scored = r.counts === 1 && (r.hold_until === null || r.hold_until <= now);
    const reasonParsed = LOG_REASONS.find((x) => x === r.reason) ?? null;
    const climb: SessionClimb = {
      ascentId: r.id,
      at: r.at,
      grade: r.label ?? '',
      hold: r.color ? holdName(r.color) : '',
      wall: r.wall,
      flash: r.flash === 1,
      scored,
      reason: scored ? null : reasonParsed,
    };
    let s = byDay.get(d);
    if (!s) byDay.set(d, (s = { day: d, start: r.at, end: r.at, sends: 0, flashes: 0, scored: 0, xp: 0, walls: [], climbs: [] }));
    s.start = Math.min(s.start, r.at);
    s.end = Math.max(s.end, r.at);
    s.sends += 1;
    s.flashes += climb.flash ? 1 : 0;
    s.scored += scored ? 1 : 0;
    s.xp += r.xp;
    if (!s.walls.includes(r.wall)) s.walls.push(r.wall);
    s.climbs.push(climb);
  }

  const sessions = [...byDay.values()].sort((a, b) => (a.day < b.day ? 1 : -1));
  return c.json({ sessions, weeks: weekStarts.map((weekStart) => ({ weekStart, sends: perWeek.get(weekStart) ?? 0 })) } satisfies Sessions);
});
