/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), '../migrations');

/** A fresh in-memory database with every migration applied. */
export function migratedDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
    db.exec(readFileSync(join(migrationsDir, f), 'utf8').replaceAll('--> statement-breakpoint', ''));
  }
  return db;
}

type Args = unknown[];
// D1 binds booleans as integers; node:sqlite rejects them.
const norm = (args: Args) => args.map((a) => (typeof a === 'boolean' ? (a ? 1 : 0) : a)) as [];

/** The D1 API surface Drizzle's d1 driver and the raw-SQL routes use, backed by node:sqlite. */
export function d1(db: DatabaseSync): D1Database {
  const stmt = (sql: string, args: Args = []) => {
    const s = {
      bind: (...a: Args) => stmt(sql, a),
      all: async () => ({ results: db.prepare(sql).all(...norm(args)), success: true, meta: {} }),
      first: async (col?: string) => {
        const row = (db.prepare(sql).get(...norm(args)) ?? null) as Record<string, unknown> | null;
        return col ? (row?.[col] ?? null) : row;
      },
      run: async () => {
        const r = db.prepare(sql).run(...norm(args));
        return { success: true, results: [], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
      },
      /** What `batch()` returns per statement: rows plus, like D1, the rows a write changed. */
      batched: async () => {
        const results = db.prepare(sql).all(...norm(args));
        const changes = /^\s*select\b/i.test(sql) ? 0 : Number((db.prepare('SELECT changes() AS n').get() as { n: number }).n);
        return { results, success: true, meta: { changes } };
      },
      raw: async () => {
        const p = db.prepare(sql);
        p.setReturnArrays(true);
        return p.all(...norm(args));
      },
    };
    return s;
  };
  let queue: Promise<unknown> = Promise.resolve();
  return {
    prepare: (sql: string) => stmt(sql),
    // Like D1, a batch is one transaction: any failing statement rolls the whole batch back.
    // Batches run one at a time, as D1 does, so two in flight never nest a transaction.
    batch: (stmts: { batched: () => Promise<unknown> }[]) => {
      const run = queue.then(async () => {
        const out = [];
        db.exec('BEGIN');
        try {
          for (const s of stmts) out.push(await s.batched());
          db.exec('COMMIT');
        } catch (e) {
          db.exec('ROLLBACK');
          throw e;
        }
        return out;
      });
      queue = run.catch(() => undefined);
      return run;
    },
  } as unknown as D1Database;
}
