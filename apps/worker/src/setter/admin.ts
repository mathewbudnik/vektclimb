// Gym admin (setter round 3, track A): walls (rename, reorder, retire, restore, delete, create from a tapped line), the
// gym's settings, deleting a set, and roles. Admins only, except the wall-names read every staff member needs.
import { Hono } from 'hono';
import { DEFAULT_CONFIG } from '@vekt/engine';
import { buildIsoWall, regionsFromGeometry, type Pt } from '@vekt/geometry';
import {
  DELETE_WORD,
  DeleteSetSchema,
  GYM_FRAME,
  AdminGymSettingsSchema,
  NewWallSchema,
  PadsSchema,
  RetireSchema,
  RoleChangeSchema,
  WallLabelSchema,
  WallLineSchema,
  WallOrderSchema,
  carryPin,
  faceOf,
  midpoint,
  pieceName,
  type AdminWalls,
  type GymDrawing,
  type AdminGymSettings,
  type GymSlug,
  type WallLabels,
} from '@vekt/shared';
import { ownerEmails } from '../auth';
import type { Env } from '../index';
import { validFloorLines } from '../db/snapshot';
import { endSetAndBank } from '../sets/lifecycle';
import { body, fail, gymOf, requireStaff, type C, type GymRef } from './access';
import { DEFAULT_STRETCH } from './due';
import { dropOrphanedMedia } from './media';
import { requireVektRun } from './sets';
import { listStaff, staffName } from './staff';
import { wallOf } from './wall';

export const adminRoutes = new Hono<{ Bindings: Env }>();

/** The name the setter app shows for a wall: its label, else the climber name for its stored name. */
export const shownName = (slug: string, name: string, label: string | null): string => label ?? pieceName(slug as GymSlug, name);

// For the setter reads, over `walls w`: the name to send (the label, else the stored name, which callers still pass through
// pieceName as before; a label isn't a Plastic zone name, so pieceName leaves it alone), and "the wall isn't retired".
export const WALL_NAME_SQL = 'coalesce((SELECT sw_l.label FROM setter_walls sw_l WHERE sw_l.wall_id = w.id), w.name)';
export const NOT_RETIRED_SQL = 'NOT EXISTS (SELECT 1 FROM setter_walls sw_r WHERE sw_r.wall_id = w.id AND sw_r.retired_at IS NOT NULL)';

/** Each wall of a gym with its label and retirement, by wall id (walls with no setter_walls row are absent). */
export async function wallAdminFacts(db: D1Database, gymId: string): Promise<Map<string, { label: string | null; retiredAt: number | null }>> {
  const { results } = await db
    .prepare('SELECT sw.wall_id, sw.label, sw.retired_at FROM setter_walls sw JOIN walls w ON w.id = sw.wall_id WHERE w.gym_id = ?')
    .bind(gymId)
    .all<{ wall_id: string; label: string | null; retired_at: number | null }>();
  return new Map(results.map((r) => [r.wall_id, { label: r.label, retiredAt: r.retired_at }]));
}

/** An admin of the wall's gym; 404 for an unknown wall. */
async function adminOfWall(c: C, wallId: string) {
  const w = await wallOf(c.env.DB, wallId);
  if (!w) return fail(c, 404, 'wall_not_found');
  const me = await requireStaff(c, w.gym_id, 'admin');
  return { w, me };
}

async function adminOfGym(c: C): Promise<{ gym: GymRef; me: Awaited<ReturnType<typeof requireStaff>> }> {
  const gym = await gymOf(c, c.req.param('slug')!);
  return { gym, me: await requireStaff(c, gym.id, 'admin') };
}

const upsertWall = (db: D1Database, wallId: string, column: 'label' | 'retired_at', value: string | number | null) =>
  db
    .prepare(`INSERT INTO setter_walls (wall_id, ${column}) VALUES (?, ?) ON CONFLICT (wall_id) DO UPDATE SET ${column} = excluded.${column}`)
    .bind(wallId, value);

const LIVE_SET = "SELECT id FROM sets WHERE wall_id = ? AND status != 'archived' AND ended_at IS NULL";

/** Climbs up on a wall's live set now. */
async function climbsUp(db: D1Database, wallId: string): Promise<number> {
  const r = await db.prepare(`SELECT count(*) AS n FROM climbs WHERE set_id IN (${LIVE_SET}) AND removed_at IS NULL`).bind(wallId).first<{ n: number }>();
  return r?.n ?? 0;
}

