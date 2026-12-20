// setter_climbs / setter_sets rows → the API's SetterClimb / SetterSet.
import type { SetterClimb, SetterSet } from '@vekt/shared';
import { tagList } from '../db/snapshot';

export type ClimbRow = {
  id: string;
  set_id: string;
  wall_id: string;
  color_id: string | null;
  grade: number | null;
  status: number;
  setter_ids_json: string;
  tags_json: string;
  risk: number;
  intensity: number;
  complexity: number;
  notes: string | null;
  name: string | null;
  gem: number;
  benchmark: number;
  points: number | null;
  pin_x: number | null;
  pin_y: number | null;
  date_set: number | null;
  live_climb_id: string | null;
  stripped_at: number | null;
  version: number;
  claimed_by: string | null;
  stretch: number | null;
  pos: number | null;
  anchor: number | null; // a route's own anchor (round 3, ropes); not on SetterClimb, read through GET /gyms/:slug/ropes
};
export type SetRow = { id: string; wall_id: string; gym_id: string; name: string; set_date: number; notes: string | null; status: SetterSet['status']; live_set_id: string | null };

export const CLIMB_COLS = `id, set_id, wall_id, color_id, grade, status, setter_ids_json, tags_json, risk, intensity, complexity, notes, name,
  gem, benchmark, points, pin_x, pin_y, date_set, live_climb_id, stripped_at, version, claimed_by, stretch, pos, anchor`;

export const toClimb = (r: ClimbRow): SetterClimb => ({
  id: r.id,
  setId: r.set_id,
  wallId: r.wall_id,
  colorId: r.color_id,
  grade: r.grade,
  status: r.status,
  setterIds: JSON.parse(r.setter_ids_json) as string[],
  tags: tagList(JSON.parse(r.tags_json)),
  risk: r.risk,
  intensity: r.intensity,
  complexity: r.complexity,
  notes: r.notes,
  name: r.name,
  gem: r.gem === 1,
  benchmark: r.benchmark === 1,
  points: r.points,
  pin: r.pin_x == null || r.pin_y == null ? null : [r.pin_x, r.pin_y],
  dateSet: r.date_set,
  live: r.live_climb_id != null && r.stripped_at == null,
  stripped: r.stripped_at != null,
  version: r.version,
  claimedBy: r.claimed_by,
  stretch: r.stretch,
  pos: r.pos,
});

/** A set with its climbs that are not deleted; stripped climbs stay listed (Plastic keeps them on the set). */
export async function loadSet(db: D1Database, set: SetRow): Promise<SetterSet> {
  const { results } = await db
    .prepare(`SELECT ${CLIMB_COLS} FROM setter_climbs WHERE set_id = ? AND deleted_at IS NULL ORDER BY created_at, id`)
    .bind(set.id)
    .all<ClimbRow>();
  return { id: set.id, name: set.name, setDate: set.set_date, notes: set.notes, status: set.status, climbs: results.map(toClimb) };
}

export const SET_COLS = 'id, wall_id, gym_id, name, set_date, notes, status, live_set_id';
