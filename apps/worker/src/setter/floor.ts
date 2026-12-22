// The setter app's gym map: every wall's drawing, its current set's date, and that set's climbs (spot, plus what the map filter reads), in one read.
import { Hono } from 'hono';
import { PadsSchema, type SetterFloor } from '@vekt/shared';
import type { Env } from '../index';
import { tagList, validFloorLines, validParts } from '../db/snapshot';
import { gymOf, requireStaff } from './access';
import { NOT_RETIRED_SQL, WALL_NAME_SQL } from './admin';
import { stampOf } from './targets';
import { labelPoint } from './wall';

export const floorRoutes = new Hono<{ Bindings: Env }>();

type Pt = [number, number];
const parse = (s: string | null): unknown => {
  try {
    return s ? JSON.parse(s) : null;
  } catch {
    return null;
  }
};

floorRoutes.get('/gyms/:slug/floor', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  const db = c.env.DB;
  const g = await db.prepare('SELECT pads_json, floor_lines_json FROM gyms WHERE id = ?').bind(gym.id).first<{ pads_json: string | null; floor_lines_json: string | null }>();
  const { results: walls } = await db
    .prepare(
      `SELECT w.id, ${WALL_NAME_SQL} AS name, w.polyline_json, w.zone_json, w.label_at_json, w.parts_json,
              (SELECT id FROM setter_sets s WHERE s.wall_id = w.id AND s.status = 'current' AND s.deleted_at IS NULL ORDER BY s.set_date DESC LIMIT 1) AS set_id,
              (SELECT set_date FROM setter_sets s WHERE s.wall_id = w.id AND s.status = 'current' AND s.deleted_at IS NULL ORDER BY s.set_date DESC LIMIT 1) AS set_date,
              EXISTS (SELECT 1 FROM setter_sets p WHERE p.wall_id = w.id AND p.status = 'pending' AND p.deleted_at IS NULL) AS pending
       FROM walls w WHERE w.gym_id = ? AND ${NOT_RETIRED_SQL} ORDER BY w.display_order`,
    )
    .bind(gym.id)
    .all<{ id: string; name: string; polyline_json: string; zone_json: string | null; label_at_json: string | null; parts_json: string | null; set_id: string | null; set_date: number | null; pending: number }>();
  const setIds = walls.map((w) => w.set_id).filter((id): id is string => id != null);
  const climbs = setIds.length
    ? (
        await db
          .prepare(
            `SELECT id, live_climb_id, set_id, color_id, grade, pin_x, pin_y, date_set, setter_ids_json, tags_json, gem, benchmark FROM setter_climbs
             WHERE deleted_at IS NULL AND stripped_at IS NULL AND set_id IN (${setIds.map(() => '?').join(',')})`,
          )
          .bind(...setIds)
          .all<{
            id: string; live_climb_id: string | null; set_id: string; color_id: string | null; grade: number | null; pin_x: number | null; pin_y: number | null;
            date_set: number | null; setter_ids_json: string; tags_json: string; gem: number; benchmark: number;
          }>()
      ).results
    : [];
  const bySet = new Map<string, typeof climbs>();
  for (const r of climbs) bySet.set(r.set_id, [...(bySet.get(r.set_id) ?? []), r]);
  const pads = PadsSchema.safeParse(parse(g?.pads_json ?? null));
  const partsOf = (s: string | null) => {
    try {
      return s ? validParts(JSON.parse(s)) : null;
    } catch {
      return null;
    }
  };
  const payload: SetterFloor = {
    floorLines: validFloorLines(parse(g?.floor_lines_json ?? null)) ?? [],
    pads: pads.success ? Object.values(pads.data).map((p) => p.outline as Pt[]) : [],
    walls: walls.map((w) => ({
      id: w.id,
      name: w.name,
      polyline: (parse(w.polyline_json) as Pt[] | null) ?? [],
      zone: (parse(w.zone_json) as Pt[] | null) ?? null,
      labelAt: labelPoint(w),
      parts: partsOf(w.parts_json),
      setDate: w.set_date,
      pending: w.pending === 1,
      climbs: (w.set_id ? (bySet.get(w.set_id) ?? []) : []).map((r) => ({
        id: r.id,
        live: r.live_climb_id,
        colorId: r.color_id,
        grade: r.grade,
        pin: r.pin_x != null && r.pin_y != null ? ([r.pin_x, r.pin_y] as Pt) : null,
        dateSet: r.date_set,
        setterIds: JSON.parse(r.setter_ids_json) as string[],
        tags: tagList(JSON.parse(r.tags_json)),
        gem: r.gem === 1,
        benchmark: r.benchmark === 1,
      })),
    })),
  };
  // The drawing rarely changes and the map re-reads every 30 seconds: the same answer again is a 204.
  const rev = stampOf(payload);
  if (c.req.query('rev') === rev) return c.body(null, 204);
  return c.json({ ...payload, rev });
});
