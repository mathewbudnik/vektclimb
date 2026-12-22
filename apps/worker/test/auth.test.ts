import type { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { MeSchema, ProvidersSchema } from '@vekt/shared';
import { Hono } from 'hono';
import { requirePlayer } from '../src/auth';
import { app, type Env } from '../src/index';
import { d1, migratedDb } from './d1';

const KEY = 'a'.repeat(32);
const ORIGIN = 'http://localhost';
let db: DatabaseSync;
let env: Env;
let ipSeq = 0;

beforeEach(() => {
  db = migratedDb();
  db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json)
    values ('sst', 'sst', 'SST', 'America/Chicago', 0, 0, '{}', '{}')`);
  env = {
    DB: d1(db),
    ENVIRONMENT: 'preview',
    KAYA_IMPORT_ENABLED: 'false',
    BETTER_AUTH_SECRET: 's'.repeat(64),
    PREVIEW_LOGIN_KEY: KEY,
  } as Env;
});

const post = (path: string, body: unknown, headers: Record<string, string> = {}, e = env) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.0.0.${++ipSeq}`, ...headers },
      body: JSON.stringify(body),
    },
    e,
  );

/** Preview-login and return the session cookie as a Cookie header value. */
async function signIn(name = 'Test Climber') {
  const res = await post('/api/auth/preview', { key: KEY, name });
  expect(res.status).toBe(200);
  const cookies = res.headers.getSetCookie();
  return cookies.map((c) => c.split(';')[0]).join('; ');
}

const thisYear = new Date().getUTCFullYear();

describe('GET /api/me', () => {
  it('returns 401 JSON without a session', async () => {
    const res = await app.request(`${ORIGIN}/api/me`, {}, env);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'unauthorized' });
  });

  it('returns 401 for a forged session cookie', async () => {
    const res = await app.request(`${ORIGIN}/api/me`, { headers: { cookie: '__Secure-better-auth.session_token=forged.sig' } }, env);
    expect(res.status).toBe(401);
  });
});

