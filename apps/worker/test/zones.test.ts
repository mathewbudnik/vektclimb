/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildSeedSql, type Snapshot } from '../src/db/snapshot';
import { buildZonesSql } from '../src/db/zones';
import mini from './fixtures/mini-snapshot.json';

const snap = mini as unknown as Snapshot;
const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), '../migrations');

function freshDb() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
    db.exec(readFileSync(join(migrationsDir, f), 'utf8').replaceAll('--> statement-breakpoint', ''));
  }
  db.exec(buildSeedSql(snap));
  return db;
}

type Row = Record<string, unknown>;
const all = (db: DatabaseSync, q: string) => db.prepare(q).all() as Row[];
const zoneOf = (db: DatabaseSync, sourceId: string) =>
  all(db, `select zone_json from walls where source_id = '${sourceId}'`)[0]!.zone_json;

const triangle: [number, number][] = [[1, 1], [5, 1], [5, 5]];

describe('buildZonesSql', () => {
  it('sets zone_json for the listed wall and leaves a null wall NULL', () => {
    const db = freshDb();
    db.exec(buildZonesSql({ gym: 'sst', zones: { '4500': triangle, '4501': null } }));
    expect(zoneOf(db, '4500')).toBe('[[1,1],[5,1],[5,5]]');
    expect(zoneOf(db, '4501')).toBeNull();
  });

  it('is idempotent: applying it twice leaves the same rows', () => {
    const db = freshDb();
    const sql = buildZonesSql({ gym: 'sst', zones: { '4500': triangle, '4501': null } });
    db.exec(sql);
    const once = all(db, 'select id, zone_json from walls order by id');
    db.exec(sql);
    expect(all(db, 'select id, zone_json from walls order by id')).toEqual(once);
  });

  it('works after play has started and never touches climbs or ascents', () => {
    const db = freshDb();
    db.exec(`insert into players (id, display_name) values ('u1', 'Ada');
      insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send,
        logged_at, effective_at, geo_status, counts_for_territory)
      values ('a1', 'c1', 'u1', 'sst-c2240201', 'sst-s71296', 'sst-w4500', 'sst', 'vekt', 'CORE', 1, 1, 'verified', 1);`);
    const before = {
      climbs: all(db, 'select count(*) n from climbs')[0]!.n,
      ascents: all(db, 'select count(*) n from ascents')[0]!.n,
    };
    db.exec(buildZonesSql({ gym: 'sst', zones: { '4500': triangle } }));
    expect(zoneOf(db, '4500')).toBe('[[1,1],[5,1],[5,5]]');
    expect(all(db, 'select count(*) n from climbs')[0]!.n).toBe(before.climbs);
    expect(all(db, 'select count(*) n from ascents')[0]!.n).toBe(before.ascents);
  });

  it('updates 0 rows and does not throw for an unknown sourceId', () => {
    const db = freshDb();
    expect(() => db.exec(buildZonesSql({ gym: 'sst', zones: { '9999': triangle } }))).not.toThrow();
    expect(all(db, 'select count(*) n from walls where zone_json is not null')[0]!.n).toBe(0);
  });

  it('throws naming the sourceId when a zone is invalid', () => {
    expect(() => buildZonesSql({ gym: 'sst', zones: { '4500': [[0, 0]] } })).toThrow(/4500/);
  });

  it('emits one UPDATE per entry, sorted by sourceId, touching only walls', () => {
    const sql = buildZonesSql({ gym: 'sst', zones: { '4501': null, '4500': triangle } });
    const lines = sql.trim().split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^UPDATE walls SET zone_json = '\[\[1,1\],\[5,1\],\[5,5\]\]' WHERE source_id = '4500'/);
    expect(lines[1]).toMatch(/^UPDATE walls SET zone_json = NULL WHERE source_id = '4501'/);
  });
});
