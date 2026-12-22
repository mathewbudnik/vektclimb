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
    // D36: logged with the method and the route's pattern, never the ids or query in the real path.
    expect(err).toHaveBeenCalledTimes(1);
    expect(err.mock.calls[0]?.[0]).toBe('unhandled error on GET /api/gyms/:slug');
    err.mockRestore();
  });

  it('logs the route that threw, not a later catch-all that also matches (D36)', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const down = { prepare: () => { throw new Error('D1_ERROR'); } } as unknown as D1Database;
    const res = await app.request(`${WEB}/api/auth/preview`, {
      method: 'POST',
      headers: { origin: WEB, 'content-type': 'application/json', 'cf-connecting-ip': '1.2.3.4' },
      body: JSON.stringify({ key: 'k'.repeat(32), name: 'Test Climber' }),
    }, { ...env(down), PREVIEW_LOGIN_KEY: 'k'.repeat(32) });
    expect(res.status).toBe(500);
    expect(err.mock.calls[0]?.[0]).toBe('unhandled error on POST /api/auth/preview');
    err.mockRestore();
  });

  it('a sign-in refusal keeps its own answer', async () => {
    const res = await app.request(`${WEB}/api/me`, {}, env());
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'unauthorized' });
  });
});
