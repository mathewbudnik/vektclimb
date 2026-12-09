// GET /api/setter/gyms/:slug/setters: the Setters page's read (Plastic's Setters). Every setter on the team, and anyone
// since removed who is still credited, with the climbs they are credited on counted per wall kind, grade and colour, with how many of them are gems.
// All time, with the Setters report's rule for which climbs count: sets that are up or past, nothing deleted; stripped
// climbs still count. Boulder and rope grades are different scales, so the wall's kind is part of every count.
import { Hono } from 'hono';
import type { SetterCardCell, SetterCards } from '@vekt/shared';
import type { Env } from '../index';
import { gymOf, requireStaff } from './access';
import { strings } from './reports';

export const setterCardRoutes = new Hono<{ Bindings: Env }>();

export async function setterCards(db: D1Database, gymId: string): Promise<SetterCards> {
  const [{ results: climbs }, { results: people }] = await Promise.all([
    db
      .prepare(
        `SELECT sc.color_id, sc.grade, sc.gem, sc.setter_ids_json, coalesce(sw.kind, w.kind) AS kind
         FROM setter_climbs sc JOIN setter_sets ss ON ss.id = sc.set_id
         JOIN walls w ON w.id = sc.wall_id LEFT JOIN setter_walls sw ON sw.wall_id = w.id
         WHERE ss.gym_id = ? AND ss.status IN ('current', 'past') AND ss.deleted_at IS NULL AND sc.deleted_at IS NULL`,
      )
      .bind(gymId)
      .all<{ color_id: string | null; grade: number | null; gem: number; setter_ids_json: string; kind: string | null }>(),
    db.prepare('SELECT id, name, removed_at FROM setter_staff WHERE gym_id = ?').bind(gymId).all<{ id: string; name: string; removed_at: number | null }>(),
  ]);

  const cells = new Map<string, Map<string, SetterCardCell>>();
  for (const r of climbs) {
    const kind = r.kind === 'rope' ? 'rope' : 'boulder';
    const key = `${kind}|${r.grade ?? ''}|${r.color_id ?? ''}`;
    for (const id of strings(r.setter_ids_json)) {
      let mine = cells.get(id);
      if (!mine) cells.set(id, (mine = new Map()));
      let cell = mine.get(key);
      if (!cell) mine.set(key, (cell = { kind, grade: r.grade, colorId: r.color_id, count: 0, gems: 0 }));
      cell.count += 1;
      if (r.gem) cell.gems += 1;
    }
  }

  const known = new Map(people.map((p) => [p.id, p]));
  const ids = new Set([...people.filter((p) => p.removed_at == null).map((p) => p.id), ...cells.keys()]);
  const setters = [...ids].map((id) => {
    const mine = [...(cells.get(id)?.values() ?? [])];
    const p = known.get(id);
    return { staffId: id, name: p?.name ?? 'Former setter', onTeam: p != null && p.removed_at == null, cells: mine, total: mine.reduce((n, c) => n + c.count, 0) };
  });
  setters.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name) || a.staffId.localeCompare(b.staffId));
  return { setters: setters.map(({ total: _total, ...s }) => s) };
}

setterCardRoutes.get('/gyms/:slug/setters', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  return c.json(await setterCards(c.env.DB, gym.id));
});
