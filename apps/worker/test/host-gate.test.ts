// D39: live answers /api only on its own address. The workers.dev and preview addresses skip the zone's rules, so
// in production any other host gets a 404 there; pages still load (index.html forwards the old address). Staging
// (its only address is workers.dev) and local runs are untouched.
import { describe, expect, it } from 'vitest';
import { app, type Env } from '../src/index';
import { d1, migratedDb } from './d1';

const base = (over: Partial<Env> = {}) =>
  ({ DB: d1(migratedDb()), KAYA_IMPORT_ENABLED: 'false', BETTER_AUTH_SECRET: 's'.repeat(64), ...over }) as Env;
const live = (over: Partial<Env> = {}) => base({ ENVIRONMENT: 'production', AUTH_URL: 'https://vektclimb.com', ...over });

describe('production /api host gate', () => {
  it('serves the live address', async () => {
    const res = await app.request('https://vektclimb.com/api/health', {}, live());
    expect(res.status).toBe(200);
  });

  it('refuses the workers.dev address', async () => {
    const res = await app.request('https://vektclimb.dailylab.workers.dev/api/health', {}, live());
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_found' });
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('refuses a version preview address', async () => {
    const res = await app.request('https://abc123-vektclimb.dailylab.workers.dev/api/health', {}, live());
    expect(res.status).toBe(404);
  });

  it('refuses sign-in on another host', async () => {
    expect((await app.request('https://vektclimb.com/api/auth/providers', {}, live())).status).toBe(200);
    const res = await app.request('https://vektclimb.dailylab.workers.dev/api/auth/providers', {}, live());
    expect(res.status).toBe(404);
  });

  it('refuses www too: index.html forwards its pages to vektclimb.com', async () => {
    const res = await app.request('https://www.vektclimb.com/api/health', {}, live());
    expect(res.status).toBe(404);
  });

  it('lets the phone app through (native origin, bearer token, preflight)', async () => {
    const pre = await app.request('https://vektclimb.com/api/me', {
      method: 'OPTIONS',
      headers: { origin: 'capacitor://localhost', 'access-control-request-method': 'GET' },
    }, live());
    expect(pre.status).toBe(204);
    expect(pre.headers.get('access-control-allow-origin')).toBe('capacitor://localhost');
    const res = await app.request('https://vektclimb.com/api/health', { headers: { origin: 'capacitor://localhost', authorization: 'Bearer t' } }, live());
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('capacitor://localhost');
  });

  it('leaves staging on its workers.dev address alone', async () => {
    const env = base({ ENVIRONMENT: 'staging', AUTH_URL: 'https://vektclimb-staging.dailylab.workers.dev' });
    expect((await app.request('https://vektclimb-staging.dailylab.workers.dev/api/health', {}, env)).status).toBe(200);
  });

  it('leaves development and preview alone, whatever the host', async () => {
    for (const ENVIRONMENT of ['development', 'preview']) {
      const env = base({ ENVIRONMENT, AUTH_URL: 'https://vektclimb.com' });
      expect((await app.request('http://localhost:8787/api/health', {}, env)).status).toBe(200);
    }
  });

  it('leaves a local wrangler dev alone even when ENVIRONMENT is still production', async () => {
    for (const host of ['localhost:8787', '127.0.0.1:8787', '[::1]:8787', 'vekt.localhost:5173']) {
      expect((await app.request(`http://${host}/api/health`, {}, live())).status).toBe(200);
    }
  });

  it('does nothing when AUTH_URL is unset', async () => {
    expect((await app.request('http://localhost/api/health', {}, base({ ENVIRONMENT: 'production' }))).status).toBe(200);
  });
});
