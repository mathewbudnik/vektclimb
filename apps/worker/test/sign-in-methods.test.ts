// Sign-in methods for the iOS app (spec 2026-12-06 §3): emailed code, the App Review login,
// Sign in with Apple (client secret, code exchange, revocation) and the providers report.
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MeSchema, ProvidersSchema } from '@vekt/shared';
import { appleClientSecret, exchangeAppleCode, revokeApple } from '../src/apple';
import { app, type Env } from '../src/index';
import { d1, migratedDb } from './d1';

const WEB = 'http://localhost';
const NATIVE = 'capacitor://localhost';
type Mail = { from: string; to: string; subject: string; text: string };
let db: DatabaseSync;
let env: Env;
let mail: Mail[];
let ipSeq = 0;

beforeEach(() => {
  db = migratedDb();
  mail = [];
  env = {
    DB: d1(db),
    ENVIRONMENT: 'preview',
    KAYA_IMPORT_ENABLED: 'false',
    BETTER_AUTH_SECRET: 's'.repeat(64),
    PREVIEW_LOGIN_KEY: 'a'.repeat(32),
    EMAIL_FROM: 'VEKT <code@vekt.test>',
    EMAIL: { send: async (m) => { mail.push(m); } },
  } as Env;
});
afterEach(() => vi.unstubAllGlobals());

