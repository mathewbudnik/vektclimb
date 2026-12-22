import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import { nativeCors } from '../src/auth';
import { app, type Env } from '../src/index';
import { d1, migratedDb } from './d1';

const KEY = 'a'.repeat(32);
const WEB = 'http://localhost';
const NATIVE = 'capacitor://localhost';
const ANDROID = 'https://localhost';
let db: DatabaseSync;
let env: Env;
let ipSeq = 0;

beforeEach(() => {
  db = migratedDb();
  env = {
    DB: d1(db),
    ENVIRONMENT: 'preview',
    KAYA_IMPORT_ENABLED: 'false',
    BETTER_AUTH_SECRET: 's'.repeat(64),
    PREVIEW_LOGIN_KEY: KEY,
  } as Env;
});

const send = (method: string, path: string, headers: Record<string, string> = {}, body?: unknown) =>
  app.request(
    `${WEB}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', 'cf-connecting-ip': `10.1.0.${++ipSeq}`, ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  );

describe('CORS for the native app', () => {
  it('answers the preflight for capacitor://localhost', async () => {
    const res = await send('OPTIONS', '/api/log', { origin: NATIVE, 'access-control-request-method': 'POST' });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe(NATIVE);
    expect(res.headers.get('access-control-allow-methods')).toBe('GET, POST, PUT, PATCH, DELETE, OPTIONS');
    expect(res.headers.get('access-control-allow-headers')).toContain('authorization');
    expect(res.headers.get('vary')).toContain('Origin');
  });

  it('exposes set-auth-token on a real response', async () => {
    const res = await send('GET', '/api/health', { origin: NATIVE });
    expect(res.headers.get('access-control-allow-origin')).toBe(NATIVE);
    expect(res.headers.get('access-control-expose-headers')).toContain('set-auth-token');
  });

  it('gives other origins nothing', async () => {
    for (const origin of ['https://evil.example', 'capacitor://localhost.evil.example']) {
      const res = await send('OPTIONS', '/api/log', { origin });
      expect(res.headers.get('access-control-allow-origin')).toBeNull();
      const get = await send('GET', '/api/health', { origin });
      expect(get.headers.get('access-control-allow-origin')).toBeNull();
      expect(get.headers.get('access-control-expose-headers')).toBeNull();
    }
  });

  it('same-origin web request has no CORS headers and still passes originCheck', async () => {
    const res = await send('POST', '/api/auth/preview', { origin: WEB }, { key: 'b'.repeat(32), name: 'Test Climber' });
    expect(res.status).toBe(403); // wrong key: got past originCheck into the handler
    expect(await res.json()).toEqual({ error: 'forbidden' });
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('a POST from capacitor://localhost passes originCheck', async () => {
    const res = await send('POST', '/api/auth/preview', { origin: NATIVE }, { key: 'b'.repeat(32), name: 'Test Climber' });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'forbidden' });
  });

  it('still refuses a POST from another origin', async () => {
    const res = await send('POST', '/api/auth/preview', { origin: 'https://evil.example' }, { key: KEY, name: 'Test Climber' });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'bad_origin' });
  });
});

describe("Apple's web sign-in return (sec-platform-9)", () => {
  const APPLE = 'https://appleid.apple.com';
  const formPost = (path: string) =>
    app.request(
      `${WEB}${path}`,
      { method: 'POST', headers: { origin: APPLE, 'content-type': 'application/x-www-form-urlencoded' }, body: 'code=c&state=s' },
      env,
    );

  it("Apple's cross-site form POST to the OAuth callback is let through to the auth library", async () => {
    const res = await formPost('/api/auth/callback/apple');
    expect(res.status).not.toBe(403);
    expect(res.headers.get('location')).toContain('/api/auth/callback/apple?');
  });

  it('every other cross-site POST is still refused', async () => {
    for (const path of ['/api/auth/callback/apple/x', '/api/auth/sign-out', '/api/log', '/api/callback/apple']) {
      const res = await formPost(path);
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: 'bad_origin' });
    }
  });
});

describe('CORS for the Android app (https://localhost)', () => {
  it('answers the preflight with its own origin', async () => {
    const res = await send('OPTIONS', '/api/log', { origin: ANDROID, 'access-control-request-method': 'POST' });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe(ANDROID);
    expect(res.headers.get('access-control-allow-headers')).toContain('authorization');
  });

  it('exposes set-auth-token on a real response', async () => {
    const res = await send('GET', '/api/health', { origin: ANDROID });
    expect(res.headers.get('access-control-allow-origin')).toBe(ANDROID);
    expect(res.headers.get('access-control-expose-headers')).toContain('set-auth-token');
  });

  it('gives look-alike origins nothing', async () => {
    for (const origin of ['http://localhost', 'https://localhost.evil.com', 'https://localhost:8443']) {
      const pre = await send('OPTIONS', '/api/log', { origin });
      expect(pre.headers.get('access-control-allow-origin')).toBeNull();
      const get = await send('GET', '/api/health', { origin });
      expect(get.headers.get('access-control-allow-origin')).toBeNull();
    }
  });

  it('a POST from https://localhost passes originCheck; a look-alike does not', async () => {
    const ok = await send('POST', '/api/auth/preview', { origin: ANDROID }, { key: 'b'.repeat(32), name: 'Test Climber' });
    expect(await ok.json()).toEqual({ error: 'forbidden' });
    const bad = await send('POST', '/api/auth/preview', { origin: 'https://localhost.evil.com' }, { key: KEY, name: 'Test Climber' });
    expect(await bad.json()).toEqual({ error: 'bad_origin' });
  });

  it('preview login from https://localhost returns a bearer token', async () => {
    const login = await send('POST', '/api/auth/preview', { origin: ANDROID }, { key: KEY, name: 'Test Climber' });
    expect(login.status).toBe(200);
    expect(login.headers.get('set-auth-token')).toBeTruthy();
  });
});

describe('CORS edge cases', () => {
  it('sets Vary: Origin on every response, even same-origin', async () => {
    const res = await send('GET', '/api/health');
    expect(res.headers.get('vary')).toContain('Origin');
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('preflight allows PATCH, for editing a send', async () => {
    const res = await send('OPTIONS', '/api/me/ascents/a1', { origin: NATIVE, 'access-control-request-method': 'PATCH' });
    expect(res.headers.get('access-control-allow-methods')).toContain('PATCH');
  });

  it('preflight is cacheable for 10 minutes', async () => {
    const res = await send('OPTIONS', '/api/log', { origin: NATIVE });
    expect(res.headers.get('access-control-max-age')).toBe('600');
  });

  it('leaves a WebSocket upgrade untouched, even when the response headers are frozen', async () => {
    const t = new Hono();
    t.use('*', nativeCors as never);
    t.get('/live', () => {
      const res = new Response(null, { status: 200 });
      const boom = () => { throw new TypeError('immutable'); };
      Object.defineProperty(res.headers, 'set', { value: boom });
      Object.defineProperty(res.headers, 'append', { value: boom });
      return res;
    });
    const res = await t.request('http://localhost/live', { headers: { origin: NATIVE, upgrade: 'websocket' } });
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(res.headers.get('vary')).toBeNull();
  });
});

describe('bearer token', () => {
  it('preview login returns set-auth-token, and it alone authenticates /api/me', async () => {
    const login = await send('POST', '/api/auth/preview', { origin: NATIVE }, { key: KEY, name: 'Test Climber' });
    expect(login.status).toBe(200);
    const token = login.headers.get('set-auth-token');
    expect(token).toBeTruthy();
    const me = await send('GET', '/api/me', { origin: NATIVE, authorization: `Bearer ${token}` });
    expect(me.status).toBe(200);
  });

  it('a bad bearer token is 401', async () => {
    const me = await send('GET', '/api/me', { origin: NATIVE, authorization: 'Bearer forged.sig' });
    expect(me.status).toBe(401);
  });
});
