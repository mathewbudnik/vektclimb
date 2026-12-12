// GET /api/me/sessions: the player's ascents at every gym, grouped by (gym, gym-local calendar day) (a "session"),
// newest first, over the last 12 weeks, plus sends per local week for the last 8 weeks. Derived at read time; nothing stored.
import { DEFAULT_GYM, isGymSlug, type ImportedDay, type PlayerSession, type Sessions } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import type { Env } from '../index';
import { groupSessions, localDay, type SendRow } from '../sessionGroups';
import { spraySendsOf } from '../spray/history';
import { triedDays } from '../triedDays';
import { NOT_VOID, REPEAT_LIVE } from '../voids';

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 84;
const WEEKS = 8;
const IMPORTED_DAYS_MAX = 100;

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
      `SELECT a.id, a.user_id AS userId, a.wall_id AS wallId, a.effective_at AS at, a.is_flash AS flash, CASE WHEN ${REPEAT_LIVE} THEN 0 ELSE a.is_repeat END AS repeat, a.tries_before, a.counts_for_territory AS counts, a.hold_until, a.reason,
              c.grade_label AS label, c.hold_color AS color, c.grade_numeric AS grade, w.name AS wall, g.slug AS slug, g.timezone AS tz,
              COALESCE((SELECT sum(x.xp) FROM xp_ledger x WHERE x.kind IN ('send', 'capture', 'capture_wall') AND x.ref_id = a.id), 0) AS xp
       FROM ascents a JOIN climbs c ON c.id = a.climb_id JOIN walls w ON w.id = a.wall_id JOIN gyms g ON g.id = a.gym_id
       WHERE a.user_id = ? AND ${NOT_VOID} AND a.effective_at > ? AND a.effective_at <= ?
       ORDER BY a.effective_at DESC, a.id DESC`,
    )
    .bind(player.id, now - WINDOW_DAYS * DAY_MS, now)
    .all<Row>();

  // S5: spray sends, from their own table, newest first with the ascents.
  const spray = await spraySendsOf(db, player.id, { since: now - WINDOW_DAYS * DAY_MS, until: now, viewerId: player.id });
  const rows: SendRow[] = [
    ...results.map(({ hold_until, tries_before, ...r }) => ({ ...r, holdUntil: hold_until, triesBefore: tries_before })),
    ...spray,
  ].sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));

  const perWeek = new Map(weekStarts.map((w) => [w, 0]));
  for (const r of rows) {
    if (!isGymSlug(r.slug)) continue;
    const wk = mondayOf(localDay(r.tz)(r.at));
    if (perWeek.has(wk)) perWeek.set(wk, (perWeek.get(wk) ?? 0) + 1);
  }

  const sessions: PlayerSession[] = groupSessions(rows, { now, scoredOnly: false }).map(({ userId: _u, climbs, ...s }) => ({ ...s, climbs: climbs.map(({ gradeNum: _g, color: _c, wallId: _w, ...k }) => k) }));

  // Tries per (gym, day) over the same window. A day with tries and no send is a session of its own, with no climbs.
  const tried = await triedDays(db, player.id, dayString(Math.floor((now - WINDOW_DAYS * DAY_MS) / DAY_MS) - 1));
  const byKey = new Map(sessions.map((s) => [`${s.gym}|${s.day}`, s]));
  for (const t of tried) {
    const s = byKey.get(`${t.gym}|${t.day}`);
    if (s) s.tries = t.tries;
    // Same window as the sends: the tries' day must be on or after the gym-local day 12 weeks ago.
    else if (t.day >= localDay(t.tz)(now - WINDOW_DAYS * DAY_MS))
      sessions.push({ gym: t.gym, day: t.day, start: t.start, end: t.end, sends: 0, flashes: 0, scored: 0, xp: 0, walls: t.walls, climbs: [], tries: t.tries });
  }
  for (const s of sessions) s.tries ??= 0;
  sessions.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.end - a.end));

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

  // K24: climbs imported from a CSV, one entry per day, newest first. Left out entirely when there are none.
  const { results: importedRows } = await db
    .prepare('SELECT id, day, grade_label, grade_numeric, flash, stars, note FROM imported_sends WHERE user_id = ? ORDER BY day DESC, id')
    .bind(player.id)
    .all<{ id: string; day: string; grade_label: string; grade_numeric: number; flash: number; stars: number | null; note: string | null }>();
  const importedByDay = new Map<string, ImportedDay & { top: number }>();
  for (const r of importedRows) {
    let d = importedByDay.get(r.day);
    if (!d) importedByDay.set(r.day, (d = { day: r.day, sends: 0, flashes: 0, hardest: null, climbs: [], top: -1 }));
    d.sends += 1;
    d.flashes += r.flash;
    if (r.grade_numeric > d.top) Object.assign(d, { top: r.grade_numeric, hardest: r.grade_label });
    d.climbs.push({ id: r.id, grade: r.grade_label, flash: r.flash === 1, stars: r.stars, note: r.note });
  }
  const importedDays = [...importedByDay.values()].map(({ top: _t, ...d }) => d);
  const imported = importedDays.length === 0 ? {} : { imported: importedDays.slice(0, IMPORTED_DAYS_MAX), importedMoreDays: Math.max(0, importedDays.length - IMPORTED_DAYS_MAX) };

  return c.json({ sessions, weeks: weekStarts.map((weekStart) => ({ weekStart, sends: perWeek.get(weekStart) ?? 0 })), ...imported } satisfies Sessions);
});