const send = (method: string, path: string, headers: Record<string, string> = {}, body?: unknown, e = env) =>
  app.request(
    `${WEB}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: NATIVE, 'cf-connecting-ip': `10.9.0.${++ipSeq}`, ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    e,
  );

const codeIn = (m: Mail) => /Your VEKT code is (\d{6})\. It expires in 10 minutes\./.exec(m.text)?.[1];

/** Send a code to `email` and sign in with whatever `otp` is; returns the sign-in response. */
async function signInWithCode(email: string, otp: (sent: Mail[]) => string, e = env) {
  const sent = await send('POST', '/api/auth/email-otp/send-verification-otp', {}, { email, type: 'sign-in' }, e);
  expect(sent.status).toBe(200);
  return send('POST', '/api/auth/sign-in/email-otp', {}, { email, otp: otp(mail) }, e);
}

describe('GET /api/auth/providers', () => {
  it('reports the emailed code on in a test env and Apple off without its secrets', async () => {
    const res = await send('GET', '/api/auth/providers');
    const p = ProvidersSchema.parse(await res.json());
    expect(p).toMatchObject({ emailOtp: true, apple: false });
  });

  it('reports the emailed code on in dev with no EMAIL binding (the code goes to the console)', async () => {
    const res = await send('GET', '/api/auth/providers', {}, undefined, { ...env, EMAIL: undefined, EMAIL_FROM: undefined });
    expect(await res.json()).toMatchObject({ emailOtp: true });
  });

  it('reports the emailed code off in production with no EMAIL binding', async () => {
    const res = await send('GET', '/api/auth/providers', {}, undefined, { ...env, ENVIRONMENT: 'production', EMAIL: undefined });
    expect(await res.json()).toMatchObject({ emailOtp: false });
  });

  it('reports Apple on when all five Apple settings exist', async () => {
    const res = await send('GET', '/api/auth/providers', {}, undefined, { ...env, ...(await appleEnv()) });
    expect(await res.json()).toMatchObject({ apple: true });
  });

  it('older clients still parse: the new fields default to false', () => {
    expect(ProvidersSchema.parse({ google: false, magicLink: false, preview: true })).toEqual({
      google: false, magicLink: false, preview: true, apple: false, emailOtp: false, devSignIn: false,
    });
  });
});

describe('emailed code', () => {
  it('send, read the code from the email, sign in, then the profile flow runs as for Google', async () => {
    const res = await signInWithCode('Climber@Example.com', (m) => codeIn(m[0]!)!);
    expect(mail).toHaveLength(1);
    expect(mail[0]).toMatchObject({ from: env.EMAIL_FROM, to: 'climber@example.com' });
    expect(mail[0]!.text).toMatch(/^Your VEKT code is \d{6}\. It expires in 10 minutes\.$/);
    expect(res.status).toBe(200);
    const token = res.headers.get('set-auth-token');
    expect(token).toBeTruthy();

    // A fresh user: no players row yet, so /api/me answers with the profile not done.
    expect((await send('GET', '/api/me')).status).toBe(401);
    const auth = { authorization: `Bearer ${token}` };
    const me = await send('GET', '/api/me', auth);
    expect(me.status).toBe(200);
    expect(MeSchema.parse(await me.json())).toMatchObject({ profileComplete: false, displayName: '' });
    expect((await send('GET', '/api/me/sessions', auth)).status).toBe(403); // profile_incomplete, like a fresh Google user

    const profile = await send('POST', '/api/me/profile', auth, { displayName: 'Code Climber', birthYear: 1990, acceptTerms: true });
    expect(profile.status).toBe(200);
    const after = MeSchema.parse(await (await send('GET', '/api/me', auth)).json());
    expect(after).toMatchObject({ profileComplete: true, displayName: 'Code Climber' });
  });

  it('a wrong code does not sign in', async () => {
    const res = await signInWithCode('climber@example.com', (m) => (codeIn(m[0]!) === '000000' ? '111111' : '000000'));
    expect(res.status).toBe(400);
    expect(res.headers.get('set-auth-token')).toBeNull();
  });

  it('dev with no EMAIL binding logs the code instead of sending it', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const dev = { ...env, EMAIL: undefined, EMAIL_FROM: undefined };
    const res = await signInWithCode('dev@example.com', () => {
      const line = log.mock.calls.map((a) => String(a[0])).find((l) => l.startsWith('[dev] VEKT code for dev@example.com: '));
      return line!.split(': ')[1]!;
    }, dev);
    log.mockRestore();
    expect(res.status).toBe(200);
    expect(res.headers.get('set-auth-token')).toBeTruthy();
  });

  it('production with no EMAIL binding serves no code routes', async () => {
    const prod = { ...env, ENVIRONMENT: 'production', EMAIL: undefined };
    const res = await send('POST', '/api/auth/email-otp/send-verification-otp', {}, { email: 'a@example.com', type: 'sign-in' }, prod);
    expect(res.status).toBe(404);
  });

  it('only the send and sign-in routes are served; the other email-code routes are 404', async () => {
    const body = { email: 'climber@example.com', otp: '123456', type: 'email-verification' };
    for (const path of [
      '/email-otp/verify-email',
      '/email-otp/check-verification-otp',
      '/email-otp/request-password-reset',
      '/email-otp/reset-password',
      '/forget-password/email-otp',
      '/email-otp/request-email-change',
      '/email-otp/change-email',
    ]) {
      const res = await send('POST', `/api/auth${path}`, {}, body);
      expect(res.status, path).toBe(404);
    }
  });

  it('sends nothing for code types other than sign-in', async () => {
    await signInWithCode('climber@example.com', (m) => codeIn(m[0]!)!); // the user exists now
    mail.length = 0;
    const res = await send('POST', '/api/auth/email-otp/send-verification-otp', {}, { email: 'climber@example.com', type: 'forget-password' });
    expect(res.status).toBe(200);
    expect(mail).toHaveLength(0);
  });
});

describe('App Review login', () => {
  const review = () => ({ ...env, REVIEW_LOGIN_EMAIL: 'Review@VEKT.test', REVIEW_LOGIN_CODE: '424242' });

  it('the fixed code signs the review account in and no email is sent', async () => {
    const res = await signInWithCode('review@vekt.test', () => '424242', review());
    expect(res.status).toBe(200);
    expect(res.headers.get('set-auth-token')).toBeTruthy();
    expect(mail).toHaveLength(0);
  });

  it('matches the review email case-insensitively', async () => {
    const res = await signInWithCode('REVIEW@vekt.TEST', () => '424242', review());
    expect(res.status).toBe(200);
    expect(mail).toHaveLength(0);
  });

  it('other addresses still get a random emailed code', async () => {
    const res = await signInWithCode('someone@example.com', (m) => codeIn(m[0]!)!, review());
    expect(res.status).toBe(200);
    expect(mail).toHaveLength(1);
  });

  it('a review code that is not exactly 6 digits is ignored', async () => {
    for (const code of ['42424', '4242424', 'abcdef']) {
      mail.length = 0;
      await send('POST', '/api/auth/email-otp/send-verification-otp', {}, { email: 'review@vekt.test', type: 'sign-in' }, { ...review(), REVIEW_LOGIN_CODE: code });
      expect(mail, code).toHaveLength(1); // a real random code went out instead
      expect(codeIn(mail[0]!)).toMatch(/^\d{6}$/);
    }
  });

  it('stores codes hashed, never the plain code', async () => {
    await send('POST', '/api/auth/email-otp/send-verification-otp', {}, { email: 'review@vekt.test', type: 'sign-in' }, review());
    const rows = db.prepare('select value from verification').all() as { value: string }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]!.value).not.toContain('424242');
  });

  it('review code ignored when REVIEW_LOGIN_* unset', async () => {
    for (const e of [env, { ...env, REVIEW_LOGIN_EMAIL: 'review@vekt.test' }, { ...env, REVIEW_LOGIN_CODE: '424242' }]) {
      mail.length = 0;
      const res = await signInWithCode('review@vekt.test', () => '424242', e);
      expect(mail).toHaveLength(1); // a real code went out
      if (codeIn(mail[0]!) !== '424242') expect(res.status).toBe(400);
    }
  });
});

describe('emailed code rate limits (D1, per 10 minutes)', () => {
  const sendFrom = (email: string, ip: string) =>
    send('POST', '/api/auth/email-otp/send-verification-otp', { 'cf-connecting-ip': ip }, { email, type: 'sign-in' });
  const tryCode = (email: string, ip: string) =>
    send('POST', '/api/auth/sign-in/email-otp', { 'cf-connecting-ip': ip }, { email, otp: '000000' });

  it('at most 5 sends per email, however many IPs ask', async () => {
    for (let i = 0; i < 5; i++) expect((await sendFrom('target@example.com', `10.20.0.${i}`)).status).toBe(200);
    const res = await sendFrom('TARGET@example.com', '10.20.0.99');
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    expect(mail).toHaveLength(5);
    expect((await sendFrom('other@example.com', '10.20.0.98')).status).toBe(200);
  });

  it('the magic-link route has the same send limits, so it cannot mail an address without end', async () => {
    const link = (email: string, ip: string) => send('POST', '/api/auth/sign-in/magic-link', { 'cf-connecting-ip': ip }, { email });
    for (let i = 0; i < 5; i++) expect((await link('victim@example.com', `10.23.0.${i}`)).status).toBe(200);
    const res = await link('Victim@example.com', '10.23.0.99');
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    expect(mail).toHaveLength(5);
  });

  it('at most 20 sends per IP, across emails', async () => {
    for (let i = 0; i < 20; i++) expect((await sendFrom(`c${i}@example.com`, '10.21.0.1')).status).toBe(200);
    const res = await sendFrom('c20@example.com', '10.21.0.1');
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    expect(mail).toHaveLength(20);
    expect((await sendFrom('c20@example.com', '10.21.0.2')).status).toBe(200);
  });

  it('no global per-IP limit on sign-in: climbers sharing gym Wi-Fi are not refused', async () => {
    const statuses = [];
    for (let i = 0; i < 4; i++) {
      const res = await send('POST', '/api/auth/sign-in/social', { origin: WEB, 'cf-connecting-ip': '10.24.0.1' }, { provider: 'google', callbackURL: '/' },
        { ...env, GOOGLE_CLIENT_ID: 'web.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'x' });
      statuses.push(res.status);
    }
    expect(statuses).toEqual([200, 200, 200, 200]);
  });

  it('10 wrong tries from one address lock out only that address, not the same email from another', async () => {
    for (let i = 0; i < 10; i++) expect((await tryCode('victim@example.com', '10.25.0.1')).status).not.toBe(429);
    const res = await tryCode('Victim@example.com', '10.25.0.1');
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    expect((await tryCode('victim@example.com', '10.25.0.2')).status).not.toBe(429);
  });

  it('at most 50 sign-in attempts per address across emails (room for gym Wi-Fi)', async () => {
    for (let i = 0; i < 50; i++) expect((await tryCode(`d${i}@example.com`, '10.26.0.1')).status).not.toBe(429);
    const res = await tryCode('d50@example.com', '10.26.0.1');
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    expect((await tryCode('d50@example.com', '10.26.0.2')).status).not.toBe(429);
  });

  it('at most 30 sign-in attempts per email from any addresses, so a fixed review code cannot be brute-forced', async () => {
    const e = { ...env, REVIEW_LOGIN_EMAIL: 'review@vekt.test', REVIEW_LOGIN_CODE: '424242' };
    for (let i = 0; i < 30; i++) {
      const res = await send('POST', '/api/auth/sign-in/email-otp', { 'cf-connecting-ip': `10.22.0.${i}` }, { email: 'review@vekt.test', otp: '000000' }, e);
      expect(res.status).not.toBe(429);
    }
    const res = await send('POST', '/api/auth/sign-in/email-otp', { 'cf-connecting-ip': '10.22.0.99' }, { email: 'Review@vekt.test', otp: '424242' }, e);
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    expect((await tryCode('someone@example.com', '10.22.0.98')).status).not.toBe(429);
  });

  it('the review address also has a daily cap, which the 10-minute window alone would let through', async () => {
    const e = { ...env, REVIEW_LOGIN_EMAIL: 'review@vekt.test', REVIEW_LOGIN_CODE: '424242' };
    const t = Date.now() - 2 * 3_600_000; // outside the 10-minute window
    for (let i = 0; i < 50; i++) db.prepare("insert into otp_attempts (kind, key, at) values ('review-day', 'review@vekt.test', ?)").run(t + i);
    const res = await send('POST', '/api/auth/sign-in/email-otp', { 'cf-connecting-ip': '10.24.0.1' }, { email: 'Review@vekt.test', otp: '424242' }, e);
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    expect((await tryCode('someone@example.com', '10.24.0.2')).status).not.toBe(429);
    // A day later the tries stop counting.
    db.prepare('update otp_attempts set at = at - 86400000').run();
    expect((await send('POST', '/api/auth/sign-in/email-otp', { 'cf-connecting-ip': '10.24.0.3' }, { email: 'review@vekt.test', otp: '424242' }, e)).status).not.toBe(429);
  });

  it('the window slides: old attempts stop counting after 10 minutes', async () => {
    for (let i = 0; i < 5; i++) await sendFrom('late@example.com', `10.23.0.${i}`);
    expect((await sendFrom('late@example.com', '10.23.0.50')).status).toBe(429);
    db.prepare('update otp_attempts set at = at - 600001').run();
    expect((await sendFrom('late@example.com', '10.23.0.51')).status).toBe(200);
  });
});

// ---------- Sign in with Apple ----------

const b64urlDecode = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0));
const jsonPart = (s: string) => JSON.parse(new TextDecoder().decode(b64urlDecode(s)));

let keys: CryptoKeyPair;
/** Apple settings with a fresh P-256 key, the PEM written with literal \n as a dashboard paste often arrives. */
async function appleEnv() {
  keys = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const der = new Uint8Array((await crypto.subtle.exportKey('pkcs8', keys.privateKey)) as ArrayBuffer);
  const b64 = btoa(String.fromCharCode(...der)).replace(/(.{64})/g, '$1\n');
  const pem = `-----BEGIN PRIVATE KEY-----\n${b64}\n-----END PRIVATE KEY-----`.replace(/\n/g, '\\n');
  return {
    APPLE_CLIENT_ID: 'app.vekt.signin',
    APPLE_TEAM_ID: 'TEAM123456',
    APPLE_KEY_ID: 'KEY1234567',
    APPLE_PRIVATE_KEY: pem,
    APPLE_APP_BUNDLE_ID: 'app.vekt.ios',
  };
}

describe('appleClientSecret', () => {
  it('is an ES256 JWT for Apple, signed by the key, valid one hour', async () => {
    const e = { ...env, ...(await appleEnv()) };
    const now = 1_800_000_000_000;
    const jwt = await appleClientSecret(e, now);
    const [h, p, s] = jwt.split('.');
    expect(jsonPart(h!)).toEqual({ alg: 'ES256', kid: 'KEY1234567' });
    expect(jsonPart(p!)).toEqual({
      iss: 'TEAM123456',
      aud: 'https://appleid.apple.com',
      sub: 'app.vekt.signin',
      iat: now / 1000,
      exp: now / 1000 + 3600,
    });
    const ok = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      keys.publicKey,
      b64urlDecode(s!),
      new TextEncoder().encode(`${h}.${p}`),
    );
    expect(ok).toBe(true);
  });

  it('takes the client ID as sub (the bundle ID for the app’s code exchange)', async () => {
    const e = { ...env, ...(await appleEnv()) };
    const jwt = await appleClientSecret(e, 1_800_000_000_000, 'app.vekt.ios');
    expect(jsonPart(jwt.split('.')[1]!).sub).toBe('app.vekt.ios');
  });
});

/** An unsigned stand-in for Apple's id_token: only its payload's sub is read (it came straight from Apple over TLS). */
const idToken = (sub: string) => `e30.${btoa(JSON.stringify({ sub })).replace(/=+$/, '')}.sig`;

type Sent = { url: string; form: URLSearchParams };
function stubFetch(reply: (url: string) => Response) {
  const calls: Sent[] = [];
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    calls.push({ url, form: new URLSearchParams(String(init?.body ?? '')) });
    return reply(url);
  });
  return calls;
}

describe('the /api/auth/* handler with Apple and Google iOS on', () => {
  const redirect = async (provider: string, e: Env) => {
    const res = await send('POST', '/api/auth/sign-in/social', { origin: WEB }, { provider, callbackURL: '/' }, e);
    expect(res.status).toBe(200);
    return new URL(((await res.json()) as { url: string }).url);
  };

  it('signs the Apple client secret before Better Auth runs, so the web redirect works', async () => {
    const url = await redirect('apple', { ...env, ...(await appleEnv()) });
    expect(url.origin + url.pathname).toBe('https://appleid.apple.com/auth/authorize');
    expect(url.searchParams.get('client_id')).toBe('app.vekt.signin');
  });

  it('a bad Apple key is logged and the other sign-in routes still work', async () => {
    const e = { ...env, ...(await appleEnv()), APPLE_PRIVATE_KEY: 'not a key' };
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await signInWithCode('climber@example.com', (m) => codeIn(m[0]!)!, e);
    expect(res.status).toBe(200);
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });

  it('Google keeps the web client for the redirect when the iOS client is added', async () => {
    const e = { ...env, GOOGLE_CLIENT_ID: 'web.apps.googleusercontent.com', GOOGLE_CLIENT_SECRET: 'x', GOOGLE_IOS_CLIENT_ID: 'ios.apps.googleusercontent.com' };
    const url = await redirect('google', e);
    expect(url.searchParams.get('client_id')).toBe('web.apps.googleusercontent.com');
  });
});

describe('Apple token exchange and revocation', () => {
  it('revokeApple POSTs the refresh token to Apple as the app', async () => {
    const e = { ...env, ...(await appleEnv()) };
    const calls = stubFetch(() => new Response(null, { status: 200 }));
    await revokeApple(e, 'rt-123');
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe('https://appleid.apple.com/auth/revoke');
    const f = calls[0]!.form;
    expect(f.get('client_id')).toBe('app.vekt.ios');
    expect(f.get('token')).toBe('rt-123');
    expect(f.get('token_type_hint')).toBe('refresh_token');
    expect(jsonPart(f.get('client_secret')!.split('.')[1]!).sub).toBe('app.vekt.ios');
  });

  it('revokeApple throws when Apple refuses', async () => {
    const e = { ...env, ...(await appleEnv()) };
    stubFetch(() => new Response('{"error":"invalid_client"}', { status: 400 }));
    await expect(revokeApple(e, 'rt-123')).rejects.toThrow();
  });

  it('exchangeAppleCode returns the refresh token, or null when Apple refuses', async () => {
    const e = { ...env, ...(await appleEnv()) };
    const calls = stubFetch(() => Response.json({ access_token: 'at', refresh_token: 'rt-9', id_token: idToken('apple-sub') }));
    expect(await exchangeAppleCode(e, 'code-1')).toEqual({ refreshToken: 'rt-9', sub: 'apple-sub' });
    expect(calls[0]!.url).toBe('https://appleid.apple.com/auth/token');
    expect(Object.fromEntries(calls[0]!.form)).toMatchObject({ client_id: 'app.vekt.ios', code: 'code-1', grant_type: 'authorization_code' });
    stubFetch(() => Response.json({ error: 'invalid_grant' }, { status: 400 }));
    expect(await exchangeAppleCode(e, 'code-2')).toBeNull();
  });
});

describe('POST /api/auth/apple/code and account deletion', () => {
  /** A signed-in player with an Apple account row (as Better Auth writes it after a native Apple sign-in). */
  async function applePlayer(e: Env) {
    const login = await send('POST', '/api/auth/preview', {}, { key: 'a'.repeat(32), name: 'Apple Climber' }, e);
    const token = login.headers.get('set-auth-token')!;
    const auth = { authorization: `Bearer ${token}` };
    await send('POST', '/api/me/profile', auth, { displayName: 'Apple Climber', birthYear: 1990, acceptTerms: true }, e);
    const { id } = db.prepare('select id from user').get() as { id: string };
    db.prepare(`insert into account (id, account_id, provider_id, user_id, created_at, updated_at) values ('acc1', 'apple-sub', 'apple', ?, 0, 0)`).run(id);
    return auth;
  }
  const storedToken = () => (db.prepare(`select refresh_token from account where provider_id = 'apple'`).get() as { refresh_token: string | null }).refresh_token;

  it('exchanges the code once and stores the refresh token on the Apple account', async () => {
    const e = { ...env, ...(await appleEnv()) };
    const auth = await applePlayer(e);
    stubFetch(() => Response.json({ refresh_token: 'rt-stored', id_token: idToken('apple-sub') }));
    const res = await send('POST', '/api/auth/apple/code', auth, { code: 'c-1' }, e);
    expect(res.status).toBe(204);
    expect(storedToken()).toBe('rt-stored');
  });

  it('a code issued to another Apple user is not stored', async () => {
    const e = { ...env, ...(await appleEnv()) };
    const auth = await applePlayer(e);
    stubFetch(() => Response.json({ refresh_token: 'rt-other', id_token: idToken('someone-else') }));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await send('POST', '/api/auth/apple/code', auth, { code: 'c-1' }, e);
    err.mockRestore();
    expect(res.status).toBe(204);
    expect(storedToken()).toBeNull();
  });

  it('a refused code is logged and stores nothing', async () => {
    const e = { ...env, ...(await appleEnv()) };
    const auth = await applePlayer(e);
    stubFetch(() => Response.json({ error: 'invalid_grant' }, { status: 400 }));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await send('POST', '/api/auth/apple/code', auth, { code: 'c-1' }, e);
    expect(res.status).toBe(204);
    expect(err).toHaveBeenCalledWith('apple code exchange failed');
    err.mockRestore();
    expect(storedToken()).toBeNull();
  });

  it('is a 204 no-op when Apple is off', async () => {
    const auth = await applePlayer(env);
    const calls = stubFetch(() => Response.json({ refresh_token: 'rt' }));
    const res = await send('POST', '/api/auth/apple/code', auth, { code: 'c-1' });
    expect(res.status).toBe(204);
    expect(calls).toHaveLength(0);
    expect(storedToken()).toBeNull();
  });

  it('needs a session and a code', async () => {
    const e = { ...env, ...(await appleEnv()) };
    expect((await send('POST', '/api/auth/apple/code', {}, { code: 'c' }, e)).status).toBe(401);
    const auth = await applePlayer(e);
    expect((await send('POST', '/api/auth/apple/code', auth, {}, e)).status).toBe(400);
  });

  it('deleting the account revokes the Apple token and clears it', async () => {
    const e = { ...env, ...(await appleEnv()) };
    const auth = await applePlayer(e);
    db.prepare(`update account set refresh_token = 'rt-live' where provider_id = 'apple'`).run();
    const calls = stubFetch(() => new Response(null, { status: 200 }));
    const res = await send('POST', '/api/me/delete', auth, undefined, e);
    expect(res.status).toBe(200);
    expect(calls.map((c) => c.url)).toEqual(['https://appleid.apple.com/auth/revoke']);
    expect(calls[0]!.form.get('token')).toBe('rt-live');
    expect(storedToken()).toBeNull();
  });

  it('a failed revocation is logged and the deletion still goes through', async () => {
    const e = { ...env, ...(await appleEnv()) };
    const auth = await applePlayer(e);
    db.prepare(`update account set refresh_token = 'rt-live' where provider_id = 'apple'`).run();
    stubFetch(() => new Response('nope', { status: 500 }));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await send('POST', '/api/me/delete', auth, undefined, e);
    expect(res.status).toBe(200);
    expect(err).toHaveBeenCalled();
    err.mockRestore();
    expect((db.prepare('select deleted_at from players').get() as { deleted_at: number | null }).deleted_at).not.toBeNull();
    expect(storedToken()).toBeNull();
  });

  it('a database error while revoking still leaves the deletion done', async () => {
    const e = { ...env, ...(await appleEnv()) };
    const auth = await applePlayer(e);
    const real = e.DB;
    // The account lookup fails; everything else goes to the real database.
    const failing = { ...real, prepare: (sql: string) => (sql.includes('FROM account') ? (() => { throw new Error('d1 down'); })() : real.prepare(sql)) } as D1Database;
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await send('POST', '/api/me/delete', auth, undefined, { ...e, DB: failing });
    expect(res.status).toBe(200);
    expect(err).toHaveBeenCalled();
    err.mockRestore();
    expect((db.prepare('select deleted_at from players').get() as { deleted_at: number | null }).deleted_at).not.toBeNull();
  });
});
