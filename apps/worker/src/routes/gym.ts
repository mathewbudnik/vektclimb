// Public gym geometry and climbs (spec §4.4 MAP, §8.3). Read-only; no user data.
import { Hono } from 'hono';
import { buildIsoPrism, isoProject, snapToParts, type IsoWall, type Pt } from '@vekt/geometry';
import { GymSlugSchema, type GymClimb, type GymPayload, type GymState, type GymWall } from '@vekt/shared';
import type { Env } from '../index';
import { topCrews } from './crew';
import { validFloorLines, validParts, validZone } from '../db/snapshot';

/** Wall height in plan units; matches the height the iso pins were built at (seed). */
export const WALL_HEIGHT = 40;

type GymRow = { id: string; slug: string; name: string; config_json: string; floor_lines_json?: string | null };
type WallRow = {
  id: string;
  name: string;
  region_id: string | null;
  polyline_json: string;
  label_at_json: string | null;
  zone_json: string | null;
  parts_json: string | null;
  iso_geometry_json: string;
  set_id: string | null;
  status: 'fresh' | 'turf' | null;
  started_at: number | null;
  fresh_progress: number | null;
  fresh_target: number | null;
};
type ClimbRow = {
  id: string;
  wall_id: string;
  set_id: string;
  grade_label: string;
  grade_numeric: number | null;
  hold_color: string;
  hold_color2: string | null;
  spatial_index: number;
  is_feature: number;
  fa_name: string | null;
  pin_x: number;
  pin_y: number;
};

export const gymBySlug = (db: D1Database, slug: string) =>
  db.prepare('SELECT id, slug, name, config_json, floor_lines_json FROM gyms WHERE slug = ?').bind(slug).first<GymRow>();

// The wall's current set is its newest non-archived one; none means the wall is stripped.
const WALLS_SQL = `
  SELECT w.id, w.name, w.region_id, w.polyline_json, w.label_at_json, w.zone_json, w.parts_json, w.iso_geometry_json,
         s.id AS set_id, s.status, s.started_at, s.fresh_progress, s.fresh_target
  FROM walls w
  LEFT JOIN sets s ON s.id = (
    SELECT id FROM sets WHERE wall_id = w.id AND status != 'archived' ORDER BY started_at DESC, id DESC LIMIT 1)
  WHERE w.gym_id = ?
  ORDER BY w.display_order`;

const CLIMBS_SQL = `
  SELECT c.id, s.wall_id, c.set_id, c.grade_label, c.grade_numeric, c.hold_color, c.hold_color2,
         c.spatial_index, c.is_feature, c.fa_name, c.pin_x, c.pin_y
  FROM climbs c JOIN sets s ON s.id = c.set_id JOIN walls w ON w.id = s.wall_id
  WHERE w.gym_id = ? AND s.status != 'archived' AND c.removed_at IS NULL
  ORDER BY s.wall_id, c.spatial_index`;

/** The slice of the gym config the client uses. Anti-abuse thresholds stay server-side. */
function publicConfig(configJson: string): GymPayload['gym']['config'] {
  const cfg = JSON.parse(configJson) as { tierBands: GymPayload['gym']['config']['tierBands']; points: { atTier: number } };
  return { tierBands: cfg.tierBands, atTierPoints: cfg.points.atTier };
}

function parseZone(w: WallRow, slug: string): Pt[] | null {
  if (!w.zone_json) return null;
  try {
    return validZone(JSON.parse(w.zone_json));
  } catch {
    console.warn(`gym ${slug}: wall ${w.id} has unreadable zone_json, ignoring`);
    return null;
  }
}

function parseParts(w: WallRow, slug: string): GymWall['parts'] {
  if (!w.parts_json) return null;
  try {
    return validParts(JSON.parse(w.parts_json));
  } catch {
    console.warn(`gym ${slug}: wall ${w.id} has unreadable parts_json, ignoring`);
    return null;
  }
}

/**
 * The seed snaps pins to the wall's outer outline. A wall with parts (the Arch: two ribs between
 * end blocks) has climbs on each rib, so its pins go on the part nearest each climb's raw pin.
 * Pins stay encoded at half height, like every wall's; the map raises a rib's mark to its face.
 */
function pinsOnParts(iso: IsoWall, parts: NonNullable<GymWall['parts']>, climbs: ClimbRow[]): IsoWall {
  const pins = [...iso.pins];
  for (const c of climbs) {
    if (c.spatial_index < 0 || c.spatial_index >= pins.length) continue;
    const [x, y] = snapToParts([c.pin_x, c.pin_y], parts);
    const [sx, sy] = isoProject([x, y, WALL_HEIGHT / 2]);
    pins[c.spatial_index] = [Math.round(sx * 10) / 10 + 0, Math.round(sy * 10) / 10 + 0];
  }
  return { ...iso, pins };
}

