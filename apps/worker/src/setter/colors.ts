// A gym's hold colours (Plastic's Settings → Colours): list, add, edit.
import { Hono } from 'hono';
import { ClashBodySchema, ColorBodySchema, familyOfName, type Clash, type ColorFamily, type SetterColor } from '@vekt/shared';
import type { Env } from '../index';
import { body, fail, gymOf, requireStaff } from './access';

export const colorRoutes = new Hono<{ Bindings: Env }>();

type ColorRow = { id: string; name: string; hex: string; hex2: string | null; grade_start: number | null; grade_end: number | null; sort: number; family: ColorFamily };

export async function listColors(db: D1Database, gymId: string): Promise<SetterColor[]> {
  const { results } = await db
    .prepare('SELECT id, name, hex, hex2, grade_start, grade_end, sort, family FROM setter_colors WHERE gym_id = ? AND retired_at IS NULL ORDER BY sort, name, id')
    .bind(gymId)
    .all<ColorRow>();
  return results.map((r) => ({ id: r.id, name: r.name, hex: r.hex, hex2: r.hex2, gradeStart: r.grade_start, gradeEnd: r.grade_end, sort: r.sort, family: r.family }));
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
    .prepare('INSERT INTO setter_colors (id, gym_id, name, hex, hex2, grade_start, grade_end, sort, family) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), gym.id, b.name, b.hex.toLowerCase(), b.hex2?.toLowerCase() ?? null, b.gradeStart, b.gradeEnd, b.sort, b.family ?? familyOfName(b.name))
    .run();
  return c.json(await listColors(c.env.DB, gym.id));
});

colorRoutes.put('/gyms/:slug/colors/:id', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id, 'admin');
  const b = await body(c, ColorBodySchema);
  const db = c.env.DB;
  const id = c.req.param('id');
  const [hex, hex2] = [b.hex.toLowerCase(), b.hex2?.toLowerCase() ?? null];
  const [res] = await db.batch([
    // family left out keeps the stored one (a rename doesn't move a colour the head setter placed by hand)
    db
      .prepare('UPDATE setter_colors SET name = ?, hex = ?, hex2 = ?, grade_start = ?, grade_end = ?, sort = ?, family = coalesce(?, family) WHERE id = ? AND gym_id = ?')
      .bind(b.name, hex, hex2, b.gradeStart, b.gradeEnd, b.sort, b.family ?? null, id, gym.id),
    // The climber map shows the new colour on the climbs already up, as a save of each would (mirrorStatement).
    // Only at a gym run in VEKT: where Plastic still runs it, the map is Plastic's and the next read would put it back.
    db
      .prepare(
        `UPDATE climbs SET hold_color = ?1, hold_color2 = ?2 WHERE removed_at IS NULL AND set_id IN (SELECT id FROM sets WHERE ended_at IS NULL AND status != 'archived')
           AND id IN (SELECT sc.live_climb_id FROM setter_climbs sc
           JOIN setter_colors k ON k.id = sc.color_id AND k.gym_id = ?4 WHERE sc.color_id = ?3 AND sc.deleted_at IS NULL AND sc.stripped_at IS NULL)
           AND EXISTS (SELECT 1 FROM setter_gyms WHERE gym_id = ?4 AND run_by_vekt = 1)`,
      )
      .bind(hex, hex2 ?? hex, id, gym.id),
  ]);
  if (res!.meta.changes === 0) return fail(c, 404, 'color_not_found');
  return c.json(await listColors(db, gym.id));
});

/** A climb of a pending or current set that is neither stripped nor deleted: the ones that keep a colour in use. */
const IN_USE = `EXISTS (SELECT 1 FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id
  WHERE sc.color_id = setter_colors.id AND ss.status IN ('pending', 'current') AND sc.stripped_at IS NULL AND sc.deleted_at IS NULL)`;