describe('POST /api/auth/dev', () => {
  it('is 404 outside ENVIRONMENT development', async () => {
    for (const ENVIRONMENT of ['production', 'preview']) {
      const res = await post('/api/auth/dev', { email: 'sam.setter@vekt.test' }, {}, { ...env, ENVIRONMENT });
      expect(res.status).toBe(404);
      expect(res.headers.getSetCookie()).toEqual([]);
    }
  });

  it('signs in with no code in development', async () => {
    const res = await post('/api/auth/dev', { email: 'Sam.Setter@vekt.test' }, {}, { ...env, ENVIRONMENT: 'development' });
    expect(res.status).toBe(200);
    expect(res.headers.getSetCookie().join(';')).toContain('session_token');
  });

  it('is 404 in development when AUTH_URL names a live host, and on with a local one', async () => {
    const dev = { ...env, ENVIRONMENT: 'development' };
    const live = await post('/api/auth/dev', { email: 'owner@example.com' }, {}, { ...dev, AUTH_URL: 'https://vektclimb.com' });
    expect(live.status).toBe(404);
    expect(live.headers.getSetCookie()).toEqual([]);
    expect((await post('/api/auth/dev', { email: 'sam.setter@vekt.test' }, {}, { ...dev, AUTH_URL: 'http://localhost:5173' })).status).toBe(200);
    expect((await post('/api/auth/dev', { email: 'sam.setter@vekt.test' }, {}, { ...dev, AUTH_URL: 'http://127.0.0.1:8787' })).status).toBe(200);
    expect((await post('/api/auth/dev', { email: 'sam.setter@vekt.test' }, {}, { ...dev, AUTH_URL: 'http://loop.localhost:5190' })).status).toBe(200);
  });

  it('a mistyped ENVIRONMENT turns the preview login and the console code off', async () => {
    const typo = { ...env, ENVIRONMENT: 'prodution', EMAIL: undefined };
    expect((await post('/api/auth/preview', { key: KEY, name: 'Test Climber' }, {}, typo)).status).toBe(404);
    const res = await app.request(`${ORIGIN}/api/auth/providers`, {}, typo);
    expect(await res.json()).toMatchObject({ preview: false, emailOtp: false, devSignIn: false });
  });

  describe('on staging', () => {
    const PASS = 'p'.repeat(24);
    const staging = () => ({ ...env, ENVIRONMENT: 'staging', STAGING_PASSCODE: PASS });

    it('is 404 without the STAGING_PASSCODE secret', async () => {
      const res = await post('/api/auth/dev', { email: 'sam.setter@vekt.test', passcode: PASS }, {}, { ...env, ENVIRONMENT: 'staging' });
      expect(res.status).toBe(404);
      expect(res.headers.getSetCookie()).toEqual([]);
    });

    it('rejects a missing or wrong passcode', async () => {
      for (const passcode of [undefined, '', 'q'.repeat(24)]) {
        const res = await post('/api/auth/dev', { email: 'sam.setter@vekt.test', passcode }, {}, staging());
        expect(res.status).toBe(403);
        expect(await res.json()).toEqual({ error: 'wrong_passcode', field: 'passcode' });
        expect(res.headers.getSetCookie()).toEqual([]);
      }
    });

    it('stops guessing the passcode after 10 tries from one address, even a right one', async () => {
      const ip = { 'cf-connecting-ip': '10.77.0.1' };
      for (let i = 0; i < 10; i++) expect((await post('/api/auth/dev', { email: 'sam.setter@vekt.test', passcode: 'q'.repeat(24) }, ip, staging())).status).toBe(403);
      const res = await post('/api/auth/dev', { email: 'sam.setter@vekt.test', passcode: PASS }, ip, staging());
      expect(res.status).toBe(429);
      expect(await res.json()).toEqual({ error: 'rate_limited' });
      expect(res.headers.getSetCookie()).toEqual([]);
      // Another address is not held up.
      expect((await post('/api/auth/dev', { email: 'sam.setter@vekt.test', passcode: PASS }, { 'cf-connecting-ip': '10.77.0.2' }, staging())).status).toBe(200);
    });

    it('right passcodes do not use up the tries: a run signing many test accounts in from one address keeps going', async () => {
      const ip = { 'cf-connecting-ip': '10.77.0.3' };
      for (let i = 0; i < 15; i++) expect((await post('/api/auth/dev', { email: `t${i}@vekt.test`, passcode: PASS }, ip, staging())).status).toBe(200);
      for (let i = 0; i < 10; i++) expect((await post('/api/auth/dev', { email: 'sam.setter@vekt.test', passcode: 'q'.repeat(24) }, ip, staging())).status).toBe(403);
      expect((await post('/api/auth/dev', { email: 'sam.setter@vekt.test', passcode: PASS }, ip, staging())).status).toBe(429);
    });

    it('rejects any email outside @vekt.test, even with the passcode', async () => {
      for (const email of ['owner@example.com', 'sam@vekt.test.example.com']) {
        const res = await post('/api/auth/dev', { email, passcode: PASS }, {}, staging());
        expect(res.status).toBe(403);
        expect(res.headers.getSetCookie()).toEqual([]);
      }
    });

    it('signs a @vekt.test account in with the passcode', async () => {
      const res = await post('/api/auth/dev', { email: 'Casey.Climber@vekt.test', passcode: PASS }, {}, staging());
      expect(res.status).toBe(200);
      expect(res.headers.getSetCookie().join(';')).toContain('session_token');
    });

    it('reports dev sign-in on and the emailed code off', async () => {
      const res = await app.request(`${ORIGIN}/api/auth/providers`, {}, { ...staging(), EMAIL: undefined, PREVIEW_LOGIN_KEY: undefined });
      expect(ProvidersSchema.parse(await res.json())).toMatchObject({ devSignIn: true, emailOtp: false, preview: false });
    });
  });
});

