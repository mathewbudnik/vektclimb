// Usage: npx tsx tools/plastic-snapshot.ts --gym memorial [--list-walls] [--record-fixture <wall name>]
// READ-ONLY against Plastic: one token refresh, then GraphQL queries only (never a mutation),
// serial with 300 ms between requests. PLASTIC_REFRESH_TOKEN comes from apps/worker/.dev.vars.
// Neither token is ever printed or written. Prints counts only; HTTP errors print the status code only.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gymInfo, isGymSlug } from '../packages/shared/src/gyms';
import { toSnapshot, type PlasticGymData } from '../apps/worker/src/plastic/toSnapshot';
import { parsePoints, placeOnLayer } from '../apps/worker/src/plastic/place';

const ORIGIN = 'https://set.plastick.rocks';
const BROWSER_HEADERS = {
  accept: 'application/json, text/plain, */*',
  origin: ORIGIN,
  referer: `${ORIGIN}/`,
  'user-agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
};
const root = fileURLToPath(new URL('../', import.meta.url));
const BOULDERING = '1';
const GAP_MS = 300;

const args = process.argv.slice(2);
const flagValue = (flag: string): string | undefined => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};
const slug = flagValue('--gym');
if (!slug || !isGymSlug(slug)) {
  console.error('usage: npx tsx tools/plastic-snapshot.ts --gym sst|memorial|katy [--list-walls] [--record-fixture <wall name>]');
  process.exit(1);
}
const gym = gymInfo(slug);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const readRefreshToken = (): string => {
  const file = `${root}apps/worker/.dev.vars`;
  const line = existsSync(file) ? readFileSync(file, 'utf8').split('\n').find((l) => l.startsWith('PLASTIC_REFRESH_TOKEN=')) : undefined;
  const token = line?.slice('PLASTIC_REFRESH_TOKEN='.length).trim().replace(/^["']|["']$/g, '');
  if (!token) {
    console.error('PLASTIC_REFRESH_TOKEN is missing from apps/worker/.dev.vars');
    process.exit(1);
  }
  return token;
};

const bearer = await (async () => {
  const res = await fetch(`${ORIGIN}/api/user/refresh-token`, {
    method: 'POST',
    headers: { ...BROWSER_HEADERS, 'content-type': 'application/json' },
    body: JSON.stringify({ refresh_token: readRefreshToken() }),
  });
  if (!res.ok) {
    console.error(`token refresh failed: HTTP ${res.status}`);
    process.exit(1);
  }
  const body = (await res.json()) as { token?: string };
  if (!body.token) {
    console.error('token refresh returned no token');
    process.exit(1);
  }
  return body.token;
})();

// Queries only. The document is built from this file's constants, so a mutation cannot be sent.
async function query<T>(label: string, document: string): Promise<T> {
  await sleep(GAP_MS);
  const res = await fetch(`${ORIGIN}/graphql`, {
    method: 'POST',
    headers: { ...BROWSER_HEADERS, 'content-type': 'application/json', authorization: `Bearer ${bearer}` },
    body: JSON.stringify({ query: document }),
  });
  if (!res.ok) {
    console.error(`${label} failed: HTTP ${res.status}`);
    process.exit(1);
  }
  const body = (await res.json()) as { data?: T; errors?: { message: string }[] };
  if (body.errors?.length || !body.data) {
    console.error(`${label} failed: ${(body.errors ?? []).map((e) => e.message).join('; ') || 'no data'}`);
    process.exit(1);
  }
  return body.data;
}

const gymId = JSON.stringify(gym.plasticId);
const gymMapQuery = `{ gymMap(gym_id: ${gymId}) { id layers { id climb_type_id name height width photo_url walls { id wall_id posX posY scaleX scaleY rotate gym_map_layer_id } } } }`;
const wallsQuery = `{ wallsForGym(gym_id: ${gymId}) { id name climb_type_id wall_set_id current_set_count current_set_date group_name wall_map { id canvas_points bg_canvas_points lanes width height } } }`;

type RawWalls = PlasticGymData['wallsForGym'];
type RawGymMap = PlasticGymData['gymMap'];

const { wallsForGym } = await query<{ wallsForGym: RawWalls }>('wallsForGym', wallsQuery);

if (args.includes('--list-walls')) {
  for (const w of wallsForGym) console.log(`${w.id}  ${w.name}  ${w.climb_type_id}`);
  process.exit(0);
}

const { gymMap } = await query<{ gymMap: RawGymMap }>('gymMap', gymMapQuery);

// --zones: Plastic's grey floor zone per wall is its wall_map.bg_canvas_points, placed like the outline
// (matches the 2026-11-22 SST page capture to under 1 px). Also reports the floor image for line tracing.
if (args.includes('--zones')) {
  const raw = wallsForGym as (RawWalls[number] & { wall_map: { bg_canvas_points?: string | null } | null })[];
  const placements = new Map(gymMap.layers.flatMap((l) => l.walls).map((p) => [String(p.wall_id), p]));
  const zones: Record<string, [number, number][] | null> = {};
  for (const w of raw) {
    if (w.climb_type_id !== BOULDERING || gym.excludeWallIds.includes(w.id)) continue;
    const p = placements.get(w.id);
    if (!p) continue;
    const at = { posX: Number(p.posX), posY: Number(p.posY), scaleX: Number(p.scaleX), scaleY: Number(p.scaleY), rotate: Number(p.rotate) };
    const bg = parsePoints(w.wall_map?.bg_canvas_points ?? null);
    zones[w.id] = bg.length >= 3 ? bg.map((pt) => placeOnLayer(pt, at)) : null;
  }
  const date = new Date().toISOString().slice(0, 10);
  const out = `${root}data/snapshots/${slug}-${date}.zones.json`;
  const note = 'Plastic floor zones from wallsForGym.wall_map.bg_canvas_points, placed with the gymMap transform (read-only GraphQL).';
  writeFileSync(out, `${JSON.stringify({ gym: slug, capturedAt: date, frame: [1000, 600], note, zones }, null, 1)}\n`);
  console.log(`wrote ${out} (${Object.keys(zones).length} walls, ${Object.values(zones).filter(Boolean).length} with a zone)`);
  for (const l of gymMap.layers as unknown as { climb_type_id: string; photo_url: string | null; width: number; height: number }[]) {
    console.log(`layer climb_type ${l.climb_type_id} ${l.width}x${l.height} photo ${l.photo_url ?? 'none'}`);
  }
  process.exit(0);
}

const fixtureWall = flagValue('--record-fixture');
if (fixtureWall) {
  const wall = wallsForGym.find((w) => w.name === fixtureWall);
  const placement = gymMap.layers.flatMap((l) => l.walls).find((p) => p.wall_id === wall?.id);
  if (!wall?.wall_map || !placement) {
    console.error(`no wall named '${fixtureWall}' with a wall_map and a placement`);
    process.exit(1);
  }
  const out = `${root}apps/worker/test/fixtures/plastic-${slug}-${fixtureWall.toLowerCase().replace(/\W+/g, '-')}.json`;
  const { posX, posY, scaleX, scaleY, rotate } = placement;
  writeFileSync(out, `${JSON.stringify({ wall: { id: wall.id, name: wall.name, wall_map: wall.wall_map }, placement: { posX, posY, scaleX, scaleY, rotate } }, null, 2)}\n`);
  console.log(`wrote ${out} (${parsePoints(wall.wall_map.canvas_points).length} points)`);
  process.exit(0);
}

const wallSetIds = [...new Set(wallsForGym.filter((w) => w.climb_type_id === BOULDERING && !gym.excludeWallIds.includes(w.id)).map((w) => w.wall_set_id))];
const wallsets: PlasticGymData['wallsets'] = {};
for (const id of wallSetIds) {
  const { wallset } = await query<{ wallset: { id: string; climbs: PlasticGymData['wallsets'][string]['climbs'] } }>(
    `wallset ${id}`,
    `{ wallset(id: ${JSON.stringify(id)}) { id climbs { id grade_id circuit_id climb_type_id location date_set tag_ids wall_id stripped name } } }`,
  );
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

const capturedAt = new Date().toISOString();
const snapshot = toSnapshot({ gymMap, wallsForGym, wallsets, circuits: circuitsForGym, grades: allGrades, tags }, slug, capturedAt);
const dir = `${root}data/snapshots/`;
mkdirSync(dir, { recursive: true });
const file = `${dir}${slug}-${capturedAt.slice(0, 10)}.json`;
writeFileSync(file, `${JSON.stringify(snapshot)}\n`);
console.log(`${slug}: ${snapshot.walls.length} walls, ${snapshot.climbs.length} climbs -> ${file}`);