/**
 * Take everything on a wall down: its live climbs leave the climber map (removed_at; no climbs row is ever deleted), the
 * setter climbs of its current set are marked stripped, the live set ends and is banked, and the current setter set becomes
 * past. Returns the setter set that was current, if any.
 */
async function takeWallDown(env: Env, wallId: string, at: number): Promise<string | null> {
  const db = env.DB;
  const current = await db.prepare("SELECT id FROM setter_sets WHERE wall_id = ? AND status = 'current'").bind(wallId).first<{ id: string }>();
  await db.batch([
    db
      .prepare('UPDATE setter_climbs SET stripped_at = ?, updated_at = ? WHERE set_id = ? AND stripped_at IS NULL AND deleted_at IS NULL')
      .bind(at, at, current?.id ?? ''),
    db.prepare(`UPDATE climbs SET removed_at = ? WHERE set_id IN (${LIVE_SET}) AND removed_at IS NULL`).bind(at, wallId),
  ]);
  if (await db.prepare(LIVE_SET).bind(wallId).first()) await endSetAndBank(env, wallId, at);
  await db.prepare("UPDATE setter_sets SET status = 'past', ended_at = ? WHERE wall_id = ? AND status = 'current'").bind(at, wallId).run();
  return current?.id ?? null;
}

// ---- wall names: every staff member ----

adminRoutes.get('/gyms/:slug/wall-labels', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const gym = await gymOf(c, c.req.param('slug'));
  await requireStaff(c, gym.id);
  const { results } = await c.env.DB
    .prepare('SELECT w.name, sw.label FROM walls w JOIN setter_walls sw ON sw.wall_id = w.id WHERE w.gym_id = ? AND sw.label IS NOT NULL')
    .bind(gym.id)
    .all<{ name: string; label: string }>();
  // Keyed by the stored name and by the climber name too, since screens pass either.
  const labels: WallLabels = {};
  for (const r of results) {
    labels[r.name] = r.label;
    labels[pieceName(gym.slug as GymSlug, r.name)] = r.label;
  }
  return c.json(labels);
});

// ---- walls ----

adminRoutes.get('/gyms/:slug/admin/walls', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const { gym } = await adminOfGym(c);
  const db = c.env.DB;
  const sg = await db.prepare('SELECT run_by_vekt FROM setter_gyms WHERE gym_id = ?').bind(gym.id).first<{ run_by_vekt: number }>();
  const { results } = await db
    .prepare(
      `SELECT w.id, w.name, w.display_order, w.source_id, sw.label, sw.retired_at, sw.rotation_weeks, sw.stretch_size,
         (EXISTS (SELECT 1 FROM sets WHERE wall_id = w.id) OR EXISTS (SELECT 1 FROM setter_sets WHERE wall_id = w.id)) AS ever,
         (SELECT count(*) FROM climbs c JOIN sets s ON s.id = c.set_id
            WHERE s.wall_id = w.id AND s.status != 'archived' AND s.ended_at IS NULL AND c.removed_at IS NULL) AS up,
         (SELECT max(started_at) FROM sets WHERE wall_id = w.id AND status != 'archived' AND ended_at IS NULL) AS set_date,
         EXISTS (SELECT 1 FROM setter_sets WHERE wall_id = w.id AND status = 'pending') AS pending
       FROM walls w LEFT JOIN setter_walls sw ON sw.wall_id = w.id WHERE w.gym_id = ? ORDER BY w.display_order, w.name`,
    )
    .bind(gym.id)
    .all<{ id: string; name: string; display_order: number; source_id: string | null; label: string | null; retired_at: number | null; rotation_weeks: number | null; stretch_size: number | null; ever: number; up: number; set_date: number | null; pending: number }>();
  const payload: AdminWalls = {
    runByVekt: sg?.run_by_vekt === 1,
    walls: results.map((w) => ({
      id: w.id,
      name: w.name,
      label: w.label,
      shown: shownName(gym.slug, w.name, w.label),
      order: w.display_order,
      retiredAt: w.retired_at,
      everSet: w.ever === 1,
      climbsUp: w.up,
      setDate: w.set_date,
      pending: w.pending === 1,
      madeHere: w.source_id == null,
      editable: w.source_id == null,
      rotationWeeks: w.rotation_weeks,
      stretchSize: w.stretch_size ?? DEFAULT_STRETCH,
    })),
  };
  return c.json(payload);
});