function parseFloorLines(gym: GymRow): Pt[][] {
  if (!gym.floor_lines_json) return [];
  try {
    return validFloorLines(JSON.parse(gym.floor_lines_json)) ?? [];
  } catch {
    console.warn(`gym ${gym.slug}: unreadable floor_lines_json, ignoring`);
    return [];
  }
}

export async function loadGymPayload(db: D1Database, gym: GymRow): Promise<GymPayload> {
  const [wallRows, climbRows] = await Promise.all([
    db.prepare(WALLS_SQL).bind(gym.id).all<WallRow>(),
    db.prepare(CLIMBS_SQL).bind(gym.id).all<ClimbRow>(),
  ]);
  const walls: GymWall[] = [];
  for (const w of wallRows.results) {
    const polyline = JSON.parse(w.polyline_json) as Pt[];
    if (!Array.isArray(polyline) || polyline.length < 2) {
      // One bad outline must not take the whole map down.
      console.warn(`gym ${gym.slug}: skipping wall ${w.id}, polyline has ${polyline?.length ?? 0} points`);
      continue;
    }
    const parts = parseParts(w, gym.slug);
    const iso = JSON.parse(w.iso_geometry_json) as IsoWall;
    walls.push({
      id: w.id,
      name: w.name,
      regionId: w.region_id,
      polyline,
      labelAt: w.label_at_json ? (JSON.parse(w.label_at_json) as Pt) : null,
      zone: parseZone(w, gym.slug),
      parts,
      iso: parts ? pinsOnParts(iso, parts, climbRows.results.filter((c) => c.wall_id === w.id)) : iso,
      prism: buildIsoPrism(polyline, WALL_HEIGHT),
      setId: w.set_id,
      setStatus: w.status ?? 'stripped',
      setStartedAt: w.started_at,
      freshProgress: w.fresh_progress ?? 0,
      freshTarget: w.fresh_target,
    });
  }
  const kept = new Set(walls.map((w) => w.id));
  return {
    gym: { slug: gym.slug, name: gym.name, config: publicConfig(gym.config_json), floorLines: parseFloorLines(gym) },
    walls,
    climbs: climbRows.results
      .filter((c) => kept.has(c.wall_id))
      .map(
        (c): GymClimb => ({
          id: c.id,
          wallId: c.wall_id,
          setId: c.set_id,
          grade: c.grade_label,
          gradeNumeric: c.grade_numeric,
          holdColor: c.hold_color,
          holdColor2: c.hold_color2,
          spatialIndex: c.spatial_index,
          isFeature: c.is_feature === 1,
          faName: c.fa_name,
        }),
      ),
  };
}

export const gymRoutes = new Hono<{ Bindings: Env }>();

gymRoutes.get('/:slug', async (c) => {
  const slug = GymSlugSchema.safeParse(c.req.param('slug'));
  if (!slug.success) return c.json({ error: 'bad_slug' }, 400);
  const gym = await gymBySlug(c.env.DB, slug.data);
  if (!gym) return c.json({ error: 'gym_not_found' }, 404);
  c.header('Cache-Control', 'public, max-age=60');
  return c.json(await loadGymPayload(c.env.DB, gym));
});

const room = (env: Env, slug: string) => env.GYM_ROOM.get(env.GYM_ROOM.idFromName(slug));

gymRoutes.get('/:slug/state', async (c) => {
  const slug = GymSlugSchema.safeParse(c.req.param('slug'));
  if (!slug.success) return c.json({ error: 'bad_slug' }, 400);
  const gym = await gymBySlug(c.env.DB, slug.data);
  if (!gym) return c.json({ error: 'gym_not_found' }, 404);
  c.header('Cache-Control', 'no-store');
  const { layers, asOf, territory, sides, timeZone } = await room(c.env, gym.slug).getState(gym.slug);
  const state: GymState = { layers, asOf, territory, sides, timeZone };
  return c.json(state);
});

// Public: the top crews by layers held. Names and scores only, no member ids.
gymRoutes.get('/:slug/crews', async (c) => {
  const slug = GymSlugSchema.safeParse(c.req.param('slug'));
  if (!slug.success) return c.json({ error: 'bad_slug' }, 400);
  const gym = await gymBySlug(c.env.DB, slug.data);
  if (!gym) return c.json({ error: 'gym_not_found' }, 404);
  c.header('Cache-Control', 'public, max-age=15');
  return c.json(await topCrews(c.env, gym.id));
});

// Public live feed: a snapshot on connect, then diffs. The GymRoom holds the sockets (hibernation API).
gymRoutes.get('/:slug/live', async (c) => {
  if (c.req.header('Upgrade') !== 'websocket') return c.json({ error: 'expected_websocket' }, 426);
  const slug = GymSlugSchema.safeParse(c.req.param('slug'));
  if (!slug.success) return c.json({ error: 'bad_slug' }, 400);
  const gym = await gymBySlug(c.env.DB, slug.data);
  if (!gym) return c.json({ error: 'gym_not_found' }, 404);
  const req = new Request(c.req.raw);
  req.headers.set('x-gym-slug', gym.slug);
  return room(c.env, gym.slug).fetch(req);
});
