// The territory game's weekly streak and the climber's calendar (packages/shared/src/streakApi.ts says what each answers). Derived from the
// climber's own days at read time; only paused weeks are stored. Private sessions count: nobody else reads these.
import { MonthSchema, PauseBodySchema, isGymSlug, mondayOfDay, monthRows, pauseChoices, pieceName, plusDays, readStreak, resumed, type Calendar, type CalendarSend, type StreakAnswer } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import { climbDays, homeToday, sendWindow } from '../climbDays';
import type { Env } from '../index';
import { spraySendsOf } from '../spray/history';
import { localDay } from '../visits';
import { NOT_VOID } from '../voids';

async function streakOf(db: D1Database, userId: string, now: number): Promise<StreakAnswer> {
  const today = await homeToday(db, now);
  const [climbed, { results: paused }] = await Promise.all([
    climbDays(db, [userId], '1970-01-01', today),
    db.prepare('SELECT week_start FROM streak_pauses WHERE user_id = ? ORDER BY week_start').bind(userId).all<{ week_start: string }>(),
  ]);
  return { today, days: [...new Set(climbed.map((d) => d.day))].sort(), paused: paused.map((p) => p.week_start) };
}

export const streakRoutes = new Hono<{ Bindings: Env }>();

streakRoutes.get('/streak', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'private, no-store');
  return c.json(await streakOf(c.env.DB, player.id, Date.now()));
});

streakRoutes.post('/streak/pause', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'private, no-store');
  const parsed = PauseBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: 'weeks' }, 400);
  const db = c.env.DB;
  const now = Date.now();
  const answer = await streakOf(db, player.id, now);
  const streak = readStreak(answer);
  if (streak.count === 0) return c.json({ error: 'no_streak' }, 409);
  const { weeks } = pauseChoices(answer.today, streak)[parsed.data.weeks - 1]!;
  // All the weeks or none, and only while no pause is on or coming: of two posts at once, one wins and the other changes nothing.
  const r = await db
    .prepare(
      `INSERT INTO streak_pauses (user_id, week_start, created_at)
       SELECT ?1, value, ?2 FROM json_each(?3) WHERE NOT EXISTS (SELECT 1 FROM streak_pauses WHERE user_id = ?1 AND week_start >= ?4)`,
    )
    .bind(player.id, now, JSON.stringify(weeks), mondayOfDay(answer.today))
    .run();
  if (r.meta.changes === 0) return c.json({ error: 'already_paused' }, 409);
  return c.json({ ...answer, paused: [...answer.paused, ...weeks] } satisfies StreakAnswer);
});

streakRoutes.post('/streak/resume', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'private, no-store');
  const answer = await streakOf(c.env.DB, player.id, Date.now());
  await c.env.DB.prepare('DELETE FROM streak_pauses WHERE user_id = ? AND week_start >= ?').bind(player.id, mondayOfDay(answer.today)).run();
  return c.json(resumed(answer));
});

streakRoutes.get('/calendar', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'private, no-store');
  const month = MonthSchema.safeParse(c.req.query('month'));
  if (!month.success) return c.json({ error: 'invalid', field: 'month' }, 400);
  const db = c.env.DB;
  const today = await homeToday(db, Date.now());
  const rows = monthRows(month.data);
  const from = rows[0]!;
  const sunday = plusDays(rows.at(-1)!, 6);
  const to = sunday < today ? sunday : today;
  if (from > to) return c.json({ month: month.data, days: [] } satisfies Calendar);
  const w = sendWindow(from, to);
  const [climbed, { results: sends }, spray] = await Promise.all([
    climbDays(db, [player.id], from, to),
    db
      .prepare(
        `SELECT a.id, a.effective_at AS at, c.grade_label AS label, c.hold_color AS color, c.grade_numeric AS grade, w.name AS wall, g.slug AS slug, g.timezone AS tz
         FROM ascents a JOIN climbs c ON c.id = a.climb_id JOIN walls w ON w.id = a.wall_id JOIN gyms g ON g.id = a.gym_id
         WHERE a.user_id = ? AND ${NOT_VOID} AND a.effective_at > ? AND a.effective_at <= ?`,
      )
      .bind(player.id, w.since, w.until)
      .all<{ id: string; at: number; label: string | null; color: string | null; grade: number | null; wall: string; slug: string; tz: string }>(),
    spraySendsOf(db, player.id, w),
  ]);
  const byDay = new Map<string, CalendarSend[]>(climbed.map((d) => [d.day, []]));
  // Hardest first, a climb with no grade last, then in the order climbed.
  const all = [...sends.map((s) => ({ ...s, wall: isGymSlug(s.slug) ? pieceName(s.slug, s.wall) : s.wall })), ...spray];
  all.sort((a, b) => (b.grade ?? -1) - (a.grade ?? -1) || a.at - b.at || (a.id < b.id ? -1 : 1));
  // A day outside the grid, or at a gym the app doesn't know, has no entry to land in.
  for (const s of all) if (isGymSlug(s.slug)) byDay.get(localDay(s.at, s.tz))?.push({ id: s.id, grade: s.label ?? '', hold: s.color, wall: s.wall });
  return c.json({ month: month.data, days: [...byDay].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, list]) => ({ day, sends: list })) } satisfies Calendar);
});
