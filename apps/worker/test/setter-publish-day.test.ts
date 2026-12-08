// Round 4, track P: two statuses, publishing a whole day, and the forgotten climb that is kept back and published later.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import { setterFixture, type SetterFixture } from './setter-fixture';

let f: SetterFixture;

beforeEach(() => {
  f = setterFixture();
});

describe('migration 0055', () => {
  it('pending set statuses 2–4 become 1 and 6 becomes 5; past sets untouched', () => {
    const set = (id: string, wall: string, status: string) =>
      f.db.exec(`insert into setter_sets (id, gym_id, wall_id, name, set_date, status, created_at) values ('${id}', 'sst', '${wall}', 'x', 1, '${status}', 0)`);
    set('pend', 'w1', 'pending');
    set('cur', 'w2', 'current');
    set('old', 'w1', 'past');
    for (const s of ['pend', 'cur', 'old']) {
      for (let status = 1; status <= 7; status++) {
        f.db.exec(`insert into setter_climbs (id, set_id, wall_id, status, created_at, updated_at) values ('${s}${status}', '${s}', 'w1', ${status}, 0, 0)`);
      }
    }
    const sql = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../migrations/0055_setter_statuses.sql'), 'utf8');
    f.db.exec(sql.replaceAll('--> statement-breakpoint', ''));
    const statuses = (s: string) => (f.db.prepare('select status from setter_climbs where set_id = ? order by id').all(s) as { status: number }[]).map((r) => r.status);
    expect(statuses('pend')).toEqual([1, 1, 1, 1, 5, 5, 7]);
    expect(statuses('cur')).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(statuses('old')).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
});
