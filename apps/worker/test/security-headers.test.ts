// sec-routes-9: every /api answer carries nosniff, no-framing, HSTS and a referrer policy.
import { describe, expect, it } from 'vitest';
import { app, type Env } from '../src/index';
import { d1, migratedDb } from './d1';

const WEB = 'http://localhost';
const env = () =>
  ({ DB: d1(migratedDb()), ENVIRONMENT: 'preview', KAYA_IMPORT_ENABLED: 'false', BETTER_AUTH_SECRET: 's'.repeat(64) }) as Env;

function expectSecure(res: Response) {
  expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  expect(res.headers.get('x-frame-options')).toBe('DENY');
  expect(res.headers.get('content-security-policy')).toBe("frame-ancestors 'none'");
  expect(res.headers.get('strict-transport-security')).toBe('max-age=31536000');
  expect(res.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
}

describe('security headers on /api', () => {
  it('a JSON answer', async () => {
    const res = await app.request(`${WEB}/api/health`, {}, env());
    expect(res.status).toBe(200);
    expectSecure(res);
  });

  it('an auth route', async () => {
    const res = await app.request(`${WEB}/api/auth/providers`, {}, env());
    expect(res.status).toBe(200);
    expectSecure(res);
  });

  it('a refused cross-site write', async () => {
    const res = await app.request(`${WEB}/api/log`, { method: 'POST', headers: { origin: 'https://evil.example' } }, env());
    expect(res.status).toBe(403);
    expectSecure(res);
  });

  it('a native preflight', async () => {
    const res = await app.request(
      `${WEB}/api/log`,
      { method: 'OPTIONS', headers: { origin: 'capacitor://localhost', 'access-control-request-method': 'POST' } },
      env(),
    );
    expect(res.status).toBe(204);
    expectSecure(res);
  });
});
