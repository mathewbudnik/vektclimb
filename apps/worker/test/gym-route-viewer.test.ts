// GET /api/gyms/:slug: who the viewer is. The phone apps send a bearer token and no cookie.
import { beforeEach, describe, expect, it } from 'vitest';
import { app } from '../src/index';
import { fixture, type Fixture } from './sets-fixture';

const NATIVE = 'capacitor://localhost';
let f: Fixture;
let ip = 0;

beforeEach(() => {
  f = fixture();
  const room = { getState: async () => ({ layers: [], asOf: Date.now(), version: 1 }) };
  (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
});

const send = (method: string, path: string, headers: Record<string, string>, body?: unknown) =>
  app.request(
    `http://localhost${path}`,
    {
      method,
      headers: { origin: NATIVE, 'content-type': 'application/json', 'cf-connecting-ip': `10.7.0.${++ip}`, ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    f.env,
  );

async function bearer(name: string, profile: boolean) {
  const login = await send('POST', '/api/auth/preview', {}, { key: 'a'.repeat(32), name });
  const authorization = `Bearer ${login.headers.get('set-auth-token')}`;
  if (profile) expect((await send('POST', '/api/me/profile', { authorization }, { displayName: name, birthYear: 1990 })).status).toBe(200);
  return { authorization, cookie: login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') };
}

describe('GET /api/gyms/:slug viewer', () => {
  it('a bearer token alone (the phone apps) reads as signed in: private, not the shared public copy', async () => {
    const { authorization } = await bearer('Mat', true);
    const res = await send('GET', '/api/gyms/sst', { authorization });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('private, no-store');
    expect(res.headers.get('vary')).toContain('Authorization');
  });

  it('an unfinished profile reads as signed out, as on the climb page, by token or by cookie', async () => {
    const { authorization, cookie } = await bearer('Nia', false);
    expect((await send('GET', '/api/gyms/sst', { authorization })).headers.get('cache-control')).toBe('public, max-age=60');
    expect((await send('GET', '/api/gyms/sst', { cookie })).headers.get('cache-control')).toBe('public, max-age=60');
  });
});