adminRoutes.get('/gyms/:slug/admin/drawing', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const { gym } = await adminOfGym(c);
  const db = c.env.DB;
  const g = await db.prepare('SELECT pads_json, floor_lines_json FROM gyms WHERE id = ?').bind(gym.id).first<{ pads_json: string | null; floor_lines_json: string | null }>();
  const facts = await wallAdminFacts(db, gym.id);
  const { results } = await db.prepare('SELECT id, name, polyline_json FROM walls WHERE gym_id = ? ORDER BY display_order').bind(gym.id).all<{ id: string; name: string; polyline_json: string }>();
  const parse = (s: string | null): unknown => {
    try {
      return s ? JSON.parse(s) : null;
    } catch {
      return null;
    }
  };
  const pads = PadsSchema.safeParse(parse(g?.pads_json ?? null));
  const payload: GymDrawing = {
    frame: GYM_FRAME,
    walls: results.map((w) => ({
      id: w.id,
      shown: shownName(gym.slug, w.name, facts.get(w.id)?.label ?? null),
      polyline: (parse(w.polyline_json) as Pt[] | null) ?? [],
      retired: facts.get(w.id)?.retiredAt != null,
    })),
    pads: pads.success ? Object.values(pads.data).map((p) => p.outline as Pt[]) : [],
    floorLines: validFloorLines(parse(g?.floor_lines_json ?? null)) ?? [],
  };
  return c.json(payload);
});

adminRoutes.put('/walls/:id/label', async (c) => {
  const { w } = await adminOfWall(c, c.req.param('id'));
  const { label } = await body(c, WallLabelSchema);
  // A label that only repeats the usual name is no label.
  const keep = label && label !== pieceName(w.slug as GymSlug, w.name) ? label : null;
  // A Plastic zone name ("Zone 16") would show as that zone's piece name everywhere, so it can't be a label.
  if (keep && pieceName(w.slug as GymSlug, keep) !== keep) return fail(c, 409, 'zone_name');
  await upsertWall(c.env.DB, w.id, 'label', keep).run();
  return c.json({ ok: true, label: keep });
});

adminRoutes.put('/gyms/:slug/admin/walls/order', async (c) => {
  const { gym } = await adminOfGym(c);
  const { ids } = await body(c, WallOrderSchema);
  const db = c.env.DB;
  const { results } = await db.prepare('SELECT id FROM walls WHERE gym_id = ?').bind(gym.id).all<{ id: string }>();
  const mine = new Set(results.map((r) => r.id));
  // The new order names every wall of this gym once, and nothing else.
  if (new Set(ids).size !== ids.length || ids.length !== mine.size || ids.some((id) => !mine.has(id))) return fail(c, 400, 'invalid');
  await db.batch(ids.map((id, i) => db.prepare('UPDATE walls SET display_order = ? WHERE id = ? AND gym_id = ?').bind(i, id, gym.id)));
  return c.json({ ok: true });
});

adminRoutes.post('/walls/:id/retire', async (c) => {
  const { w } = await adminOfWall(c, c.req.param('id'));
  await requireVektRun(c, w.gym_id);
  const { climbs } = await body(c, RetireSchema);
  const db = c.env.DB;
  const facts = (await wallAdminFacts(db, w.gym_id)).get(w.id);
  if (facts?.retiredAt != null) return fail(c, 409, 'retired');
  // A plan on the wall may hold people's slots: it is deleted on its own first.
  if (await db.prepare("SELECT 1 AS x FROM setter_sets WHERE wall_id = ? AND status = 'pending'").bind(w.id).first()) return fail(c, 409, 'pending_exists');
  const up = await climbsUp(db, w.id);
  if (up !== climbs) return c.json({ error: 'count_changed', count: up }, 409);
  const at = Date.now();
  await takeWallDown(c.env, w.id, at);
  await upsertWall(db, w.id, 'retired_at', at).run();
  return c.json({ ok: true, stripped: up });
});

adminRoutes.post('/walls/:id/restore', async (c) => {
  const { w } = await adminOfWall(c, c.req.param('id'));
  await c.env.DB.prepare('UPDATE setter_walls SET retired_at = NULL WHERE wall_id = ?').bind(w.id).run();
  return c.json({ ok: true });
});

