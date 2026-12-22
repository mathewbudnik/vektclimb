// D36: the app reports its own crashes to POST /api/client-error, which writes one scrubbed line to Workers Logs
// and keeps nothing in D1.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app, type Env } from '../src/index';
import { CLIENT_ERROR_MAX_BYTES, CLIENT_ERRORS_PER_IP, resetClientErrorLimit } from '../src/routes/clientError';

const WEB = 'http://localhost';
const noDb = { prepare: () => { throw new Error('client-error must not touch D1'); } } as unknown as D1Database;
const env = { DB: noDb, ENVIRONMENT: 'preview', KAYA_IMPORT_ENABLED: 'false', BETTER_AUTH_SECRET: 's'.repeat(64) } as Env;

const post = (body: string, headers: Record<string, string> = {}) =>
  app.request(`${WEB}/api/client-error`, {
    method: 'POST',
    // sendBeacon sends text/plain, so the type is not relied on.
    headers: { origin: WEB, 'content-type': 'text/plain', 'cf-connecting-ip': '1.2.3.4', ...headers },
    body,
  }, env);

let err: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  resetClientErrorLimit();
  err = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => err.mockRestore());

describe('POST /api/client-error', () => {
  it('logs the report once and answers 204', async () => {
    const res = await post(JSON.stringify({ message: 'x is undefined', stack: 'at f (app.js:1:2)', route: '/map', build: 'abc123' }));
    expect(res.status).toBe(204);
    expect(err).toHaveBeenCalledTimes(1);
    expect(err.mock.calls[0][0]).toBe('client error');
    expect(JSON.parse(err.mock.calls[0][1] as string)).toEqual({ message: 'x is undefined', stack: 'at f (app.js:1:2)', route: '/map', build: 'abc123' });
  });

  it('works without sign-in and keeps only the four fields', async () => {
    const res = await post(JSON.stringify({ message: 'm', user: 'someone', headers: { authorization: 'Bearer abc' } }));
    expect(res.status).toBe(204);
    expect(JSON.parse(err.mock.calls[0][1] as string)).toEqual({ message: 'm', stack: '', route: '', build: '' });
  });

  it('never logs the Authorization or Cookie headers', async () => {
    await post(JSON.stringify({ message: 'm' }), { authorization: 'Bearer secret-token-value', cookie: 'session=secret-cookie' });
    const logged = JSON.stringify(err.mock.calls);
    expect(logged).not.toContain('secret-token-value');
    expect(logged).not.toContain('secret-cookie');
  });

  it('strips the query and hash from the route', async () => {
    await post(JSON.stringify({ message: 'm', route: '/climbs/abc?invite=xyz#top' }));
    expect(JSON.parse(err.mock.calls[0][1] as string).route).toBe('/climbs/abc');
  });

  it('scrubs emails and tokens', async () => {
    const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U';
    await post(JSON.stringify({
      message: 'failed for pat.smith@example.com with Bearer abcdef123456',
      stack: `token ${jwt} and session Xk29vQpL0aZ7mN3bR5tY8wE1uI4oP6sD2fG`,
    }));
    const logged = JSON.parse(err.mock.calls[0][1] as string);
    expect(logged.message).toBe('failed for [email] with Bearer [token]');
    expect(logged.stack).toBe('token [token] and session [token]');
  });

  it('caps each field', async () => {
    await post(JSON.stringify({ message: 'word '.repeat(120), stack: 'at f '.repeat(500), route: '/a'.repeat(150), build: 'b '.repeat(30) }));
    const logged = JSON.parse(err.mock.calls[0][1] as string);
    expect(logged.message).toHaveLength(500);
    expect(logged.stack).toHaveLength(2048);
    expect(logged.route).toHaveLength(200);
    expect(logged.build).toHaveLength(40);
  });

  it('refuses a body over the size cap without logging it', async () => {
    const res = await post(JSON.stringify({ message: 'm', stack: 's'.repeat(CLIENT_ERROR_MAX_BYTES) }));
    expect(res.status).toBe(413);
    expect(err).not.toHaveBeenCalled();
  });

  it('refuses a body that is not a JSON object', async () => {
    expect((await post('not json')).status).toBe(400);
    expect((await post('[1,2]')).status).toBe(400);
    expect(err).not.toHaveBeenCalled();
  });

  it('is rate limited per address', async () => {
    for (let i = 0; i < CLIENT_ERRORS_PER_IP; i++) expect((await post(JSON.stringify({ message: 'm' }))).status).toBe(204);
    const res = await post(JSON.stringify({ message: 'm' }));
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    // Another address still gets through.
    expect((await post(JSON.stringify({ message: 'm' }), { 'cf-connecting-ip': '5.6.7.8' })).status).toBe(204);
  });

  it('opens again after the window', async () => {
    vi.useFakeTimers();
    try {
      for (let i = 0; i < CLIENT_ERRORS_PER_IP; i++) await post(JSON.stringify({ message: 'm' }));
      expect((await post(JSON.stringify({ message: 'm' }))).status).toBe(429);
      vi.advanceTimersByTime(61_000);
      expect((await post(JSON.stringify({ message: 'm' }))).status).toBe(204);
    } finally {
      vi.useRealTimers();
    }
  });

  it('refuses a cross-site page like every other POST', async () => {
    const res = await post(JSON.stringify({ message: 'm' }), { origin: 'https://evil.example' });
    expect(res.status).toBe(403);
  });
});