// Retire a colour (Plastic's delete colour). One still on a climb of a pending or current set is refused with how many climbs have it.
colorRoutes.delete('/gyms/:slug/colors/:id', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id, 'admin');
  const db = c.env.DB;
  const id = c.req.param('id');
  const [retire] = await db.batch([
    // the guard is in the UPDATE, so a climb given this colour since a read can't be left holding a retired one
    db.prepare(`UPDATE setter_colors SET retired_at = ? WHERE id = ? AND gym_id = ? AND retired_at IS NULL AND NOT ${IN_USE}`).bind(Date.now(), id, gym.id),
    db.prepare('DELETE FROM setter_color_clashes WHERE gym_id = ? AND (color_a = ? OR color_b = ?) AND EXISTS (SELECT 1 FROM setter_colors WHERE id = ? AND retired_at IS NOT NULL)').bind(gym.id, id, id, id),
  ]);
  if (retire!.meta.changes === 0) {
    const live = await db.prepare('SELECT 1 AS x FROM setter_colors WHERE id = ? AND gym_id = ? AND retired_at IS NULL').bind(id, gym.id).first();
    if (!live) return fail(c, 404, 'color_not_found');
    const used = await db
      .prepare(
        `SELECT count(*) AS n FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id
         WHERE sc.color_id = ? AND ss.status IN ('pending', 'current') AND sc.stripped_at IS NULL AND sc.deleted_at IS NULL`,
      )
      .bind(id)
      .first<{ n: number }>();
    return c.json({ error: 'in_use', count: used?.n ?? 0 }, 409);
  }
  return c.json(await listColors(db, gym.id));
});

/** The gym's hard-to-tell-apart pairs, smaller colour id first. */
export async function listClashes(db: D1Database, gymId: string): Promise<[string, string][]> {
  const { results } = await db
    .prepare('SELECT color_a, color_b FROM setter_color_clashes WHERE gym_id = ? ORDER BY color_a, color_b')
    .bind(gymId)
    .all<{ color_a: string; color_b: string }>();
  return results.map((r) => [r.color_a, r.color_b]);
}

/** The pairs as the clashes routes answer them (the colours screen reads this shape); the day carries plain [a, b] pairs. */
async function clashRows(db: D1Database, gymId: string): Promise<Clash[]> {
  const { results } = await db
    .prepare('SELECT color_a, color_b, reason FROM setter_color_clashes WHERE gym_id = ? ORDER BY color_a, color_b')
    .bind(gymId)
    .all<{ color_a: string; color_b: string; reason: string }>();
  return results.map((r) => ({ a: r.color_a, b: r.color_b, reason: r.reason }));
}

colorRoutes.get('/gyms/:slug/clashes', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  return c.json(await clashRows(c.env.DB, gym.id));
});

/** Both ids must be different live colours of this gym; returns them in stored order. */
async function clashPair(c: Parameters<typeof body>[0], gymId: string): Promise<[string, string] | null> {
  const { a, b } = await body(c, ClashBodySchema);
  if (a === b) return null;
  const found = await c.env.DB
    .prepare('SELECT id FROM setter_colors WHERE gym_id = ? AND retired_at IS NULL AND id IN (?, ?)')
    .bind(gymId, a, b)
    .all<{ id: string }>();
  if (found.results.length !== 2) return null;
  return a < b ? [a, b] : [b, a];
}

colorRoutes.post('/gyms/:slug/clashes', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id, 'admin');
  const pair = await clashPair(c, gym.id);
  if (!pair) return fail(c, 400, 'color_not_found');
  await c.env.DB.prepare('INSERT OR IGNORE INTO setter_color_clashes (gym_id, color_a, color_b) VALUES (?, ?, ?)').bind(gym.id, ...pair).run();
  return c.json(await clashRows(c.env.DB, gym.id));
});

colorRoutes.delete('/gyms/:slug/clashes', async (c) => {
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id, 'admin');
  const pair = await clashPair(c, gym.id);
  if (!pair) return fail(c, 400, 'color_not_found');
  await c.env.DB.prepare('DELETE FROM setter_color_clashes WHERE gym_id = ? AND color_a = ? AND color_b = ?').bind(gym.id, ...pair).run();
  return c.json(await clashRows(c.env.DB, gym.id));
});
