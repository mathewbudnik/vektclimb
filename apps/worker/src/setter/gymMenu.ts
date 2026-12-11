// The gym info menu (KAYA's gym menu): one JSON document per gym in setter_gyms.gym_menu_json. Staff read it, admins save it.
import { Hono } from 'hono';
import { GymMenuSchema, type GymMenu } from '@vekt/shared';
import type { Env } from '../index';
import { body, gymOf, requireStaff } from './access';

export const gymMenuRoutes = new Hono<{ Bindings: Env }>();

/** The saved menu; no row, no value or a value that no longer parses all read as an empty menu. */
async function readMenu(db: D1Database, gymId: string): Promise<GymMenu> {
  const r = await db.prepare('SELECT gym_menu_json FROM setter_gyms WHERE gym_id = ?').bind(gymId).first<{ gym_menu_json: string | null }>();
  if (!r?.gym_menu_json) return { items: [] };
  try {
    const parsed = GymMenuSchema.safeParse(JSON.parse(r.gym_menu_json));
    return parsed.success ? parsed.data : { items: [] };
  } catch {
    return { items: [] };
  }
}

gymMenuRoutes.get('/gyms/:slug/gym-menu', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  return c.json(await readMenu(c.env.DB, gym.id));
});

gymMenuRoutes.put('/gyms/:slug/gym-menu', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id, 'admin');
  const menu = await body(c, GymMenuSchema);
  await c.env.DB
    .prepare(
      `INSERT INTO setter_gyms (gym_id, gym_menu_json) VALUES (?, ?)
       ON CONFLICT (gym_id) DO UPDATE SET gym_menu_json = excluded.gym_menu_json`,
    )
    .bind(gym.id, JSON.stringify(menu))
    .run();
  return c.json(menu);
});
