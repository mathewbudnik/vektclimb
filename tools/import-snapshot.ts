// Usage: npm run snapshot:import -- data/snapshots/<file>.json
// Writes apps/worker/seed/<slug>.sql, then applies it to the remote D1 (vektclimb-db).
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildSeedSql, type Snapshot } from '../apps/worker/src/db/snapshot';

const file = process.argv[2];
if (!file) {
  console.error('usage: npm run snapshot:import -- <snapshot.json>');
  process.exit(1);
}

const snap = JSON.parse(readFileSync(file, 'utf8')) as Snapshot;
const workerDir = fileURLToPath(new URL('../apps/worker/', import.meta.url));
const seedFile = `seed/${snap.gym.slug}.sql`;
mkdirSync(`${workerDir}seed`, { recursive: true });
writeFileSync(`${workerDir}${seedFile}`, buildSeedSql(snap));
console.log(`wrote apps/worker/${seedFile} (${snap.walls.length} walls, ${snap.climbs.length} climbs)`);

execFileSync('npx', ['wrangler', 'd1', 'execute', 'vektclimb-db', '--remote', '--file', seedFile, '-y'], {
  cwd: workerDir,
  stdio: 'inherit',
});
