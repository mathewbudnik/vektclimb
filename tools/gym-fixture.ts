// Writes the e2e fixture apps/web/e2e/fixtures/sst-gym.json: the real GET /api/gyms/sst
// payload, built from the committed seed (apps/worker/seed/sst.sql) in an in-memory SQLite.
//   npx tsx tools/gym-fixture.ts
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { loadGymPayload } from '../apps/worker/src/routes/gym';
import { buildZonesSql, type ZonesFile } from '../apps/worker/src/db/zones';
import { buildMapFlowSql } from '../apps/worker/src/db/mapflow';

const db = new DatabaseSync(':memory:');
const migrations = 'apps/worker/migrations';
for (const f of readdirSync(migrations).filter((f) => f.endsWith('.sql')).sort()) {
  db.exec(readFileSync(`${migrations}/${f}`, 'utf8').replaceAll('--> statement-breakpoint', ''));
}
db.exec(readFileSync('apps/worker/seed/sst.sql', 'utf8'));
const zonesFile = 'data/snapshots/sst-2026-11-22.zones.json';
if (existsSync(zonesFile)) db.exec(buildZonesSql(JSON.parse(readFileSync(zonesFile, 'utf8')) as ZonesFile));
const floorFile = 'data/snapshots/sst-2026-11-22.floor.json';
const partsFile = 'data/snapshots/sst-2026-11-22.parts.json';
if (existsSync(floorFile) && existsSync(partsFile)) {
  const floor = JSON.parse(readFileSync(floorFile, 'utf8')) as { gym: string; lines: [number, number][][] };
  const parts = JSON.parse(readFileSync(partsFile, 'utf8')) as { parts: never };
  db.exec(buildMapFlowSql({ gym: floor.gym, floorLines: floor.lines, parts: parts.parts }));
}

const stmt = (sql: string, args: unknown[] = []) => ({
  bind: (...a: unknown[]) => stmt(sql, a),
  all: async () => ({ results: db.prepare(sql).all(...(args as [])) }),
});
const gym = db.prepare("SELECT id, slug, name, config_json, floor_lines_json FROM gyms WHERE slug = 'sst'").get() as never;
const payload = await loadGymPayload({ prepare: (sql: string) => stmt(sql) } as unknown as D1Database, gym);
// The route adds `game` from GAME_OFF_GYMS; the mocked e2e specs need the game on (useGameOn is false when the key is missing).
const json = JSON.stringify({ ...payload, gym: { ...payload.gym, game: true } });
writeFileSync('apps/web/e2e/fixtures/sst-gym.json', `${json}\n`);
console.log(`walls ${payload.walls.length}, climbs ${payload.climbs.length}, ${(json.length / 1024).toFixed(1)} KB`);
