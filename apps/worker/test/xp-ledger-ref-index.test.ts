import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { migratedDb } from './d1';

describe('xp_ledger ref_id lookups', () => {
  it('use an index instead of scanning the whole ledger', () => {
    const db = migratedDb();
    const plan = db
      .prepare(`EXPLAIN QUERY PLAN SELECT sum(xp) FROM xp_ledger WHERE kind IN ('send', 'capture', 'capture_wall') AND ref_id = ?`)
      .all('a1') as { detail: string }[];
    expect(plan.map((p) => p.detail).join('\n')).toMatch(/USING INDEX xp_ledger_ref_idx/);
  });

  it("the map's bounty ledger read looks rows up by this week's bounty ids, not by the gym's whole ledger (be-perf-1)", () => {
    const db = migratedDb();
    const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../src/routes/gym.ts'), 'utf8');
    const sql = /`(SELECT id, ref_id, user_id FROM xp_ledger[\s\S]*?)`/.exec(src)![1]!;
    const plan = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all('sst', 'u1', 0) as { detail: string }[];
    const details = plan.map((p) => p.detail).join('\n');
    expect(details).toMatch(/SEARCH xp_ledger USING INDEX xp_ledger_ref_idx/);
    expect(details).not.toMatch(/xp_ledger_gym_time_idx/);
  });
});
