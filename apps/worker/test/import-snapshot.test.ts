/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '@vekt/engine';
import { buildIsoWall, regionsFromGeometry } from '@vekt/geometry';
import { GYMS } from '@vekt/shared';
import { GYM_META, buildSeedSql, spatialOrder, validFloorLines, validParts, validZone, type Snapshot } from '../src/db/snapshot';
import mini from './fixtures/mini-snapshot.json';

const snap = mini as unknown as Snapshot;
const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), '../migrations');

function freshDb() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
    db.exec(readFileSync(join(migrationsDir, f), 'utf8').replaceAll('--> statement-breakpoint', ''));
  }
  return db;
}

// D1 runs a --file import as one transaction; mirror that here (rollback on error).
const seed = (db: DatabaseSync, sql: string) => {
  db.exec('BEGIN;');
  try {
    db.exec(sql);
    db.exec('COMMIT;');
  } catch (e) {
    db.exec('ROLLBACK;');
    throw e;
  }
};

type Row = Record<string, unknown>;
const all = (db: DatabaseSync, q: string) => db.prepare(q).all() as Row[];

describe('buildSeedSql (2-wall fixture)', () => {
  const sql = buildSeedSql(snap);

  it('trims wall names, in the walls and in the area names built from them', () => {
    const padded = buildSeedSql({ ...snap, walls: snap.walls.map((w) => ({ ...w, name: `${w.name} ` })) });
    const db = freshDb();
    seed(db, padded);
    expect(all(db, 'select name from walls order by name').map((r) => r.name)).toEqual(['Zone 13', 'Zone 14']);
    expect(all(db, 'select name from regions').every((r) => !/\s$|\s\s/.test(String(r.name)))).toBe(true);
  });

  const db = freshDb();
  seed(db, sql);

  it('inserts the SST gym with timezone, location, hours and DEFAULT_CONFIG', () => {
    const [g] = all(db, 'select * from gyms');
    expect(g).toMatchObject({ slug: 'sst', source_slug: 'momentumsilverstreet', timezone: 'America/Chicago' });
    expect(typeof g!.lat).toBe('number');
    expect(typeof g!.lng).toBe('number');
    expect(JSON.parse(g!.config_json as string)).toEqual(DEFAULT_CONFIG);
    expect(Object.keys(JSON.parse(g!.open_hours_json as string))).toHaveLength(7);
  });

  it('inserts 2 walls with polyline_json, label_at_json and iso_geometry_json', () => {
    const walls = all(db, 'select * from walls order by display_order');
    expect(walls.map((w) => w.name)).toEqual(['Zone 13', 'Zone 14']);
    for (const w of walls) {
      const src = snap.walls.find((s) => s.sourceId === w.source_id)!;
      expect(JSON.parse(w.polyline_json as string)).toEqual(src.polyline);
      expect(JSON.parse(w.label_at_json as string)).toEqual(src.labelAt);
      const climbs = all(db, `select pin_x, pin_y from climbs c join sets s on s.id = c.set_id
        where s.wall_id = '${w.id}' order by spatial_index`);
      const pins = climbs.map((c) => [c.pin_x, c.pin_y] as [number, number]);
      expect(JSON.parse(w.iso_geometry_json as string)).toEqual(buildIsoWall(src.polyline, pins, { height: 40 }));
    }
  });

  it('inserts every climb with a 0-based spatial_index per wall', () => {
    expect(all(db, 'select count(*) n from climbs')[0]!.n).toBe(22);
    for (const [wallId, n] of [['sst-w4500', 8], ['sst-w4501', 14]] as const) {
      const idx = all(db, `select spatial_index i from climbs c join sets s on s.id = c.set_id
        where s.wall_id = '${wallId}' order by i`).map((r) => r.i);
      expect(idx).toEqual([...Array(n).keys()]);
    }
  });

  it('parses grades: setter grade, else consensus, else NULL; label kept as-is', () => {
    const byId = (id: string) => all(db, `select * from climbs where source_id = '${id}'`)[0]!;
    expect(byId('2240201')).toMatchObject({ grade_label: 'V3', grade_numeric: 3, grade_source: 'setter' });
    expect(byId('2234289')).toMatchObject({ grade_label: 'V?', grade_numeric: 5, grade_source: 'consensus' });
    expect(byId('2234295')).toMatchObject({ grade_label: 'V?', grade_numeric: null, grade_source: null });
    expect(byId('2234288')).toMatchObject({ hold_color: snap.climbs[0]!.holdColor, kaya_ascent_total: snap.climbs[0]!.ascentCount });
  });

  it('stores a missing ascentCount as NULL', () => {
    const [first, ...rest] = snap.climbs;
    const { ascentCount: _omit, ...noCount } = first!;
    const db3 = freshDb();
    seed(db3, buildSeedSql({ ...snap, climbs: [noCount as Snapshot['climbs'][number], ...rest] }));
    expect(all(db3, `select kaya_ascent_total from climbs where source_id = '${first!.sourceId}'`)[0]).toEqual({
      kaya_ascent_total: null,
    });
  });

  it('creates one turf set per wall from the wall set date and its wallSetId', () => {
    const sets = all(db, 'select * from sets order by wall_id');
    expect(sets).toHaveLength(2);
    expect(sets[0]).toMatchObject({
      wall_id: 'sst-w4500',
      status: 'turf',
      source_set_id: '71296',
      started_at: Date.parse(snap.walls[0]!.setDate),
      source_set_date: Date.parse(snap.walls[0]!.setDate),
      ended_at: null,
    });
    expect(sets.every((s) => s.status === 'turf')).toBe(true);
  });

  it('stores regions from regionsFromGeometry and links walls to them', () => {
    const expected = regionsFromGeometry(
      snap.walls.map((w) => ({ id: `sst-w${w.sourceId}`, polyline: w.polyline })),
      DEFAULT_CONFIG.regionThresholdPx,
    );
    const regions = all(db, 'select * from regions order by id');
    expect(regions.map((r) => JSON.parse(r.wall_ids_json as string))).toEqual(expected);
    for (const w of all(db, 'select id, region_id from walls')) {
      const r = regions.find((r) => r.id === w.region_id)!;
      expect(JSON.parse(r.wall_ids_json as string)).toContain(w.id);
    }
  });

  it('is re-runnable before play starts and never touches players', () => {
    const db2 = freshDb();
    seed(db2, sql);
    db2.exec(`insert into players (id, display_name) values ('u1', 'Ada');`);
    seed(db2, sql);
    expect(all(db2, 'select count(*) n from climbs')[0]!.n).toBe(22);
    expect(all(db2, 'select count(*) n from walls')[0]!.n).toBe(2);
    expect(all(db2, 'select count(*) n from gyms')[0]!.n).toBe(1);
    expect(all(db2, 'select count(*) n from players')[0]!.n).toBe(1);
  });

  it('is seed-only: with an ascent present it aborts, says why, and changes nothing', () => {
    const db2 = freshDb();
    seed(db2, sql);
    db2.exec(`insert into players (id, display_name) values ('u1', 'Ada');
      insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send,
        logged_at, effective_at, geo_status, counts_for_territory)
      values ('a1', 'c1', 'u1', 'sst-c2240201', 'sst-s71296', 'sst-w4500', 'sst', 'vekt', 'CORE', 1, 1, 'verified', 1);`);
    const renamed = buildSeedSql({ ...snap, walls: snap.walls.map((w) => ({ ...w, name: `${w.name}!` })) });
    expect(() => seed(db2, renamed)).toThrow(/seed_only_no_ascents/);
    expect(all(db2, 'select name from walls order by name').map((r) => r.name)).toEqual(['Zone 13', 'Zone 14']);
    expect(all(db2, 'select count(*) n from climbs')[0]!.n).toBe(22);
    expect(all(db2, 'select count(*) n from ascents')[0]!.n).toBe(1);
    expect(all(db2, 'select count(*) n from seed_guard')[0]!.n).toBe(0);
  });

  it('maps stripped climbs to removed_at = capturedAt', () => {
    const db3 = freshDb();
    seed(db3, buildSeedSql({ ...snap, climbs: snap.climbs.map((c, i) => ({ ...c, stripped: i === 0 })) }));
    expect(all(db3, `select removed_at from climbs where source_id = '${snap.climbs[0]!.sourceId}'`)[0]).toEqual({
      removed_at: Date.parse(snap.gym.capturedAt),
    });
    expect(all(db3, 'select count(*) n from climbs where removed_at is null')[0]!.n).toBe(21);
  });
});