adminRoutes.delete('/walls/:id', async (c) => {
  const { w } = await adminOfWall(c, c.req.param('id'));
  await requireVektRun(c, w.gym_id);
  const db = c.env.DB;
  const never = 'NOT EXISTS (SELECT 1 FROM sets WHERE wall_id = ?) AND NOT EXISTS (SELECT 1 FROM setter_sets WHERE wall_id = ?)';
  if (!(await db.prepare(`SELECT 1 AS x WHERE ${never}`).bind(w.id, w.id).first())) return fail(c, 409, 'has_sets');
  const region = await db
    .prepare('SELECT r.id, r.wall_ids_json FROM regions r JOIN walls w ON w.region_id = r.id WHERE w.id = ?')
    .bind(w.id)
    .first<{ id: string; wall_ids_json: string }>();
  const rest = region ? (JSON.parse(region.wall_ids_json) as string[]).filter((id) => id !== w.id) : [];
  // Every statement re-checks "no sets ever", so a set made since the read keeps the wall.
  const statements = [
    db.prepare(`UPDATE setter_tasks SET wall_id = NULL WHERE wall_id = ? AND ${never}`).bind(w.id, w.id, w.id),
    db.prepare(`DELETE FROM setter_walls WHERE wall_id = ? AND ${never}`).bind(w.id, w.id, w.id),
    db.prepare(`DELETE FROM walls WHERE id = ? AND ${never}`).bind(w.id, w.id, w.id),
  ];
  if (region) {
    statements.push(
      rest.length
        ? db.prepare('UPDATE regions SET wall_ids_json = ? WHERE id = ? AND NOT EXISTS (SELECT 1 FROM walls WHERE id = ?)').bind(JSON.stringify(rest), region.id, w.id)
        : db.prepare('DELETE FROM regions WHERE id = ? AND NOT EXISTS (SELECT 1 FROM walls WHERE region_id = ?)').bind(region.id, region.id),
    );
  }
  let gone = 0;
  try {
    gone = (await db.batch(statements))[2]!.meta.changes;
  } catch (e) {
    // Something else of the game's points at the wall (a foreign key): it stays.
    if (e instanceof Error && /FOREIGN KEY/i.test(`${e.message} ${(e.cause as Error | undefined)?.message ?? ''}`)) return fail(c, 409, 'in_use');
    throw e;
  }
  if (gone === 0) return fail(c, 409, 'has_sets');
  return c.json({ ok: true });
});

const THICK = 6; // plan units between a new wall's face and its back
const round1 = (n: number) => Math.round(n * 10) / 10;

/** A tapped line, cleaned: points inside the frame, no repeats. Null when it is too short to be a wall. */
export function cleanLine(line: Pt[]): Pt[] | null {
  const [fw, fh] = GYM_FRAME;
  const pts: Pt[] = [];
  for (const [x, y] of line) {
    const p: Pt = [round1(Math.min(fw, Math.max(0, x))), round1(Math.min(fh, Math.max(0, y)))];
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= 1) pts.push(p);
  }
  const length = pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i]![0], p[1] - pts[i]![1]), 0);
  return pts.length >= 2 && length >= 10 ? pts : null;
}

/**
 * The outline a wall's line becomes, the shape the snapshots store: out along the face, back along a copy of it THICK units
 * to its left, closed on the first point (so `spread` uses only the face for climbs).
 */
export function outlineOf(face: Pt[]): Pt[] {
  const seg = face.slice(1).map((p, i) => {
    const [a, b] = [face[i]!, p];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / len, (b[0] - a[0]) / len] as Pt; // left normal
  });
  const back = face.map((p, i) => {
    const n0 = seg[Math.max(0, i - 1)]!;
    const n1 = seg[Math.min(seg.length - 1, i)]!;
    const n: Pt = [n0[0] + n1[0], n0[1] + n1[1]];
    const len = Math.hypot(n[0], n[1]) || 1;
    return [round1(p[0] + (n[0] / len) * THICK), round1(p[1] + (n[1] / len) * THICK)] as Pt;
  });
  return [...face, ...back.reverse(), face[0]!];
}

export { midpoint };

