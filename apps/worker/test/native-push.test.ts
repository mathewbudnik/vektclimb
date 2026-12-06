// Native iOS push (spec 2026-12-06 §4): APNs device tokens, the APNs sender, and the sweep's fan-out to them.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../src/index';
import { apnsJwt, sendApns } from '../src/push/apns';
import { pushSweep } from '../src/push/sweep';
import { purgeDeleted } from '../src/purge';
import { DAY, NOW, addPlayer, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
const MIN = 60_000;
const TOKEN_A = 'a'.repeat(64);
const TOKEN_B = 'b'.repeat(64);
let f: Fixture;
let ip = 0;

const b64urlJson = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

/** A throwaway P-256 key as the .p8 PEM Apple hands out, plus its public half to check signatures. */
async function testKey(): Promise<{ pem: string; publicKey: CryptoKey }> {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const der = Buffer.from((await crypto.subtle.exportKey('pkcs8', pair.privateKey)) as ArrayBuffer).toString('base64');
  return { pem: `-----BEGIN PRIVATE KEY-----\n${der.match(/.{1,64}/g)!.join('\n')}\n-----END PRIVATE KEY-----`, publicKey: pair.publicKey };
}

async function withApns(env: Fixture['env'], pem: string, apnsEnv = 'development') {
  Object.assign(env, { APNS_KEY_ID: 'KEY123', APNS_TEAM_ID: 'TEAM456', APNS_PRIVATE_KEY: pem, APNS_TOPIC: 'com.vektclimb.app', APNS_ENV: apnsEnv });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.9.0.${++ip}`, ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    f.env,
  );

async function player(name: string) {
  const res = await call('POST', '/api/auth/preview', { key: 'a'.repeat(32), name });
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await call('POST', '/api/me/profile', { displayName: name, birthYear: 1990 }, cookie);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  return { cookie, id };
}

const tokens = () => f.db.prepare('select token, player_id, platform from native_push_tokens order by token').all();
const addToken = (playerId: string, token: string) =>
  f.db.exec(`insert into native_push_tokens (token, player_id, platform, created_at) values ('${token}', '${playerId}', 'ios', 0)`);

describe('/api/push/native', () => {
  it('registers a token for the signed-in player, and a second sign-in moves it', async () => {
    const a = await player('Ada');
    const b = await player('Bea');
    expect((await call('POST', '/api/push/native', { token: TOKEN_A, platform: 'ios' }, a.cookie)).status).toBe(200);
    expect(tokens()).toEqual([{ token: TOKEN_A, player_id: a.id, platform: 'ios' }]);
    await call('POST', '/api/push/native', { token: TOKEN_A, platform: 'ios' }, b.cookie);
    expect(tokens()).toEqual([{ token: TOKEN_A, player_id: b.id, platform: 'ios' }]);
  });

  it('counts native tokens as devices in /api/me', async () => {
    const a = await player('Ada');
    await call('POST', '/api/push/native', { token: TOKEN_A, platform: 'ios' }, a.cookie);
    const me = (await (await call('GET', '/api/me', undefined, a.cookie)).json()) as { push: { devices: number } };
    expect(me.push.devices).toBe(1);
  });

  it('stores an upper-case token lower-cased, and releases it either way', async () => {
    const a = await player('Ada');
    await call('POST', '/api/push/native', { token: TOKEN_A.toUpperCase(), platform: 'ios' }, a.cookie);
    await call('POST', '/api/push/native', { token: TOKEN_A, platform: 'ios' }, a.cookie);
    expect(tokens()).toEqual([{ token: TOKEN_A, player_id: a.id, platform: 'ios' }]);
    await call('POST', '/api/push/native/release', { token: TOKEN_A.toUpperCase() }, a.cookie);
    expect(tokens()).toEqual([]);
  });

  it('refuses a token that is not hex, another platform, and a caller who is not signed in', async () => {
    const a = await player('Ada');
    expect((await call('POST', '/api/push/native', { token: 'zz/../x', platform: 'ios' }, a.cookie)).status).toBe(400);
    expect((await call('POST', '/api/push/native', { token: TOKEN_A, platform: 'android' }, a.cookie)).status).toBe(400);
    expect((await call('POST', '/api/push/native', { token: TOKEN_A, platform: 'ios' })).status).toBe(401);
    expect(tokens()).toEqual([]);
  });

  it('release drops only the caller’s own token', async () => {
    const a = await player('Ada');
    const b = await player('Bea');
    await call('POST', '/api/push/native', { token: TOKEN_A, platform: 'ios' }, a.cookie);
    await call('POST', '/api/push/native', { token: TOKEN_B, platform: 'ios' }, b.cookie);
    expect((await call('POST', '/api/push/native/release', { token: TOKEN_B }, a.cookie)).status).toBe(200);
    expect(tokens()).toHaveLength(2);
    await call('POST', '/api/push/native/release', { token: TOKEN_A }, a.cookie);
    expect(tokens()).toEqual([{ token: TOKEN_B, player_id: b.id, platform: 'ios' }]);
  });

  it('a first device of any kind re-baselines; a second kind does not', async () => {
    const a = await player('Ada');
    f.db.exec(`update players set push_baseline_at = 1 where id = '${a.id}'`);
    await call('POST', '/api/push/native', { token: TOKEN_A, platform: 'ios' }, a.cookie);
    expect(f.db.prepare('select push_baseline_at b from players where id = ?').get(a.id)).toEqual({ b: null });
    f.db.exec(`update players set push_baseline_at = 1 where id = '${a.id}'`);
    await call('POST', '/api/push/subscribe', { endpoint: 'https://fcm.googleapis.com/fcm/send/1', keys: { p256dh: 'p', auth: 'a' } }, a.cookie);
    expect(f.db.prepare('select push_baseline_at b from players where id = ?').get(a.id)).toEqual({ b: 1 });
  });
});

describe('apnsJwt', () => {
  it('is an ES256 JWT with header {alg, kid} and claims {iss, iat}, signed by the key', async () => {
    const { pem, publicKey } = await testKey();
    await withApns(f.env, pem);
    const jwt = await apnsJwt(f.env, NOW);
    const [h, c, s] = jwt.split('.') as [string, string, string];
    expect(b64urlJson(h)).toEqual({ alg: 'ES256', kid: 'KEY123' });
    expect(b64urlJson(c)).toEqual({ iss: 'TEAM456', iat: Math.floor(NOW / 1000) });
    const ok = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      publicKey,
      Buffer.from(s, 'base64url'),
      new TextEncoder().encode(`${h}.${c}`),
    );
    expect(ok).toBe(true);
  });

  it('signs once when several sends start together on a cold isolate', async () => {
    const { pem } = await testKey();
    await withApns(f.env, pem);
    const [one, two, three] = await Promise.all([apnsJwt(f.env, NOW), apnsJwt(f.env, NOW), apnsJwt(f.env, NOW)]);
    expect(two).toBe(one);
    expect(three).toBe(one);
  });

  it('is reused for 50 minutes, then signed again', async () => {
    const { pem } = await testKey();
    await withApns(f.env, pem);
    const first = await apnsJwt(f.env, NOW + 1);
    expect(await apnsJwt(f.env, NOW + 1 + 49 * MIN)).toBe(first);
    const later = await apnsJwt(f.env, NOW + 1 + 51 * MIN);
    expect(later).not.toBe(first);
    expect(b64urlJson(later.split('.')[1]!).iat).toBe(Math.floor((NOW + 1 + 51 * MIN) / 1000));
  });
});

describe('sendApns', () => {
  const payload = { title: 'VEKT', body: 'Ana took The Arch', url: '/?wall=w1', tag: 'wall' };

  it('posts the alert to the sandbox host with the APNs headers', async () => {
    const { pem } = await testKey();
    await withApns(f.env, pem);
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    expect(await sendApns(f.env, TOKEN_A, payload)).toBe('ok');
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`https://api.sandbox.push.apple.com/3/device/${TOKEN_A}`);
    const headers = new Headers(init.headers);
    expect(headers.get('apns-topic')).toBe('com.vektclimb.app');
    expect(headers.get('apns-push-type')).toBe('alert');
    expect(headers.get('apns-priority')).toBe('10');
    expect(headers.get('authorization')).toMatch(/^bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    expect(JSON.parse(init.body as string)).toEqual({ aps: { alert: { title: 'VEKT', body: 'Ana took The Arch' }, sound: 'default' }, url: '/?wall=w1' });
  });

  it('uses the production host when APNS_ENV is production', async () => {
    const { pem } = await testKey();
    await withApns(f.env, pem, 'production');
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    await sendApns(f.env, TOKEN_A, payload);
    expect(fetch.mock.calls[0]![0]).toBe(`https://api.push.apple.com/3/device/${TOKEN_A}`);
  });

  it('answers gone for 410 and for 400 BadDeviceToken, error otherwise, and never throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { pem } = await testKey();
    await withApns(f.env, pem);
    const answer = (status: number, reason?: string) =>
      vi.stubGlobal('fetch', vi.fn(async () => new Response(reason ? JSON.stringify({ reason }) : null, { status })));
    answer(410, 'Unregistered');
    expect(await sendApns(f.env, TOKEN_A, payload)).toBe('gone');
    answer(400, 'BadDeviceToken');
    expect(await sendApns(f.env, TOKEN_A, payload)).toBe('gone');
    answer(400, 'BadTopic');
    expect(await sendApns(f.env, TOKEN_A, payload)).toBe('error');
    answer(500);
    expect(await sendApns(f.env, TOKEN_A, payload)).toBe('error');
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new Error('network'))));
    expect(await sendApns(f.env, TOKEN_A, payload)).toBe('error');
  });

  it('logs a send that throws by error name and message only, never the token, URL or key', async () => {
    const { pem } = await testKey();
    await withApns(f.env, pem);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError(`connect failed for https://api.sandbox.push.apple.com/3/device/${TOKEN_A}`))));
    expect(await sendApns(f.env, TOKEN_A, payload)).toBe('error');
    expect(warn).toHaveBeenCalledOnce();
    const line = String(warn.mock.calls[0]![0]);
    expect(line).toContain('TypeError');
    expect(line).toContain('connect failed');
    expect(line).not.toContain(TOKEN_A);
    expect(line).not.toContain('/3/device/');
    expect(line).not.toContain('PRIVATE KEY');
  });

  it('logs a key that will not import', async () => {
    await withApns(f.env, '-----BEGIN PRIVATE KEY-----\nbm90IGEga2V5\n-----END PRIVATE KEY-----');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal('fetch', vi.fn());
    expect(await sendApns(f.env, TOKEN_A, payload)).toBe('error');
    expect(warn).toHaveBeenCalledOnce();
    expect(String(warn.mock.calls[0]![0])).not.toContain('bm90IGEga2V5');
  });

  it('does nothing while the APNs secrets are unset', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    expect(await sendApns(f.env, TOKEN_A, payload)).toBe('error');
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('pushSweep to native tokens', () => {
  let seq = 0;
  const lost = (user: string, prev: string, at: number) =>
    f.db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at)
      values ('ne${++seq}', 'sst', 'w1:BASE', 'w1', 'wall', 'BASE', 'lost', '${user}', '${prev}', ${at})`);

  beforeEach(() => {
    addPlayer(f.db, 'me', 'Mat');
    addPlayer(f.db, 'ana', 'Ana');
    f.db.exec(`update players set home_gym_id = 'sst', push_baseline_at = 1 where id = 'me'`);
  });

  it('sends a native-only player the composed push when the APNs secrets are set', async () => {
    const { pem } = await testKey();
    await withApns(f.env, pem);
    addToken('me', TOKEN_A);
    lost('me', 'ana', NOW - MIN);
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    expect(await pushSweep(f.env, NOW)).toEqual({ players: 1, sent: 1 });
    expect(fetch).toHaveBeenCalledOnce();
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain(`/3/device/${TOKEN_A}`);
    expect(JSON.parse(init.body as string).aps.alert.body).toBe('Ana took The Arch');
  });

  it('skips native tokens while the APNs secrets are unset', async () => {
    addToken('me', TOKEN_A);
    lost('me', 'ana', NOW - MIN);
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    expect(await pushSweep(f.env, NOW)).toEqual({ players: 0, sent: 0 });
    expect(fetch).not.toHaveBeenCalled();
    expect(tokens()).toHaveLength(1);
  });

  it('deletes a token APNs answers 410 for', async () => {
    const { pem } = await testKey();
    await withApns(f.env, pem);
    addToken('me', TOKEN_A);
    addToken('me', TOKEN_B);
    lost('me', 'ana', NOW - MIN);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => new Response(null, { status: url.endsWith(TOKEN_A) ? 410 : 200 })),
    );
    expect(await pushSweep(f.env, NOW)).toEqual({ players: 1, sent: 1 });
    expect(tokens()).toEqual([{ token: TOKEN_B, player_id: 'me', platform: 'ios' }]);
  });
});

describe('purge', () => {
  it('removes a purged player’s native tokens', async () => {
    addPlayer(f.db, 'gone', 'Gone');
    addPlayer(f.db, 'stays', 'Stays');
    addToken('gone', TOKEN_A);
    addToken('stays', TOKEN_B);
    f.db.exec(`update players set deleted_at = ${NOW - 31 * DAY} where id = 'gone'`);
    expect(await purgeDeleted(f.env, NOW)).toEqual({ purged: 1 });
    expect(tokens()).toEqual([{ token: TOKEN_B, player_id: 'stays', platform: 'ios' }]);
  });
});

describe('export', () => {
  it('lists your native push devices by platform and date, never the token', async () => {
    const a = await player('Ada');
    await call('POST', '/api/push/native', { token: TOKEN_A, platform: 'ios' }, a.cookie);
    const res = await call('GET', '/api/me/export', undefined, a.cookie);
    const text = await res.text();
    expect(JSON.parse(text).pushDevices).toEqual([{ platform: 'ios', createdAt: NOW }]);
    expect(text).not.toContain(TOKEN_A);
  });
});

describe('sync owner alert', () => {
  it('also goes to the owner’s iOS devices when APNs is set up', async () => {
    const { notifyOwner } = await import('../src/sync/scheduled');
    const owner = await player('Owner');
    const { email } = f.db.prepare('select email from user where id = ?').get(owner.id) as { email: string };
    addToken(owner.id, TOKEN_A);
    f.env.OWNER_EMAILS = email;
    const fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', fetch);
    await notifyOwner(f.env, 'Silver Street: set sync is failing.', NOW);
    expect(fetch).not.toHaveBeenCalled(); // no APNs secrets yet
    const { pem } = await testKey();
    await withApns(f.env, pem);
    await notifyOwner(f.env, 'Silver Street: set sync is failing.', NOW);
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([`https://api.sandbox.push.apple.com/3/device/${TOKEN_A}`]);
  });
});