describe('schema guards', () => {
  const db = freshDb();
  seed(db, buildSeedSql(snap));
  db.exec(`insert into players (id, display_name) values ('u1', 'Ada');
    insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send,
      logged_at, effective_at, geo_status, counts_for_territory)
    values ('a1', 'c1', 'u1', 'sst-c2240201', 'sst-s71296', 'sst-w4500', 'sst', 'vekt', 'CORE', 1, 1, 'verified', 1);
    insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('x1', 'u1', 'sst', 10, 'send', 'a1', 1);
    insert into bank_events (id, set_id, tier, user_id, xp, share, created_at) values ('b1', 'sst-s71296', 'CORE', 'u1', 70, 'pool70', 1);`);

  it('xp_ledger and bank_events reject UPDATE and DELETE', () => {
    expect(() => db.exec(`delete from xp_ledger where id = 'x1'`)).toThrow(/append-only/);
    expect(() => db.exec(`update xp_ledger set xp = 99`)).toThrow(/append-only/);
    expect(() => db.exec(`delete from bank_events`)).toThrow(/append-only/);
    expect(() => db.exec(`update bank_events set xp = 99`)).toThrow(/append-only/);
    expect(all(db, 'select xp from xp_ledger')).toEqual([{ xp: 10 }]);
  });

  it('ascents reject DELETE but allow clearing hold_until', () => {
    expect(() => db.exec(`delete from ascents`)).toThrow(/append-only/);
    db.exec(`update ascents set hold_until = null where id = 'a1'`);
    expect(all(db, 'select count(*) n from ascents')[0]!.n).toBe(1);
  });

  it('reactions.kind is limited to the fixed set', () => {
    db.exec(`insert into reactions (id, user_id, target_type, target_id, kind, created_at) values ('r1', 'u1', 'ascent', 'a1', 'BURL', 1)`);
    expect(() =>
      db.exec(`insert into reactions (id, user_id, target_type, target_id, kind, created_at) values ('r2', 'u1', 'ascent', 'a1', 'LOL', 1)`),
    ).toThrow(/reactions_kind_check/);
  });

  it('created_at defaults are integers', () => {
    expect(all(db, `select typeof(created_at) t from players`)).toEqual([{ t: 'integer' }]);
  });
});

