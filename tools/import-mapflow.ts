// Usage: npm run mapflow:import -- --floor <file.floor.json> --parts <file.parts.json> [--apply]
// Writes apps/worker/seed/<gym>-map-flow.sql. With --apply, runs it on the remote D1 (vektclimb-db).
// Without --apply it only writes the file. UPDATE-only (gyms.floor_lines_json, walls.parts_json):
// safe after play has started and idempotent. The parts file is { gym, parts: { <sourceId>: Part[] } }.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildMapFlowSql } from '../apps/worker/src/db/mapflow';

const args = process.argv.slice(2);
const apply = args.includes('--apply');
const opt = (name: string) => args[args.indexOf(name) + 1];
const floorFile = args.includes('--floor') ? opt('--floor') : undefined;
const partsFile = args.includes('--parts') ? opt('--parts') : undefined;
if (!floorFile || !partsFile) {
  console.error('usage: npm run mapflow:import -- --floor <file.floor.json> --parts <file.parts.json> [--apply]');
  process.exit(1);
}

const floor = JSON.parse(readFileSync(floorFile, 'utf8')) as { gym: string; lines: [number, number][][] };
const parts = JSON.parse(readFileSync(partsFile, 'utf8')) as { gym: string; parts: Record<string, never> };
if (floor.gym !== parts.gym) throw new Error(`gym mismatch: ${floor.gym} vs ${parts.gym}`);
const sql = buildMapFlowSql({ gym: floor.gym, floorLines: floor.lines, parts: parts.parts });
const workerDir = fileURLToPath(new URL('../apps/worker/', import.meta.url));
const seedFile = `seed/${floor.gym}-map-flow.sql`;
mkdirSync(`${workerDir}seed`, { recursive: true });
writeFileSync(`${workerDir}${seedFile}`, sql);
console.log(`wrote apps/worker/${seedFile} (${floor.lines.length} floor lines, ${Object.keys(parts.parts).length} walls with parts)`);

if (apply) {
  process.stdout.write(
    execFileSync('npx', ['wrangler', 'd1', 'execute', 'vektclimb-db', '--remote', '--file', seedFile, '-y'], {
      cwd: workerDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'],
    }),
  );
}
