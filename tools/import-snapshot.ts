// Usage: npm run snapshot:import -- data/snapshots/<file>.json --local
// SEED-ONLY, LOCAL ONLY. Writes apps/worker/seed/<slug>.sql and applies it to the local D1
// (vektclimb-db, the state `wrangler dev --local` uses). Remote seeding needs the owner's yes
// and is not part of this tool.
// The seed deletes and re-inserts the gym's walls/sets/climbs/regions, so it refuses to run
// once any ascent exists for the gym (checked here first, and again by the seed_guard CHECK
// inside the SQL). After play starts, gym data changes go through the live sync.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSeedSql, type Snapshot } from '../apps/worker/src/db/snapshot';

const args = process.argv.slice(2);
const local = args.includes('--local');
const file = args.find((arg) => !arg.startsWith('--'));
if (!file) {
  console.error('usage: npm run snapshot:import -- <snapshot.json> --local   (seed-only: refuses once ascents exist)');
  process.exit(1);
}
if (!local) {
  console.error('refusing to seed without --local. Seeding the remote D1 needs the owner\'s yes.');
  process.exit(1);
}

const snap = JSON.parse(readFileSync(file, 'utf8')) as Snapshot;
// A sibling <name>.floor.json holds Plastic's traced floor outlines; seed them with the gym row.
const floorFile = file.replace(/\.json$/, '.floor.json');
if (existsSync(floorFile)) snap.floorLines = (JSON.parse(readFileSync(floorFile, 'utf8')) as { lines: Snapshot['floorLines'] }).lines;
const workerDir = fileURLToPath(new URL('../apps/worker/', import.meta.url));
const seedFile = `seed/${snap.gym.slug}.sql`;
mkdirSync(`${workerDir}seed`, { recursive: true });
writeFileSync(`${workerDir}${seedFile}`, buildSeedSql(snap));
console.log(`wrote apps/worker/${seedFile} (${snap.walls.length} walls, ${snap.climbs.length} climbs)`);

const wrangler = (...args: string[]) =>
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'vektclimb-db', '--local', ...args], {
    cwd: workerDir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });

const countSql = `SELECT count(*) AS n FROM ascents WHERE gym_id IN (SELECT id FROM gyms WHERE slug = '${snap.gym.slug}')`;
const [res] = JSON.parse(wrangler('--json', '--command', countSql)) as { results: { n: number }[] }[];
const ascents = res?.results[0]?.n;
if (ascents !== 0) {
  console.error(`refusing to seed '${snap.gym.slug}': ${ascents ?? 'unknown'} ascents exist. The seed is seed-only.`);
  process.exit(1);
}

process.stdout.write(wrangler('--file', seedFile, '-y'));