/** Everything a wall's line becomes in the database: its stored outline, its 3D geometry and where its label sits. */
export function wallGeometry(face: Pt[]) {
  const outline = outlineOf(face);
  const iso = buildIsoWall(outline, [], { height: 40 }); // as the seed builds it (db/snapshot.ts)
  return { outline, iso, labelAt: midpoint(face) };
}

adminRoutes.post('/gyms/:slug/admin/walls', async (c) => {
  const { gym } = await adminOfGym(c);
  await requireVektRun(c, gym.id);
  const b = await body(c, NewWallSchema);
  const face = cleanLine(b.line as Pt[]);
  if (!face) return fail(c, 400, 'line_too_short');
  const db = c.env.DB;
  const { results: walls } = await db
    .prepare('SELECT w.id, w.name, w.polyline_json, w.region_id, sw.label FROM walls w LEFT JOIN setter_walls sw ON sw.wall_id = w.id WHERE w.gym_id = ?')
    .bind(gym.id)
    .all<{ id: string; name: string; polyline_json: string; region_id: string | null; label: string | null }>();
  const taken = (n: string) => n.trim().toLowerCase() === b.name.toLowerCase();
  if (walls.some((w) => taken(w.name) || taken(shownName(gym.slug, w.name, w.label)))) return fail(c, 409, 'name_taken');

  const id = `${gym.slug}-wv${crypto.randomUUID().slice(0, 8)}`;
  const { outline, iso, labelAt } = wallGeometry(face);
  const order = await db.prepare('SELECT coalesce(max(display_order), -1) + 1 AS n FROM walls WHERE gym_id = ?').bind(gym.id).first<{ n: number }>();
  // Its region: that of a wall it touches (the seed's own grouping rule), else a region of its own.
  const cfg = await db.prepare('SELECT config_json FROM gyms WHERE id = ?').bind(gym.id).first<{ config_json: string }>();
  let threshold = DEFAULT_CONFIG.regionThresholdPx;
  try {
    threshold = (JSON.parse(cfg?.config_json ?? '{}') as { regionThresholdPx?: number }).regionThresholdPx ?? threshold;
  } catch {
    // the default stands
  }
  const others = walls.map((w) => ({ id: w.id, polyline: (JSON.parse(w.polyline_json) as Pt[]).filter(Boolean) })).filter((w) => w.polyline.length > 0);
  const group = regionsFromGeometry([...others, { id, polyline: outline }], threshold).find((g) => g.includes(id)) ?? [id];
  const joined = walls.find((w) => group.includes(w.id) && w.region_id)?.region_id ?? null;
  const regionId = joined ?? `${gym.slug}-rv${id.slice(-8)}`;
  const region = joined ? await db.prepare('SELECT wall_ids_json FROM regions WHERE id = ?').bind(joined).first<{ wall_ids_json: string }>() : null;

  await db.batch([
    joined
      ? db.prepare('UPDATE regions SET wall_ids_json = ? WHERE id = ?').bind(JSON.stringify([...(JSON.parse(region?.wall_ids_json ?? '[]') as string[]), id]), joined)
      : db.prepare('INSERT INTO regions (id, gym_id, name, wall_ids_json, override) VALUES (?, ?, ?, ?, 0)').bind(regionId, gym.id, b.name, JSON.stringify([id])),
    db
      .prepare(
        `INSERT INTO walls (id, gym_id, source_id, name, kind, polyline_json, label_at_json, zone_json, parts_json, iso_geometry_json, region_id, display_order)
         VALUES (?, ?, NULL, ?, 'boulder', ?, ?, NULL, NULL, ?, ?, ?)`,
      )
      .bind(id, gym.id, b.name, JSON.stringify(outline), JSON.stringify(labelAt), JSON.stringify(iso), regionId, order?.n ?? 0),
  ]);
  return c.json({ id });
});

