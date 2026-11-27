// Pure mapping from Plastic's raw responses to a VEKT Snapshot. No I/O (the CLI is tools/plastic-snapshot.ts).
import { gymInfo, type GymSlug } from '@vekt/shared';
import type { Snapshot } from '../db/snapshot';
import { parsePoints, placeOnLayer, type Placement, type Pt } from './place';

const BOULDERING = '1';
const HOUSE_COLOR = '#888888';

export type PlasticWall = {
  id: string;
  name: string;
  climb_type_id: string;
  wall_set_id: string;
  current_set_date: string | null;
  wall_map: { canvas_points: string | null } | null;
};

export type PlasticClimb = {
  id: string;
  grade_id: string | null;
  circuit_id: string | null;
  location: string | number[] | { x: number; y: number } | null;
  date_set: string | null;
  tag_ids: (string | number)[] | null;
  wall_id: string;
  stripped: boolean | null;
};

export type PlasticGymData = {
  gymMap: { layers: { walls: ({ wall_id: string } & Record<keyof Placement, number | string>)[] }[] };
  wallsForGym: PlasticWall[];
  /** Keyed by wall_set_id. */
  wallsets: Record<string, { climbs: PlasticClimb[] }>;
  circuits: { id: string; color: string; color_secondary: string | null }[];
  grades: { id: string; name: string }[];
  tags: { id: string; name: string; color: string }[];
};

const toPlacement = (raw: PlasticGymData['gymMap']['layers'][number]['walls'][number]): Placement => ({
  posX: Number(raw.posX),
  posY: Number(raw.posY),
  scaleX: Number(raw.scaleX),
  scaleY: Number(raw.scaleY),
  rotate: Number(raw.rotate),
});

const parseLocation = (location: PlasticClimb['location']): Pt | null => {
  if (!location) return null;
  if (typeof location === 'string') return parsePoints(location)[0] ?? null;
  if (Array.isArray(location)) return location.length === 2 ? [Number(location[0]), Number(location[1])] : null;
  return [Number(location.x), Number(location.y)];
};

const gradeLabel = (name: string | undefined): string => (name && /^V\d+$/i.test(name.trim()) ? name.trim().toUpperCase() : 'V?');

const meanPoint = (points: Pt[]): Pt => {
  const n = points.length;
  return [Math.round((points.reduce((s, p) => s + p[0], 0) / n) * 10) / 10, Math.round((points.reduce((s, p) => s + p[1], 0) / n) * 10) / 10];
};

export function toSnapshot(input: PlasticGymData, slug: GymSlug, capturedAt: string): Snapshot {
  const gym = gymInfo(slug);
  const placements = new Map(input.gymMap.layers.flatMap((layer) => layer.walls).map((p) => [String(p.wall_id), toPlacement(p)]));
  const gradeNames = new Map(input.grades.map((g) => [String(g.id), g.name]));
  const circuits = new Map(input.circuits.map((c) => [String(c.id), c]));

  const walls: Snapshot['walls'] = [];
  const climbs: Snapshot['climbs'] = [];

  for (const wall of input.wallsForGym) {
    if (wall.climb_type_id !== BOULDERING || gym.excludeWallIds.includes(wall.id)) continue;
    const at = placements.get(wall.id);
    const outline = parsePoints(wall.wall_map?.canvas_points ?? null);
    if (!at || outline.length === 0) continue;

    const setDate = wall.current_set_date ?? '';
    const polyline = outline.map((p) => placeOnLayer(p, at));
    const name = wall.name.trim();
    walls.push({ sourceId: wall.id, name, setDate, labelAt: meanPoint(polyline), polyline });

    for (const climb of input.wallsets[wall.wall_set_id]?.climbs ?? []) {
      const location = parseLocation(climb.location);
      if (climb.stripped || !location) continue;
      const circuit = climb.circuit_id ? circuits.get(String(climb.circuit_id)) : undefined;
      climbs.push({
        sourceId: climb.id,
        wallSourceId: wall.id,
        wallName: name,
        grade: gradeLabel(climb.grade_id ? gradeNames.get(String(climb.grade_id)) : undefined),
        gradeId: String(climb.grade_id ?? ''),
        consensus: null,
        holdColor: circuit?.color ?? HOUSE_COLOR,
        holdColor2: circuit?.color_secondary ?? null,
        setDate: climb.date_set ?? setDate,
        pin: placeOnLayer(location, at),
        ascentCount: null,
        wallSetId: wall.wall_set_id,
        tagIds: (climb.tag_ids ?? []).map(String),
        stripped: false,
      });
    }
  }

  return {
    gym: { slug, sourceSlug: gym.plasticSlug, name: `Momentum ${gym.name}`, capturedAt, frame: [1000, 600] },
    walls,
    climbs,
  };
}
