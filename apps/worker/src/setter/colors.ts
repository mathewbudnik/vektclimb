// A gym's hold colours (Plastic's Settings → Colours): list, add, edit.
import { Hono } from 'hono';
import { ColorBodySchema, type SetterColor } from '@vekt/shared';
import type { Env } from '../index';
import { body, fail, gymOf, requireStaff } from './access';

export const colorRoutes = new Hono<{ Bindings: Env }>();

type ColorRow = { id: string; name: string; hex: string; hex2: string | null; grade_start: number | null; grade_end: number | null; sort: number };

export async function listColors(db: D1Database, gymId: string): Promise<SetterColor[]> {
  const { results } = await db
    .prepare('SELECT id, name, hex, hex2, grade_start, grade_end, sort FROM setter_colors WHERE gym_id = ? AND retired_at IS NULL ORDER BY sort, name')
    .bind(gymId)
    .all<ColorRow>();
  return results.map((r) => ({ id: r.id, name: r.name, hex: r.hex, hex2: r.hex2, gradeStart: r.grade_start, gradeEnd: r.grade_end, sort: r.sort }));
}

colorRoutes.get('/gyms/:slug/colors', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  return c.json(await listColors(c.env.DB, gym.id));
});

colorRoutes.post('/gyms/:slug/colors', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id, 'admin');
  const b = await body(c, ColorBodySchema);
  await c.env.DB
    .prepare('INSERT INTO setter_colors (id, gym_id, name, hex, hex2, grade_start, grade_end, sort) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), gym.id, b.name, b.hex.toLowerCase(), b.hex2?.toLowerCase() ?? null, b.gradeStart, b.gradeEnd, b.sort)
    .run();
  return c.json(await listColors(c.env.DB, gym.id));
});

colorRoutes.put('/gyms/:slug/colors/:id', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id, 'admin');
  const b = await body(c, ColorBodySchema);
  const res = await c.env.DB
    .prepare('UPDATE setter_colors SET name = ?, hex = ?, hex2 = ?, grade_start = ?, grade_end = ?, sort = ? WHERE id = ? AND gym_id = ?')
    .bind(b.name, b.hex.toLowerCase(), b.hex2?.toLowerCase() ?? null, b.gradeStart, b.gradeEnd, b.sort, c.req.param('id'), gym.id)
    .run();
  if (res.meta.changes === 0) return fail(c, 404, 'color_not_found');
  return c.json(await listColors(c.env.DB, gym.id));
});
