// Usage: npx tsx tools/plastic-snapshot.ts --gym memorial [--list-walls] [--record-fixture <wall name>] [--record-raw <file>]
// READ-ONLY against Plastic through apps/worker/src/plastic/client.ts: one token refresh, then GraphQL queries
// only (never a mutation), serial with 300 ms between requests. PLASTIC_REFRESH_TOKEN comes from apps/worker/.dev.vars.
// Neither token is ever printed or written. Prints counts only; HTTP errors print the status code only.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gymInfo, isGymSlug } from '../packages/shared/src/gyms';
import { fetchGymData, fetchGymMap, fetchWalls, plasticQuery, refreshBearer } from '../apps/worker/src/plastic/client';
import { toSnapshot } from '../apps/worker/src/plastic/toSnapshot';
import { parsePoints, placeOnLayer } from '../apps/worker/src/plastic/place';

const root = fileURLToPath(new URL('../', import.meta.url));
const BOULDERING = '1';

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

const fail = (e: unknown): never => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
};
const { bearer } = await refreshBearer(fetch, readRefreshToken()).catch(fail);
const query = plasticQuery(fetch, bearer);

const wallsForGym = await fetchWalls(query, gym).catch(fail);

if (args.includes('--list-walls')) {
  for (const w of wallsForGym) console.log(`${w.id}  ${w.name}  ${w.climb_type_id}`);
  process.exit(0);
}

const gymMap = await fetchGymMap(query, gym).catch(fail);

// --zones: Plastic's grey floor zone per wall is its wall_map.bg_canvas_points, placed like the outline
// (matches the 2026-11-22 SST page capture to under 1 px). Also reports the floor image for line tracing.
if (args.includes('--zones')) {
  const raw = wallsForGym;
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

const data = await fetchGymData(query, gym, wallsForGym, gymMap).catch(fail);

// --record-raw: Plastic's answers as they came, for tests and tools/sync-plastic.ts --recorded.
const rawOut = flagValue('--record-raw');
if (rawOut) {
  writeFileSync(rawOut, `${JSON.stringify(data)}\n`);
  console.log(`wrote ${rawOut} (${data.wallsForGym.length} walls, ${Object.keys(data.wallsets).length} wall sets)`);
}

const capturedAt = new Date().toISOString();
const snapshot = toSnapshot(data, slug, capturedAt);
const dir = `${root}data/snapshots/`;
mkdirSync(dir, { recursive: true });
const file = `${dir}${slug}-${capturedAt.slice(0, 10)}.json`;
writeFileSync(file, `${JSON.stringify(snapshot)}\n`);
console.log(`${slug}: ${snapshot.walls.length} walls, ${snapshot.climbs.length} climbs -> ${file}`);
