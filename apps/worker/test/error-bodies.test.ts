// api-contract-11: an uncaught throw and an unknown /api path answer JSON like every other refusal.
import { describe, expect, it, vi } from 'vitest';
import { app, type Env } from '../src/index';
import { d1, migratedDb } from './d1';

const WEB = 'http://localhost';
const env = (DB: D1Database = d1(migratedDb())) =>
  ({ DB, ENVIRONMENT: 'preview', KAYA_IMPORT_ENABLED: 'false', BETTER_AUTH_SECRET: 's'.repeat(64) }) as Env;

describe('error bodies', () => {
  it('an unknown /api path is a JSON not_found', async () => {
    const res = await app.request(`${WEB}/api/no-such-thing`, {}, env());
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_found' });
  });

  it('a database throw inside a handler is a JSON server_error that says nothing of the cause', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const down = { prepare: () => { throw new Error('D1_ERROR: secret detail'); } } as unknown as D1Database;
    const res = await app.request(`${WEB}/api/gyms/sst`, {}, env(down));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'server_error' });
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    err.mockRestore();
  });

  it('a sign-in refusal keeps its own answer', async () => {
    const res = await app.request(`${WEB}/api/me`, {}, env());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'unauthorized' });
  });
});