describe('spatialOrder', () => {
  // A thin closed outline (out along y=0, back along y=4), like Plastic walls.
  const loop: [number, number][] = [[0, 0], [100, 0], [100, 4], [0, 4], [0, 0]];
  const pins: [number, number][] = [[80, 2], [10, 2], [50, 3]];

  it('ranks pins by distance along the wall, left to right', () => {
    expect(spatialOrder(loop, pins)).toEqual([2, 0, 1]);
  });

  it('gives the same left-to-right order when the outline starts at the right end', () => {
    const fromRight: [number, number][] = [[100, 4], [0, 4], [0, 0], [100, 0], [100, 4]];
    expect(spatialOrder(fromRight, pins)).toEqual([2, 0, 1]);
  });

  it('walks all the way round a fat closed outline (a free-standing boulder)', () => {
    const block: [number, number][] = [[0, 0], [50, 0], [50, 50], [0, 50], [0, 0]];
    const around: [number, number][] = [[2, 40], [45, 2], [48, 30], [10, 48]];
    expect(spatialOrder(block, around)).toEqual([3, 0, 1, 2]);
  });

  it('works on an open polyline', () => {
    expect(spatialOrder([[100, 0], [0, 0]], pins)).toEqual([2, 0, 1]);
  });
});

describe('wall zones', () => {
  it('stores zone_json when the snapshot wall has a zone', () => {
    const withZone = structuredClone(snap);
    withZone.walls[0]!.zone = [[1, 1], [5, 1], [5, 5]];
    const db = freshDb();
    seed(db, buildSeedSql(withZone));
    const rows = all(db, 'select source_id, zone_json from walls');
    const z = rows.find((r) => r.source_id === withZone.walls[0]!.sourceId);
    expect(z!.zone_json).toBe('[[1,1],[5,1],[5,5]]');
    expect(rows.filter((r) => r !== z).every((r) => r.zone_json === null)).toBe(true);
  });

  it('throws naming the wall when a snapshot zone is invalid', () => {
    const bad = structuredClone(snap);
    bad.walls[0]!.zone = [[0, 0], [1, 0]];
    expect(() => buildSeedSql(bad)).toThrow(bad.walls[0]!.name);
  });

  it('validZone accepts only 3+ finite pairs', () => {
    expect(validZone([[0, 0], [1, 0]])).toBeNull();
    expect(validZone([[0, 0], [1, 0], [Number.NaN, 1]])).toBeNull();
    expect(validZone('x')).toBeNull();
    const tri = [[0, 0], [1, 0], [1, 1]];
    expect(validZone(tri)).toEqual(tri);
  });
});