/** Move, turn or redraw the line of a wall added in VEKT. Its placed climbs keep their share along it and their distance off it. */
adminRoutes.put('/walls/:id/line', async (c) => {
  const { w } = await adminOfWall(c, c.req.param('id'));
  await requireVektRun(c, w.gym_id);
  const b = await body(c, WallLineSchema);
  const db = c.env.DB;
  const made = await db.prepare('SELECT source_id FROM walls WHERE id = ?').bind(w.id).first<{ source_id: string | null }>();
  // A seeded wall's shape is the owner's gym map (its parts and zones), not something the setter app edits.
  if (made?.source_id != null) return fail(c, 409, 'seeded_wall');
  const face = cleanLine(b.line as Pt[]);
  if (!face) return fail(c, 400, 'line_too_short');
  const was = faceOf(JSON.parse(w.polyline_json) as Pt[]);
  const { outline, iso, labelAt } = wallGeometry(face);
  const { results: pins } = await db
    .prepare(
      `SELECT c.id, c.pin_x, c.pin_y, c.live_climb_id, c.version FROM setter_climbs c JOIN setter_sets s ON s.id = c.set_id
       WHERE s.wall_id = ? AND c.deleted_at IS NULL AND c.pin_x IS NOT NULL AND c.pin_y IS NOT NULL`,
    )
    .bind(w.id)
    .all<{ id: string; pin_x: number; pin_y: number; live_climb_id: string | null; version: number }>();
  const at = Date.now();
  // Known limit: a planned set's spots may no longer match its stretch spots (isSectionSpot) after a carry.
  const moves = pins.flatMap((p) => {
    const [x, y] = carryPin(was, face, [p.pin_x, p.pin_y]);
    return [
      // Guarded on the pin read above, so a climb moved since then keeps the spot it was just given.
      db
        .prepare('UPDATE setter_climbs SET pin_x = ?, pin_y = ?, version = version + 1, updated_at = max(updated_at + 1, ?) WHERE id = ? AND version = ? AND pin_x IS ? AND pin_y IS ?')
        .bind(x, y, at, p.id, p.version, p.pin_x, p.pin_y),
      // The map's dot moves only if the setter climb's save above landed (its next version, the new spot), and only a climb of this wall.
      ...(p.live_climb_id
        ? [
            db
              .prepare(
                `UPDATE climbs SET pin_x = ?, pin_y = ? WHERE id = ? AND set_id IN (SELECT id FROM sets WHERE wall_id = ?)
                 AND EXISTS (SELECT 1 FROM setter_climbs WHERE id = ? AND version = ? AND pin_x = ? AND pin_y = ?)`,
              )
              .bind(x, y, p.live_climb_id, w.id, p.id, p.version + 1, x, y),
          ]
        : []),
    ];
  });
  const done = await db.batch([
    db.prepare('UPDATE walls SET polyline_json = ?, iso_geometry_json = ?, label_at_json = ? WHERE id = ? AND source_id IS NULL').bind(JSON.stringify(outline), JSON.stringify(iso), JSON.stringify(labelAt), w.id),
    ...moves,
  ]);
  if (done[0]!.meta.changes === 0) return fail(c, 404, 'not_found');
  return c.json({ ok: true, moved: pins.length });
});

// ---- gym settings ----

async function readSettings(db: D1Database, gymId: string, owner: boolean): Promise<AdminGymSettings> {
  const r = await db
    .prepare('SELECT g.name, g.timezone, sg.address, sg.stale_weeks FROM gyms g LEFT JOIN setter_gyms sg ON sg.gym_id = g.id WHERE g.id = ?')
    .bind(gymId)
    .first<{ name: string; timezone: string; address: string | null; stale_weeks: number | null }>();
  return { name: r!.name, timezone: r!.timezone, address: r!.address, staleWeeks: r!.stale_weeks ?? 8, owner };
}

adminRoutes.get('/gyms/:slug/admin/settings', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const { gym, me } = await adminOfGym(c);
  return c.json(await readSettings(c.env.DB, gym.id, ownerEmails(c.env).has(me.email)));
});

adminRoutes.put('/gyms/:slug/admin/settings', async (c) => {
  const { gym, me } = await adminOfGym(c);
  const s = await body(c, AdminGymSettingsSchema);
  const db = c.env.DB;
  const owner = ownerEmails(c.env).has(me.email);
  // The name and the time zone (which moves every climber's day and week) are the owner's; address and rotation a head setter's.
  const now = await readSettings(db, gym.id, owner);
  if (!owner && (s.name !== now.name || s.timezone !== now.timezone)) return fail(c, 403, 'owner_only');
  await db.batch([
    db.prepare('UPDATE gyms SET name = ?, timezone = ? WHERE id = ?').bind(s.name, s.timezone, gym.id),
    db
      .prepare(
        `INSERT INTO setter_gyms (gym_id, address, stale_weeks) VALUES (?, ?, ?)
         ON CONFLICT (gym_id) DO UPDATE SET address = excluded.address, stale_weeks = excluded.stale_weeks`,
      )
      .bind(gym.id, s.address || null, s.staleWeeks),
  ]);
  return c.json(await readSettings(db, gym.id, owner));
});

