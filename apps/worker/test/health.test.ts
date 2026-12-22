import { describe, expect, it } from 'vitest';
import { app, type Env } from '../src/index';
import { d1, migratedDb } from './d1';

describe('GET /api/health', () => {
  it('returns ok and a version string', async () => {
    const res = await app.request('/api/health', {}, { DB: d1(migratedDb()) } as Env);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; version: string };
    expect(body.ok).toBe(true);
    expect(typeof body.version).toBe('string');
  });

  it('says which commit is live and the newest migration applied (native-ready-8)', async () => {
    const db = migratedDb();
    db.exec(`CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TEXT)`);
    db.exec(`INSERT INTO d1_migrations (name) VALUES ('0084_try_requests.sql'), ('0085_ascents_hold_idx.sql')`);
    const res = await app.request('/api/health', {}, { DB: d1(db), GIT_SHA: 'abc1234' } as Env);
    expect(await res.json()).toMatchObject({ ok: true, commit: 'abc1234', migration: '0085_ascents_hold_idx.sql' });
  });

  it('answers 503 when the database cannot be reached (native-ready-8)', async () => {
    const down = { prepare: () => { throw new Error('D1 unavailable'); } } as unknown as D1Database;
    const res = await app.request('/api/health', {}, { DB: down } as Env);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false });
  });
});
