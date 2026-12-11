// S7: lists, benchmarks, circuits and saves (worker). The Review Focus world is in spray-lists-helpers.ts.
import { describe, expect, it } from 'vitest';
import { migratedDb } from './d1';

describe('migration 0078', () => {
  const list = (db: ReturnType<typeof migratedDb>, id: string, kind: string, wall: string, deletedAt: number | null = null) =>
    db
      .prepare(
        `insert into spray_lists (id, gym_id, wall_id, kind, owner_id, created_by_staff, name, created_at, updated_at, deleted_at)
         values (?, 'g', ?, ?, null, null, 'n', 1, 1, ?)`,
      )
      .run(id, wall, kind, deletedAt);
  it('allows one live benchmarks list per wall, and another after a soft delete', () => {
    const db = migratedDb();
    list(db, 'b1', 'benchmarks', 'w1');
    expect(() => list(db, 'b2', 'benchmarks', 'w1')).toThrow(/UNIQUE/i);
    list(db, 'b3', 'benchmarks', 'w2');
    list(db, 'o1', 'official', 'w1');
    list(db, 'o2', 'official', 'w1');
    db.prepare('update spray_lists set deleted_at = 5 where id = ?').run('b1');
    list(db, 'b4', 'benchmarks', 'w1');
    expect(() => list(db, 'b5', 'benchmarks', 'w1')).toThrow(/UNIQUE/i);
    list(db, 'b6', 'benchmarks', 'w1', 7);
  });
  it('refuses a public flag other than 0 or 1 and keeps one row per list and problem', () => {
    const db = migratedDb();
    expect(() => db.prepare(`insert into spray_lists (id, gym_id, wall_id, kind, name, is_public, created_at, updated_at) values ('x','g','w','personal','n',2,1,1)`).run()).toThrow();
    db.prepare('insert into spray_list_items (list_id, problem_id, position, added_at) values (?, ?, 1, 1)').run('l', 'p');
    expect(() => db.prepare('insert into spray_list_items (list_id, problem_id, position, added_at) values (?, ?, 2, 1)').run('l', 'p')).toThrow(/UNIQUE/i);
    db.prepare('insert into spray_bookmarks (user_id, problem_id, created_at) values (?, ?, 1)').run('u', 'p');
    expect(() => db.prepare('insert into spray_bookmarks (user_id, problem_id, created_at) values (?, ?, 2)').run('u', 'p')).toThrow(/UNIQUE/i);
  });
});