describe('POST /api/auth/preview', () => {
  it('rejects the wrong key with 403', async () => {
    const res = await post('/api/auth/preview', { key: 'b'.repeat(32), name: 'Test Climber' });
    expect(res.status).toBe(403);
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  it('is 404 when ENVIRONMENT is production', async () => {
    const res = await post('/api/auth/preview', { key: KEY, name: 'Test Climber' }, {}, { ...env, ENVIRONMENT: 'production' });
    expect(res.status).toBe(404);
  });

  it('is 404 when no PREVIEW_LOGIN_KEY is set', async () => {
    const res = await post('/api/auth/preview', { key: KEY, name: 'Test Climber' }, {}, { ...env, PREVIEW_LOGIN_KEY: undefined });
    expect(res.status).toBe(404);
  });

  it('signs in: httpOnly Secure SameSite=Lax session cookie, then /api/me is 200', async () => {
    const res = await post('/api/auth/preview', { key: KEY, name: 'Test Climber' });
    expect(res.status).toBe(200);
    const [cookie] = res.headers.getSetCookie().filter((c) => c.includes('session_token'));
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/Secure/i);
    expect(cookie).toMatch(/SameSite=Lax/i);

    const me = await app.request(`${ORIGIN}/api/me`, { headers: { cookie: cookie!.split(';')[0]! } }, env);
    expect(me.status).toBe(200);
    const body = MeSchema.parse(await me.json());
    expect(body).toMatchObject({
      displayName: 'Test Climber',
      birthYear: null,
      profileComplete: false,
      tier: { tier: 'BASE', provisional: true },
      kaya: { linked: false },
      crewId: null,
    });
    // The session is a real Better Auth session row.
    expect(db.prepare('select count(*) as n from session').get()).toEqual({ n: 1 });
    expect(db.prepare('select display_name from players where id = ?').get(body.id)).toEqual({
      display_name: 'Test Climber',
    });
  });

  it('reuses the same user for the same name', async () => {
    await signIn('Same Name');
    await signIn('same name');
    expect(db.prepare('select count(*) as n from user').get()).toEqual({ n: 1 });
    expect(db.prepare('select count(*) as n from players').get()).toEqual({ n: 1 });
  });

  it('rate-limits to 5 attempts per IP per 10 minutes', async () => {
    const ip = { 'cf-connecting-ip': '203.0.113.7' };
    for (let i = 0; i < 5; i++) {
      expect((await post('/api/auth/preview', { key: 'wrong', name: 'Test Climber' }, ip)).status).toBe(403);
    }
    expect((await post('/api/auth/preview', { key: KEY, name: 'Test Climber' }, ip)).status).toBe(429);
    // Another IP is unaffected.
    expect((await post('/api/auth/preview', { key: KEY, name: 'Test Climber' })).status).toBe(200);
  });

  it('rejects a filtered name with 400', async () => {
    const res = await post('/api/auth/preview', { key: KEY, name: 'shithead' });
    expect(res.status).toBe(400);
  });
});

describe('Origin check', () => {
  it('rejects a cross-origin POST to /api/me/profile with 403', async () => {
    const cookie = await signIn();
    const res = await post('/api/me/profile', { displayName: 'Climber', birthYear: 1990 }, { cookie, origin: 'https://evil.example' });
    expect(res.status).toBe(403);
    expect(db.prepare('select birth_year from players').get()).toEqual({ birth_year: null });
  });

  it('rejects a cross-origin POST with 403', async () => {
    const res = await post('/api/auth/preview', { key: KEY, name: 'Test Climber' }, { origin: 'https://evil.example' });
    expect(res.status).toBe(403);
  });

  it('rejects a POST with no Origin', async () => {
    const res = await app.request(
      `${ORIGIN}/api/me/profile`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' },
      env,
    );
    expect(res.status).toBe(403);
  });

  it('allows a GET with no Origin', async () => {
    expect((await app.request(`${ORIGIN}/api/health`, {}, env)).status).toBe(200);
  });
});

describe('GET /api/auth/providers', () => {
  it('reports google, magic link and Apple off; preview and the emailed code on', async () => {
    const res = await app.request(`${ORIGIN}/api/auth/providers`, {}, env);
    expect(ProvidersSchema.parse(await res.json())).toEqual({ google: false, magicLink: false, preview: true, apple: false, emailOtp: true, devSignIn: false });
  });

  it('reports preview off in production', async () => {
    const res = await app.request(`${ORIGIN}/api/auth/providers`, {}, { ...env, ENVIRONMENT: 'production' });
    expect(await res.json()).toMatchObject({ preview: false });
  });
});

describe('POST /api/me/profile', () => {
  it('returns 401 without a session', async () => {
    const res = await post('/api/me/profile', { displayName: 'Climber', birthYear: 1990 });
    expect(res.status).toBe(401);
  });

  it('rejects a birth year implying age 17 with 400', async () => {
    const cookie = await signIn();
    const res = await post('/api/me/profile', { displayName: 'Climber', birthYear: thisYear - 17 }, { cookie });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ field: 'birthYear' });
  });

  it('accepts a birth year implying age 18', async () => {
    const cookie = await signIn();
    const res = await post('/api/me/profile', { displayName: 'Climber', birthYear: thisYear - 18 }, { cookie });
    expect(res.status).toBe(200);
  });

  it.each(['A climber', 'a  CLIMBER', 'A.Climber', 'aclimber', 'A cl1mber', 'A crew', 'A-Crew'])(
    'refuses the reserved name %s as a display name, like a filtered word',
    async (displayName) => {
      const cookie = await signIn();
      const res = await post('/api/me/profile', { displayName, birthYear: 1990 }, { cookie });
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ field: 'displayName' });
    },
  );

  it('rejects a display name containing a filtered word with 400', async () => {
    const cookie = await signIn();
    const res = await post('/api/me/profile', { displayName: 'big_fuck', birthYear: 1990 }, { cookie });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ field: 'displayName' });
  });

  it.each([
    ['too short', { displayName: 'a', birthYear: 1990 }, 'displayName'],
    ['too long', { displayName: 'x'.repeat(25), birthYear: 1990 }, 'displayName'],
    ['bad chars', { displayName: '<script>', birthYear: 1990 }, 'displayName'],
    ['year too old', { displayName: 'Climber', birthYear: 1899 }, 'birthYear'],
    ['year in future', { displayName: 'Climber', birthYear: thisYear + 1 }, 'birthYear'],
    ['year not integer', { displayName: 'Climber', birthYear: 1990.5 }, 'birthYear'],
    ['year as string', { displayName: 'Climber', birthYear: '2000' }, 'birthYear'],
    ['mixed Latin and Cyrillic', { displayName: 'Mоss Back', birthYear: 1990 }, 'displayName'],
    ['Cyrillic homoglyph swear', { displayName: 'fuсk', birthYear: 1990 }, 'displayName'],
    ['another script', { displayName: 'クライマー', birthYear: 1990 }, 'displayName'],
    ['small-capital swear', { displayName: 'ꜰuck it', birthYear: 1990 }, 'displayName'],
    ['non-ASCII digits', { displayName: 'Moss ١٢', birthYear: 1990 }, 'displayName'],
  ])('rejects %s with 400', async (_, body, field) => {
    const cookie = await signIn();
    const res = await post('/api/me/profile', body, { cookie });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ field });
  });

  it('saves the trimmed name and birth year, visible in /api/me', async () => {
    const cookie = await signIn();
    expect((await post('/api/me/profile', { displayName: '  Moss.Back_1 ', birthYear: 1995 }, { cookie })).status).toBe(200);
    const me = (await (await app.request(`${ORIGIN}/api/me`, { headers: { cookie } }, env)).json()) as Record<string, unknown>;
    expect(me).toMatchObject({ displayName: 'Moss.Back_1', birthYear: 1995, profileComplete: true });
  });

  it('stores a fullwidth name NFKC-normalized', async () => {
    const cookie = await signIn();
    expect((await post('/api/me/profile', { displayName: 'Ｍｏｓｓ Back', birthYear: 1995 }, { cookie })).status).toBe(200);
    expect(db.prepare('select display_name from players').get()).toEqual({ display_name: 'Moss Back' });
  });

  it('accepts a decomposed accent and stores it composed', async () => {
    const cookie = await signIn();
    expect((await post('/api/me/profile', { displayName: 'Zoe\u0308 B', birthYear: 1995 }, { cookie })).status).toBe(200);
    expect(db.prepare('select display_name from players').get()).toEqual({ display_name: 'Zoë B' });
  });

  it('reads tier and crew from their tables', async () => {
    const cookie = await signIn();
    const { id } = (await (await app.request(`${ORIGIN}/api/me`, { headers: { cookie } }, env)).json()) as { id: string };
    db.exec(`insert into player_tiers (user_id, gym_id, tier, provisional) values ('${id}', 'sst', 'PRIME', 0)`);
    db.exec(`insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('c1', 'sst', 'Crew', 'ABC', '${id}', 0)`);
    db.exec(`insert into crew_members (crew_id, user_id, joined_at) values ('c1', '${id}', 0)`);
    const me = (await (await app.request(`${ORIGIN}/api/me`, { headers: { cookie } }, env)).json()) as Record<string, unknown>;
    expect(me).toMatchObject({ tier: { tier: 'PRIME', provisional: false }, crewId: 'c1' });
  });
});

