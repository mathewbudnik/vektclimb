import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { migratedDb } from './d1';

describe("the gym room's 15-minute hold reads (be-data-5)", () => {
  it('find holds coming due through an index, not by walking every ascent the gym has had', () => {
    const db = migratedDb();
    const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../src/gym-room.ts'), 'utf8');
    const reads = [...src.matchAll(/`(SELECT[^`]*FROM ascents\s+WHERE gym_id = \?[^`]*hold_until > \?[^`]*)`/g)].map((m) => m[1]!);
    expect(reads).toHaveLength(2);
    for (const sql of reads) {
      const plan = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all('sst', 0, 1) as { detail: string }[];
      expect(plan.map((p) => p.detail).join('\n')).toMatch(/SEARCH ascents USING INDEX ascents_hold_idx \(gym_id=\? AND hold_until>\? AND hold_until<\?\)/);
    }
  });
});

describe("the gym room's live-set ascent read (be-perf-7)", () => {
  it("starts from the gym's live sets, not from every ascent the gym has had", () => {
    const db = migratedDb();
    const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../src/gym-room.ts'), 'utf8');
    const sql = /`(SELECT a\.id, a\.user_id[^`]*FROM walls w CROSS JOIN sets s[^`]*)`/.exec(src)?.[1];
    expect(sql).toBeDefined();
    const plan = (db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all('sst', 1) as { detail: string }[]).map((p) => p.detail).join('\n');
    expect(plan).toMatch(/SEARCH s USING INDEX sets_wall_idx/);
    expect(plan).toMatch(/SEARCH a USING INDEX ascents_gym_set_idx \(gym_id=\? AND set_id=\?\)/);
  });
});
