// The gym screen (Plastic's gym overview): walls with set date, climb count, pending and stale marks; adopt.
import { Hono } from 'hono';
import type { SetterGym } from '@vekt/shared';
import type { Env } from '../index';
import { fail, gymOf, requireStaff } from './access';
import { adoptGym } from './adopt';
import { NOT_RETIRED_SQL, WALL_NAME_SQL } from './admin';
import { listColors } from './colors';
import { listStaff } from './staff';

export const gymRoutes = new Hono<{ Bindings: Env }>();

const WEEK = 7 * 86_400_000;

type WallSummary = { id: string; name: string; set_date: number | null; climbs: number; pending: number };

// Before adoption the wall's state is the game's live set (fed by Plastic); after, it is the setter tables'.
const PLASTIC_WALLS = `
  SELECT w.id, ${WALL_NAME_SQL} AS name, s.started_at AS set_date,
         (SELECT count(*) FROM climbs c WHERE c.set_id = s.id AND c.removed_at IS NULL) AS climbs, 0 AS pending
  FROM walls w
  LEFT JOIN sets s ON s.id = (SELECT id FROM sets WHERE wall_id = w.id AND status != 'archived' AND ended_at IS NULL ORDER BY started_at DESC LIMIT 1)
  WHERE w.gym_id = ? ORDER BY w.display_order`;
const VEKT_WALLS = `
  SELECT w.id, ${WALL_NAME_SQL} AS name, ss.set_date,
         (SELECT count(*) FROM setter_climbs sc WHERE sc.set_id = ss.id AND sc.stripped_at IS NULL AND sc.deleted_at IS NULL) AS climbs,
         EXISTS (SELECT 1 FROM setter_sets p WHERE p.wall_id = w.id AND p.status = 'pending') AS pending
  FROM walls w
  LEFT JOIN setter_sets ss ON ss.wall_id = w.id AND ss.status = 'current'
  WHERE w.gym_id = ? AND ${NOT_RETIRED_SQL} ORDER BY w.display_order`;

gymRoutes.get('/gyms/:slug', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id);
  const db = c.env.DB;
  const sg = await db.prepare('SELECT run_by_vekt, stale_weeks FROM setter_gyms WHERE gym_id = ?').bind(gym.id).first<{ run_by_vekt: number; stale_weeks: number }>();
  const runByVekt = sg?.run_by_vekt === 1;
  const staleWeeks = sg?.stale_weeks ?? 8;
  const { results } = await db.prepare(runByVekt ? VEKT_WALLS : PLASTIC_WALLS).bind(gym.id).all<WallSummary>();
  const now = Date.now();
  const payload: SetterGym = {
    slug: gym.slug,
    name: gym.name,
    role: me.role,
    runByVekt,
    staleWeeks,
    walls: results.map((w) => ({
      id: w.id,
      name: w.name,
      setDate: w.set_date,
      climbs: w.climbs,
      pending: w.pending === 1,
      stale: w.set_date != null && now - w.set_date > staleWeeks * WEEK,
    })),
    colors: await listColors(db, gym.id),
    staff: await listStaff(db, gym.id),
  };
  return c.json(payload);
});

gymRoutes.post('/gyms/:slug/adopt', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  const me = await requireStaff(c, gym.id, 'admin');
  if (!(await adoptGym(c.env.DB, gym.id, me.userId, Date.now()))) return fail(c, 409, 'adopted');
  return c.json({ ok: true });
});