describe('Better Auth surface', () => {
  it('has no email/password sign-up', async () => {
    const res = await post('/api/auth/sign-up/email', { email: 'x@example.com', password: 'password1234', name: 'X Y' });
    expect(res.status).not.toBe(200);
    expect(db.prepare('select count(*) as n from user').get()).toEqual({ n: 0 });
  });

  it('serves get-session and signs out with the preview cookie', async () => {
    const cookie = await signIn();
    const s = await app.request(`${ORIGIN}/api/auth/get-session`, { headers: { cookie } }, env);
    expect(((await s.json()) as { user: { name: string } }).user.name).toBe('Test Climber');
    const out = await post('/api/auth/sign-out', {}, { cookie });
    expect(out.status).toBe(200);
    expect((await app.request(`${ORIGIN}/api/me`, { headers: { cookie } }, env)).status).toBe(401);
  });
});

describe('Better Auth routes VEKT does not use', () => {
  it.each([
    ['POST', '/api/auth/update-user', { name: 'unmoderated', image: 'https://evil.example/x.png' }],
    ['POST', '/api/auth/change-email', { newEmail: 'x@example.com' }],
    ['POST', '/api/auth/delete-user', {}],
    ['POST', '/api/auth/update-session', {}],
    ['POST', '/api/auth/sign-in/email', { email: 'x@example.com', password: 'password1234' }],
    ['GET', '/api/auth/list-sessions', undefined],
    ['GET', '/api/auth/reset-password/abc', undefined],
  ])('%s %s → 404 even when signed in', async (method, path, body) => {
    const cookie = await signIn();
    const res =
      method === 'POST'
        ? await post(path, body, { cookie })
        : await app.request(`${ORIGIN}${path}`, { headers: { cookie } }, env);
    expect(res.status).toBe(404);
    expect(db.prepare('select name, image from user').get()).toEqual({ name: 'Test Climber', image: null });
  });
});

describe('requirePlayer', () => {
  const probe = new Hono<{ Bindings: Env }>();
  probe.get('/probe', async (c) => c.json(await requirePlayer(c)));
  const get = (cookie?: string) => probe.request(`${ORIGIN}/probe`, { headers: cookie ? { cookie } : {} }, env);

  it('is 401 without a session', async () => {
    expect((await get()).status).toBe(401);
  });

  it('is 403 profile_incomplete for a preview user who has not passed the age gate', async () => {
    const res = await get(await signIn());
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'profile_incomplete' });
  });

  it('is 403 profile_incomplete for a user with no players row', async () => {
    const cookie = await signIn();
    db.exec('delete from players');
    const res = await get(cookie);
    expect(res.status).toBe(403);
    const me = (await (await app.request(`${ORIGIN}/api/me`, { headers: { cookie } }, env)).json()) as Record<string, unknown>;
    expect(me).toMatchObject({ displayName: '', profileComplete: false });
  });

  it('returns {id, displayName} once the profile is saved', async () => {
    const cookie = await signIn();
    await post('/api/me/profile', { displayName: 'Moss Back', birthYear: 1990 }, { cookie });
    const res = await get(cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ displayName: 'Moss Back' });
  });
});