// ---- deleting a set ----

adminRoutes.post('/sets/:id/delete', async (c) => {
  const db = c.env.DB;
  const set = await db
    .prepare('SELECT id, gym_id, wall_id, status FROM setter_sets WHERE id = ? AND deleted_at IS NULL')
    .bind(c.req.param('id'))
    .first<{ id: string; gym_id: string; wall_id: string; status: 'pending' | 'current' | 'past' }>();
  if (!set) return fail(c, 404, 'set_not_found');
  await requireStaff(c, set.gym_id, 'admin');
  await requireVektRun(c, set.gym_id);
  const { confirm } = await body(c, DeleteSetSchema);
  if (confirm.trim().toLowerCase() !== DELETE_WORD) return fail(c, 400, 'confirm');
  const at = Date.now();

  if (set.status === 'pending') {
    // As dropping the wall from the plan does (day.ts): refused while anyone holds a slot, and each statement re-checks.
    const { results: held } = await db
      .prepare('SELECT DISTINCT claimed_by FROM setter_climbs WHERE set_id = ? AND claimed_by IS NOT NULL AND deleted_at IS NULL AND stripped_at IS NULL')
      .bind(set.id)
      .all<{ claimed_by: string }>();
    if (held.length) return c.json({ error: 'slot_taken', holders: await Promise.all(held.map((h) => staffName(db, h.claimed_by))) }, 409);
    const noClaims = 'NOT EXISTS (SELECT 1 FROM setter_climbs WHERE set_id = ? AND claimed_by IS NOT NULL AND deleted_at IS NULL AND stripped_at IS NULL)';
    const stillPending = "EXISTS (SELECT 1 FROM setter_sets WHERE id = ? AND status = 'pending')";
    const res = await db.batch([
      db.prepare(`DELETE FROM setter_stretches WHERE set_id = ? AND ${noClaims} AND ${stillPending}`).bind(set.id, set.id, set.id),
      db.prepare(`DELETE FROM setter_climbs WHERE set_id = ? AND ${noClaims} AND ${stillPending}`).bind(set.id, set.id, set.id),
      db.prepare("DELETE FROM setter_sets WHERE id = ? AND status = 'pending' AND NOT EXISTS (SELECT 1 FROM setter_climbs WHERE set_id = ?)").bind(set.id, set.id),
    ]);
    if (res[2]!.meta.changes === 0) return fail(c, 409, 'changed'); // taken or published since the read
    await dropOrphanedMedia(c.env, set.gym_id, at);
    return c.json({ ok: true });
  }

  if (set.status === 'current') await takeWallDown(c.env, set.wall_id, at);
  await db.prepare('UPDATE setter_sets SET deleted_at = ? WHERE id = ?').bind(at, set.id).run();
  return c.json({ ok: true });
});

// ---- roles ----

adminRoutes.put('/gyms/:slug/staff/:id/role', async (c) => {
  const { gym } = await adminOfGym(c);
  const { role } = await body(c, RoleChangeSchema);
  const id = c.req.param('id');
  const db = c.env.DB;
  // The last admin stays one: the check is in the UPDATE, so two admins demoting each other at once can't both go through.
  const res = await db
    .prepare(
      `UPDATE setter_staff SET role = ? WHERE id = ? AND gym_id = ? AND removed_at IS NULL
         AND (? = 'admin' OR EXISTS (SELECT 1 FROM setter_staff WHERE gym_id = ? AND role = 'admin' AND removed_at IS NULL AND id != ?))`,
    )
    .bind(role, id, gym.id, role, gym.id, id)
    .run();
  if (res.meta.changes === 0) {
    const exists = await db.prepare('SELECT 1 AS x FROM setter_staff WHERE id = ? AND gym_id = ? AND removed_at IS NULL').bind(id, gym.id).first();
    return fail(c, exists ? 409 : 404, exists ? 'last_admin' : 'staff_not_found');
  }
  return c.json(await listStaff(db, gym.id));
});
