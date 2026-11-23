// Usage: npm run zones:import -- data/snapshots/<file>.zones.json [--apply]
// Writes apps/worker/seed/<gym>-zones.sql. With --apply, runs it on the remote D1 (vektclimb-db).
// Without --apply it only writes the file. The SQL is UPDATE-only (walls.zone_json), so it is
// safe after play has started and is idempotent.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildZonesSql, type ZonesFile } from '../apps/worker/src/db/zones';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const file = args.find((a) => a !== '--apply');
if (!file) {
  console.error('usage: npm run zones:import -- <file.zones.json> [--apply]');
  process.exit(1);
}

const zones = JSON.parse(readFileSync(file, 'utf8')) as ZonesFile;
const workerDir = fileURLToPath(new URL('../apps/worker/', import.meta.url));
const seedFile = `seed/${zones.gym}-zones.sql`;
const sql = buildZonesSql(zones);
mkdirSync(`${workerDir}seed`, { recursive: true });
writeFileSync(`${workerDir}${seedFile}`, sql);
const withZone = Object.values(zones.zones).filter((z) => z !== null).length;
console.log(`wrote apps/worker/${seedFile} (${Object.keys(zones.zones).length} walls, ${withZone} with a zone)`);

if (apply) {
  process.stdout.write(
    execFileSync('npx', ['wrangler', 'd1', 'execute', 'vektclimb-db', '--remote', '--file', seedFile, '-y'], {
      cwd: workerDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'],
    }),
  );
}
