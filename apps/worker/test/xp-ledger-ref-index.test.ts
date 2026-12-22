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
});
