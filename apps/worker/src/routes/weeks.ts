// GET /api/me/weeks and PUT /api/me/goal: the weekly goal and streak, derived from the player's ascents and goal rows at read time.
import { DEFAULT_GYM, GoalBodySchema, isGymSlug, pieceName, type Weeks } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../auth';
import type { Env } from '../index';
import { spraySendsOf } from '../spray/history';
import { goalRowWeek, weeksOf, type GoalRow, type WeekRow } from '../weeks';
import { NOT_VOID } from '../voids';

const FALLBACK_TZ = 'America/Chicago';
const DAY_MS = 86_400_000;
/** Older than this, a send only decides whether its week was met (the streaks): it is read without its climb and wall. */
const DETAIL_DAYS = 12 * 7 + 7;

type Row = { id: string; at: number; flash: number; grade: number | null; wall: string; slug: string; tz: string };

async function weeksFor(env: Env, userId: string, now: number): Promise<Weeks> {
  const db = env.DB;
  const home = await db.prepare('SELECT timezone FROM gyms WHERE slug = ?').bind(DEFAULT_GYM).first<{ timezone: string }>();
  const cutoff = now - DETAIL_DAYS * DAY_MS;
  const [{ results: recent }, { results: older }] = await Promise.all([
    db
      .prepare(
        `SELECT a.id, a.effective_at AS at, a.is_flash AS flash, c.grade_numeric AS grade, w.name AS wall, g.slug AS slug, g.timezone AS tz
         FROM ascents a JOIN climbs c ON c.id = a.climb_id JOIN walls w ON w.id = a.wall_id JOIN gyms g ON g.id = a.gym_id
         WHERE a.user_id = ? AND ${NOT_VOID} AND a.effective_at > ? AND a.effective_at <= ?
         ORDER BY a.effective_at, a.id`,
      )
      .bind(userId, cutoff, now)
      .all<Row>(),
    db
      .prepare(
        `SELECT a.id, a.effective_at AS at, 0 AS flash, NULL AS grade, '' AS wall, g.slug AS slug, g.timezone AS tz
         FROM ascents a JOIN gyms g ON g.id = a.gym_id
         WHERE a.user_id = ? AND ${NOT_VOID} AND a.effective_at <= ?`,
      )
      .bind(userId, cutoff)
      .all<Row>(),
  ]);
  const results = [...older, ...recent];
  const { results: goalRows } = await db
    .prepare('SELECT week_start AS weekStart, sessions FROM weekly_goals WHERE user_id = ? ORDER BY week_start')
    .bind(userId)
    .all<GoalRow>();

  const rows: WeekRow[] = [];
  for (const r of results) {
    if (!isGymSlug(r.slug)) continue;
    rows.push({ id: r.id, at: r.at, flash: r.flash === 1, grade: r.grade, wall: pieceName(r.slug, r.wall), slug: r.slug, tz: r.tz });
  }
  // S5: spray sends count toward the goal (their wall already reads `Spray wall · …`).
  for (const r of await spraySendsOf(db, userId, { since: 0, until: now })) {
    if (isGymSlug(r.slug)) rows.push({ id: r.id, at: r.at, flash: r.flash === 1, grade: r.grade, wall: r.wall, slug: r.slug, tz: r.tz });
  }
  rows.sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return weeksOf(rows, goalRows, now, home?.timezone ?? FALLBACK_TZ);
}

export const weeksRoutes = new Hono<{ Bindings: Env }>();

weeksRoutes.get('/', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'private, no-store');
  return c.json(await weeksFor(c.env, player.id, Date.now()));
});

export const goalRoutes = new Hono<{ Bindings: Env }>();

goalRoutes.put('/', async (c) => {
  const player = await requirePlayer(c);
  c.header('Cache-Control', 'private, no-store');
  const parsed = GoalBodySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid', field: 'sessions' }, 400);

  const now = Date.now();
  const before = await weeksFor(c.env, player.id, now);
  const home = await c.env.DB.prepare('SELECT timezone FROM gyms WHERE slug = ?').bind(DEFAULT_GYM).first<{ timezone: string }>();
  const weekStart = goalRowWeek(before.goal, before.nextGoal !== null, now, home?.timezone ?? FALLBACK_TZ);
  const thisMonday = before.weeks.at(-1)?.weekStart;
  const db = c.env.DB;
  if (weekStart !== thisMonday && parsed.data.sessions === before.goal) {
    // Back to the goal already in force: nothing stays pending.
    await db.prepare('DELETE FROM weekly_goals WHERE user_id = ? AND week_start = ?').bind(player.id, weekStart).run();
  } else {
    await db
      .prepare(
        `INSERT INTO weekly_goals (user_id, week_start, sessions, updated_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(user_id, week_start) DO UPDATE SET sessions = excluded.sessions, updated_at = excluded.updated_at`,
      )
      .bind(player.id, weekStart, parsed.data.sessions, now)
      .run();
  }
  return c.json(await weeksFor(c.env, player.id, now));
});
