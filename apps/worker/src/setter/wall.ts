// The wall screen: its drawing (line, zone, nearby pads), its current and pending sets, and its past sets.
import { Hono } from 'hono';
import { PadsSchema, type SetterWall } from '@vekt/shared';
import type { Env } from '../index';
import { validParts } from '../db/snapshot';
import { fail, requireStaff } from './access';
import { localDay } from './assignment';
import { ageOf, gymStaleWeeks, wallSettings } from './due';
import { loadSet, SET_COLS, type SetRow } from './dto';
import { gymRopeTurnover, rotationOf, wallRope } from './ropes';
import { stampOf } from './targets';

export const wallRoutes = new Hono<{ Bindings: Env }>();

type Pt = [number, number];
type WallRow = { id: string; gym_id: string; name: string; slug: string; timezone: string; polyline_json: string; zone_json: string | null; label_at_json: string | null; parts_json: string | null; pads_json: string | null };

const NEAR = 60;
const box = (pts: Pt[]) => {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
};
const near = (a: ReturnType<typeof box>, b: ReturnType<typeof box>) =>
  a.x0 - NEAR <= b.x1 && b.x0 <= a.x1 + NEAR && a.y0 - NEAR <= b.y1 && b.y0 <= a.y1 + NEAR;

export async function wallOf(db: D1Database, wallId: string): Promise<WallRow | null> {
  return db
    .prepare(
      `SELECT w.id, w.gym_id, w.name, g.slug, g.timezone, w.polyline_json, w.zone_json, w.label_at_json, w.parts_json, g.pads_json
       FROM walls w JOIN gyms g ON g.id = w.gym_id WHERE w.id = ?`,
    )
    .bind(wallId)
    .first<WallRow>();
}

export const labelPoint = (w: Pick<WallRow, 'label_at_json' | 'polyline_json'>): Pt => {
  if (w.label_at_json) return JSON.parse(w.label_at_json) as Pt;
  const line = JSON.parse(w.polyline_json) as Pt[];
  return line[Math.floor(line.length / 2)] ?? [0, 0];
};

wallRoutes.get('/walls/:id', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const db = c.env.DB;
  const w = await wallOf(db, c.req.param('id'));
  if (!w) return fail(c, 404, 'wall_not_found');
  await requireStaff(c, w.gym_id);

  const polyline = JSON.parse(w.polyline_json) as Pt[];
  const zone = w.zone_json ? (JSON.parse(w.zone_json) as Pt[]) : null;
  const wallBox = box([...polyline, ...(zone ?? [])].length ? [...polyline, ...(zone ?? [])] : [[0, 0]]);
  let pads: Pt[][] = [];
  if (w.pads_json) {
    const parsed = PadsSchema.safeParse(JSON.parse(w.pads_json));
    if (parsed.success) pads = Object.values(parsed.data).map((p) => p.outline as Pt[]).filter((o) => near(box(o), wallBox));
  }

  const { results: sets } = await db
    .prepare(`SELECT ${SET_COLS} FROM setter_sets WHERE wall_id = ? AND deleted_at IS NULL ORDER BY set_date DESC, created_at DESC`)
    .bind(w.id)
    .all<SetRow>();
  const viewing = c.req.query('set');
  // `?set=` picks a past set to look at; any other id (the pending set, say) still sends the set that's up now.
  const shown = (viewing && sets.find((s) => s.id === viewing && s.status === 'past')) || sets.find((s) => s.status === 'current');
  const pending = sets.find((s) => s.status === 'pending');

  // rev: the climbs of the sets the screen shows (count, sum of versions, newest write; every write bumps one), and a stamp of
  // those sets' own facts (which, status, name, notes, date), so an edit to the set or a publish changes it too.
  const watched = [shown, pending, sets.find((s) => s.status === 'current')].filter((s, i, all): s is SetRow => s != null && all.indexOf(s) === i);
  const agg = watched.length
    ? await db
        .prepare(
          `SELECT count(*) AS n, coalesce(sum(version), 0) AS v, coalesce(max(updated_at), 0) AS u FROM setter_climbs
           WHERE deleted_at IS NULL AND set_id IN (${watched.map(() => '?').join(',')})`,
        )
        .bind(...watched.map((s) => s.id))
        .first<{ n: number; v: number; u: number }>()
    : null;
  const past = sets.filter((s) => s.status === 'past').map((s) => [s.id, s.name]); // renaming a past set refreshes the screen too
  // Age and rotation change with the calendar and the wall's settings, not a climb write, so they are in the rev too.
  const up = sets.find((s) => s.status === 'current');
  const ageDays = ageOf(up?.set_date ?? null, w.timezone, localDay(Date.now(), w.timezone));
  const { rotationWeeks, limitWeeks } = rotationOf((await wallSettings(db, w.id)).rotationWeeks, (await wallRope(db, w.id))?.kind, await gymStaleWeeks(db, w.gym_id), await gymRopeTurnover(db, w.gym_id));
  const rev = [agg?.n ?? 0, agg?.v ?? 0, agg?.u ?? 0, stampOf([watched.map((s) => [s.id, s.status, s.name, s.notes, s.set_date, s.live_set_id]), past, [ageDays, rotationWeeks, limitWeeks ?? null]])].join('-');
  if (c.req.query('rev') === rev) return c.body(null, 204);

  // The wall's 3D pieces (the Arch's blocks and ribs), as the climber map draws them; most walls have none.
  let parts: SetterWall['parts'] = null;
  try {
    parts = w.parts_json ? validParts(JSON.parse(w.parts_json)) : null;
  } catch {
    parts = null;
  }

  const label = await db.prepare('SELECT label FROM setter_walls WHERE wall_id = ?').bind(w.id).first<{ label: string | null }>(); // track A's rename
  const payload: SetterWall = {
    id: w.id,
    name: label?.label ?? w.name,
    gymSlug: w.slug,
    polyline,
    zone,
    labelAt: labelPoint(w),
    pads,
    parts,
    current: shown ? await loadSet(db, shown) : null,
    pending: pending ? await loadSet(db, pending) : null,
    past: sets.filter((s) => s.status === 'past').map((s) => ({ id: s.id, name: s.name, setDate: s.set_date })),
    ageDays,
    rotationWeeks,
    ...(limitWeeks === undefined ? {} : { limitWeeks }),
    rev,
  };
  return c.json(payload);
});
