// Terms agreement: GET /api/me termsAccepted, POST /api/me/profile acceptTerms, POST /api/me/terms.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TERMS_VERSION } from '@vekt/shared';
import { app } from '../src/index';
import { fixture, type Fixture } from './sets-fixture';

const NOW = Date.UTC(2026, 10, 28, 18);
const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.8.0.${++ip}`, ...(cookie ? { cookie } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    f.env,
  );

async function signIn(name: string) {
  const res = await call('POST', '/api/auth/preview', { key: 'a'.repeat(32), name });
  return res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
}
const accepted = async (cookie: string) =>
  ((await (await call('GET', '/api/me', undefined, cookie)).json()) as { termsAccepted: boolean }).termsAccepted;
const row = (name: string) =>
  f.db.prepare('select terms_version, terms_accepted_at from players where display_name = ?').get(name) as {
    terms_version: string | null;
    terms_accepted_at: number | null;
  };

describe('terms agreement', () => {
  it('a profile saved without acceptTerms has not agreed', async () => {
    const cookie = await signIn('Mat');
    await call('POST', '/api/me/profile', { displayName: 'Mat', birthYear: 1990 }, cookie);
    expect(await accepted(cookie)).toBe(false);
    expect(row('Mat')).toEqual({ terms_version: null, terms_accepted_at: null });
  });

  it('a profile saved with acceptTerms records the current version and time', async () => {
    const cookie = await signIn('Mat');
    const res = await call('POST', '/api/me/profile', { displayName: 'Mat', birthYear: 1990, acceptTerms: true }, cookie);
    expect(res.status).toBe(200);
    expect(await accepted(cookie)).toBe(true);
    expect(row('Mat')).toEqual({ terms_version: TERMS_VERSION, terms_accepted_at: NOW });
  });

  it('a later name change without acceptTerms keeps the agreement', async () => {
    const cookie = await signIn('Mat');
    await call('POST', '/api/me/profile', { displayName: 'Mat', birthYear: 1990, acceptTerms: true }, cookie);
    await call('POST', '/api/me/profile', { displayName: 'Matt', birthYear: 1990 }, cookie);
    expect(await accepted(cookie)).toBe(true);
  });

  it('POST /api/me/terms records agreement for an existing player', async () => {
    const cookie = await signIn('Mat');
    await call('POST', '/api/me/profile', { displayName: 'Mat', birthYear: 1990 }, cookie);
    const res = await call('POST', '/api/me/terms', { accept: true }, cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(await accepted(cookie)).toBe(true);
    expect(row('Mat')).toEqual({ terms_version: TERMS_VERSION, terms_accepted_at: NOW });
  });

  it('an agreement to an older version no longer counts', async () => {
    const cookie = await signIn('Mat');
    await call('POST', '/api/me/profile', { displayName: 'Mat', birthYear: 1990, acceptTerms: true }, cookie);
    f.db.exec(`update players set terms_version = '2000-01-01' where display_name = 'Mat'`);
    expect(await accepted(cookie)).toBe(false);
  });

  it('POST /api/me/terms refuses anything but accept: true', async () => {
    const cookie = await signIn('Mat');
    await call('POST', '/api/me/profile', { displayName: 'Mat', birthYear: 1990 }, cookie);
    for (const body of [{ accept: false }, {}, null]) {
      const res = await call('POST', '/api/me/terms', body, cookie);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid', field: 'accept' });
    }
  });

  it('the data export includes the agreement', async () => {
    const cookie = await signIn('Mat');
    await call('POST', '/api/me/profile', { displayName: 'Mat', birthYear: 1990, acceptTerms: true }, cookie);
    const body = (await (await call('GET', '/api/me/export', undefined, cookie)).json()) as { player: Record<string, unknown> };
    expect(body.player).toMatchObject({ termsVersion: TERMS_VERSION, termsAcceptedAt: NOW });
  });

  it('POST /api/me/terms needs a signed-in player', async () => {
    expect((await call('POST', '/api/me/terms', { accept: true })).status).toBe(401);
  });

  it('POST /api/me/terms refuses a deleted account', async () => {
    const cookie = await signIn('Mat');
    await call('POST', '/api/me/profile', { displayName: 'Mat', birthYear: 1990 }, cookie);
    f.db.exec(`update players set deleted_at = ${NOW} where display_name = 'Mat'`);
    expect((await call('POST', '/api/me/terms', { accept: true }, cookie)).status).toBe(403);
  });
});
