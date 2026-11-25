/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildSeedSql, type Snapshot } from '../src/db/snapshot';
import { buildMapFlowSql } from '../src/db/mapflow';
import mini from './fixtures/mini-snapshot.json';

const snap = mini as unknown as Snapshot;
const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), '../migrations');
function freshDb() {
  const db = new DatabaseSync(':memory:');
  for (const f of readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
    db.exec(readFileSync(join(migrationsDir, f), 'utf8').replaceAll('--> statement-breakpoint', ''));
  }
  db.exec(buildSeedSql(snap));
  return db;
}
type Row = Record<string, unknown>;
const all = (db: DatabaseSync, q: string) => db.prepare(q).all() as Row[];
const rib = { kind: 'rib' as const, line: [[0, 0], [3, 3]] as [number, number][] };
const floorLines: [number, number][][] = [[[0, 0], [9, 9]]];

describe('buildMapFlowSql', () => {
  it('sets floor_lines_json and parts_json, idempotently', () => {
    const db = freshDb();
    const sql = buildMapFlowSql({ gym: 'sst', floorLines, parts: { '4500': [rib], '4501': null } });
    db.exec(sql);
    db.exec(sql);
    expect(all(db, 'select floor_lines_json from gyms')[0]!.floor_lines_json).toBe(JSON.stringify(floorLines));
    const rows = all(db, 'select source_id, parts_json from walls');
    expect(rows.find((r) => r.source_id === '4500')!.parts_json).toBe(JSON.stringify([rib]));
    expect(rows.find((r) => r.source_id === '4501')!.parts_json).toBeNull();
  });

  it('ignores unknown walls and throws naming the sourceId on bad parts', () => {
    const db = freshDb();
    expect(() => db.exec(buildMapFlowSql({ gym: 'sst', floorLines, parts: { '9999': [rib] } }))).not.toThrow();
    expect(() => buildMapFlowSql({ gym: 'sst', floorLines, parts: { '4500': [{ kind: 'rib', line: [[0, 0]] }] } })).toThrow(/4500/);
  });
});
