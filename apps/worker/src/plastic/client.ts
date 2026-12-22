// Reads Plastic over the network, for the worker's sync and tools/plastic-snapshot.ts.
// READ-ONLY: one token refresh, then GraphQL queries only. Every document is built from this file's constants,
// so a mutation cannot be sent. Requests are serial with a gap between them. Errors carry a label and an HTTP
// status, never a token.
import type { GymInfo } from '@vekt/shared';
import type { PlasticGymData } from './toSnapshot';

const ORIGIN = 'https://set.plastick.rocks';
// Plastic answers 401 without browser-like origin, referer and user-agent headers.
const BROWSER_HEADERS = {
  accept: 'application/json, text/plain, */*',
  origin: ORIGIN,
  referer: `${ORIGIN}/`,
  'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
};
const BOULDERING = '1';
export const GAP_MS = 300;

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export class PlasticError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

/** A wall as `wallsForGym` returns it, with the extra fields the tool's other modes read. */
export type RawWall = PlasticGymData['wallsForGym'][number] & {
  current_set_count?: number | null;
  wall_map: { canvas_points: string | null; bg_canvas_points?: string | null } | null;
};
export type Query = <T>(label: string, document: string) => Promise<T>;

/** Trade the refresh token for a one-hour bearer. `refreshToken` is set only if Plastic sends a new one back. */
export async function refreshBearer(f: Fetch, refreshToken: string): Promise<{ bearer: string; refreshToken?: string }> {
  const res = await f(`${ORIGIN}/api/user/refresh-token`, {
    method: 'POST',
    headers: { ...BROWSER_HEADERS, 'content-type': 'application/json' },
    body: JSON.stringify({ refresh_token: refreshToken }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new PlasticError(`token refresh failed: HTTP ${res.status}`, res.status);
  const body = (await res.json()) as { token?: unknown; refresh_token?: unknown };
  if (typeof body.token !== 'string' || !body.token) throw new PlasticError('token refresh returned no token');
  const rotated = typeof body.refresh_token === 'string' && body.refresh_token && body.refresh_token !== refreshToken;
  return { bearer: body.token, ...(rotated ? { refreshToken: body.refresh_token as string } : {}) };
}

export function plasticQuery(f: Fetch, bearer: string, gapMs = GAP_MS): Query {
  return async <T>(label: string, document: string): Promise<T> => {
    if (gapMs > 0) await new Promise((resolve) => setTimeout(resolve, gapMs));
    const res = await f(`${ORIGIN}/graphql`, {
      method: 'POST',
      headers: { ...BROWSER_HEADERS, 'content-type': 'application/json', authorization: `Bearer ${bearer}` },
      body: JSON.stringify({ query: document }),
      signal: AbortSignal.timeout(15_000), // a read Plastic never answers fails the turn instead of holding it
    });
    if (!res.ok) throw new PlasticError(`${label} failed: HTTP ${res.status}`, res.status);
    const body = (await res.json()) as { data?: T; errors?: { message: string }[] };
    if (body.errors?.length || !body.data) {
      throw new PlasticError(`${label} failed: ${(body.errors ?? []).map((e) => e.message).join('; ') || 'no data'}`);
    }
    return body.data;
  };
}

const isBoulderWall = (gym: GymInfo, w: RawWall): boolean => w.climb_type_id === BOULDERING && !gym.excludeWallIds.includes(w.id);

export async function fetchWalls(query: Query, gym: GymInfo): Promise<RawWall[]> {
  const { wallsForGym } = await query<{ wallsForGym: RawWall[] }>(
    'wallsForGym',
    `{ wallsForGym(gym_id: ${JSON.stringify(gym.plasticId)}) { id name climb_type_id wall_set_id current_set_count current_set_date group_name wall_map { id canvas_points bg_canvas_points lanes width height } } }`,
  );
  return wallsForGym;
}

export async function fetchGymMap(query: Query, gym: GymInfo): Promise<PlasticGymData['gymMap']> {
  const { gymMap } = await query<{ gymMap: PlasticGymData['gymMap'] }>(
    'gymMap',
    `{ gymMap(gym_id: ${JSON.stringify(gym.plasticId)}) { id layers { id climb_type_id name height width photo_url walls { id wall_id posX posY scaleX scaleY rotate gym_map_layer_id } } } }`,
  );
  return gymMap;
}

/** The gym's own target count per Plastic grade id (`gradeTargets`), read-only. */
export async function fetchGradeTargets(query: Query, gym: GymInfo): Promise<{ grade_id: string; target: number }[]> {
  const { gradeTargets } = await query<{ gradeTargets: { id: string; grade_id: string; target: number }[] }>(
    'gradeTargets',
    `{ gradeTargets(gym_id: ${JSON.stringify(gym.plasticId)}) { id grade_id target } }`,
  );
  return gradeTargets;
}

/**
 * What changes when a wall is stripped, set, or has a climb added or taken down, as far as the wall list shows it.
 * The sync's cheap check: the same string as last time means no full read is needed.
 */
export function wallsFingerprint(gym: GymInfo, walls: RawWall[]): string {
  return walls
    .filter((w) => isBoulderWall(gym, w))
    .map((w) => `${w.id}:${w.wall_set_id}:${w.current_set_count ?? ''}:${w.current_set_date ?? ''}`)
    .sort()
    .join('|');
}

/** Everything `toSnapshot` needs for one gym. Any failed query throws: a partial read is never returned. */
export async function fetchGymData(query: Query, gym: GymInfo, walls?: RawWall[], gymMap?: PlasticGymData['gymMap']): Promise<PlasticGymData> {
  const wallsForGym = walls ?? (await fetchWalls(query, gym));
  const map = gymMap ?? (await fetchGymMap(query, gym));
  const gymId = JSON.stringify(gym.plasticId);
  const wallSetIds = [...new Set(wallsForGym.filter((w) => isBoulderWall(gym, w)).map((w) => w.wall_set_id))];
  const wallsets: PlasticGymData['wallsets'] = {};
  for (const id of wallSetIds) {
    const { wallset } = await query<{ wallset: { id: string; climbs: PlasticGymData['wallsets'][string]['climbs'] } | null }>(
      `wallset ${id}`,
      `{ wallset(id: ${JSON.stringify(id)}) { id climbs { id grade_id circuit_id climb_type_id location date_set tag_ids wall_id stripped name } } }`,
    );
    // An absent wall set must not read as an empty (stripped) wall.
    if (!wallset || !Array.isArray(wallset.climbs)) throw new PlasticError(`wallset ${id} failed: no climbs list`);
    wallsets[id] = { climbs: wallset.climbs };
  }
  const { circuitsForGym } = await query<{ circuitsForGym: PlasticGymData['circuits'] }>(
    'circuitsForGym',
    `{ circuitsForGym(gym_id: ${gymId}, climb_type_id: ${JSON.stringify(BOULDERING)}) { id name color color_secondary grades { id name } } }`,
  );
  const { allGrades } = await query<{ allGrades: PlasticGymData['grades'] }>(
    'allGrades',
    `{ allGrades(climb_type_id: ${JSON.stringify(BOULDERING)}, grade_type_id: "1", show_hidden_grades: true) { id name ordering } }`,
  );
  const { tags } = await query<{ tags: PlasticGymData['tags'] }>('tags', `{ tags(gym_id: ${gymId}, include_global: true) { id name color } }`);
  return { gymMap: map, wallsForGym, wallsets, circuits: circuitsForGym, grades: allGrades, tags };
}
