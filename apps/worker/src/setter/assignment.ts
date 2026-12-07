// Plastic's Assignment page: every set planned or put up on a chosen day, across the gym's walls, with its climbs.
// Days are the gym's own calendar days.
import { Hono } from 'hono';
import type { Assignment } from '@vekt/shared';
import type { Env } from '../index';
import { gymOf, requireStaff } from './access';
import { WALL_NAME_SQL } from './admin';
import { loadSet, SET_COLS, type SetRow } from './dto';

export const assignmentRoutes = new Hono<{ Bindings: Env }>();

/** "2026-12-06" for a moment, in the gym's time zone. */
export const localDay = (ms: number, timeZone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));

async function gymSets(db: D1Database, gymId: string) {
  const { results } = await db
    .prepare(
      `SELECT ${SET_COLS.split(',').map((col) => `s.${col.trim()}`).join(', ')}, ${WALL_NAME_SQL} AS wall_name FROM setter_sets s JOIN walls w ON w.id = s.wall_id
       WHERE s.gym_id = ? AND s.deleted_at IS NULL ORDER BY s.set_date DESC, w.display_order`,
    )
    .bind(gymId)
    .all<SetRow & { wall_name: string }>();
  return results;
}

assignmentRoutes.get('/gyms/:slug/set-dates', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  const days = [...new Set((await gymSets(c.env.DB, gym.id)).map((s) => localDay(s.set_date, gym.timezone)))];
  return c.json(days.sort().reverse());
});

assignmentRoutes.get('/gyms/:slug/assignment', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  const date = c.req.query('date') ?? localDay(Date.now(), gym.timezone);
  const sets = (await gymSets(c.env.DB, gym.id)).filter((s) => localDay(s.set_date, gym.timezone) === date);
  const payload: Assignment = {
    date,
    sets: await Promise.all(sets.map(async (s) => ({ wall: { id: s.wall_id, name: s.wall_name }, set: await loadSet(c.env.DB, s) }))),
  };
  return c.json(payload);
});