describe('floor lines and wall parts', () => {
  const lines: [number, number][][] = [[[0, 0], [5, 5]], [[1, 1], [2, 2], [3, 1]]];
  it('import writes floor_lines_json when the snapshot has a floor file', () => {
    const withFloor = structuredClone(snap);
    withFloor.floorLines = lines;
    const db = freshDb();
    seed(db, buildSeedSql(withFloor));
    expect(all(db, 'select floor_lines_json from gyms')[0]!.floor_lines_json).toBe(JSON.stringify(lines));
    const none = freshDb();
    seed(none, buildSeedSql(snap));
    expect(all(none, 'select floor_lines_json from gyms')[0]!.floor_lines_json).toBeNull();
  });

  it('stores parts_json for a wall and throws naming it when parts are invalid', () => {
    const w = structuredClone(snap);
    w.walls[0]!.parts = [{ kind: 'block', poly: [[0, 0], [1, 0], [1, 1]] }, { kind: 'rib', line: [[0, 0], [3, 3]] }];
    const db = freshDb();
    seed(db, buildSeedSql(w));
    const rows = all(db, 'select source_id, parts_json from walls');
    expect(rows.find((r) => r.source_id === w.walls[0]!.sourceId)!.parts_json).toBe(JSON.stringify(w.walls[0]!.parts));
    const bad = structuredClone(snap);
    bad.walls[0]!.parts = [{ kind: 'block', poly: [[0, 0], [1, 0]] }];
    expect(() => buildSeedSql(bad)).toThrow(bad.walls[0]!.name);
    const badFloor = structuredClone(snap);
    badFloor.floorLines = [[[0, 0]]];
    expect(() => buildSeedSql(badFloor)).toThrow(/floor/);
  });

  it('validParts and validFloorLines reject malformed shapes', () => {
    expect(validParts([{ kind: 'rib', line: [[0, 0], [1, 1]] }])).not.toBeNull();
    expect(validParts([{ kind: 'rib', line: [[0, 0]] }])).toBeNull();
    expect(validParts([{ kind: 'wat', line: [[0, 0], [1, 1]] }])).toBeNull();
    expect(validParts('x')).toBeNull();
    expect(validFloorLines([[[0, 0], [1, 1]]])).not.toBeNull();
    expect(validFloorLines([[[0, 0]]])).toBeNull();
    expect(validFloorLines({})).toBeNull();
  });
});

describe('multi-gym seed', () => {
  const memorial: Snapshot = {
    ...snap,
    gym: { ...snap.gym, slug: 'memorial', sourceSlug: 'momentummemorialcity', name: 'Momentum Memorial City' },
    walls: snap.walls.map((w, i) => ({ ...w, sourceId: String(9001 + i), name: 'Zone 1' })),
    climbs: [],
  };

  it('memorial seed leaves sst walls alone', () => {
    const sql = buildSeedSql(memorial);
    const deletes = sql.split('\n').filter((line) => line.startsWith('DELETE FROM') && !line.startsWith('DELETE FROM seed_guard'));
    expect(deletes.length).toBeGreaterThan(0);
    for (const line of deletes) expect(line).toContain("slug = 'memorial'");

    const db = freshDb();
    seed(db, buildSeedSql(snap));
    seed(db, sql);
    expect(all(db, 'select count(*) n from gyms')[0]!.n).toBe(2);
    expect(all(db, "select count(*) n from walls where gym_id = 'sst'")[0]!.n).toBe(2);
    expect(all(db, "select id from walls where gym_id = 'memorial' order by id").map((r) => r.id)).toEqual([
      'memorial-w9001',
      'memorial-w9002',
    ]);
  });

  it('gym meta matches registry', () => {
    for (const gym of GYMS) {
      expect(GYM_META[gym.slug]!.lat).toBe(gym.lat);
      expect(GYM_META[gym.slug]!.lng).toBe(gym.lng);
    }
  });

  it('memorial hours', () => {
    expect(GYM_META.memorial!.openHours.sat).toEqual(['08:00', '22:00']);
  });
});
