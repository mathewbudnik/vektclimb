// /api/push: the VAPID key, subscribe and unsubscribe a browser, and the push switches (spec C2 push).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MeSchema } from '@vekt/shared';
import { app } from '../src/index';
import { NOW, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
const DEFAULTS = { wallTaken: true, newSet: true, league: true, crewSend: false, quiet: true, comment: true, reply: true, respect: true, follow: true, friendGrade: true };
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
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.8.0.${++ip}`, ...(cookie ? { cookie } : {}) },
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
type P = Awaited<ReturnType<typeof player>>;

const device = (n: number) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, keys: { p256dh: `p256-${n}`, auth: `auth-${n}` } });
const subscribe = (p: P, n: number) => call('POST', '/api/push/subscribe', device(n), p.cookie);
const unsubscribe = (p: P, n: number) => call('POST', '/api/push/unsubscribe', { endpoint: device(n).endpoint }, p.cookie);
const rows = () =>
  f.db.prepare('select user_id, endpoint, p256dh, auth from push_subscriptions order by endpoint').all() as {
    user_id: string; endpoint: string; p256dh: string; auth: string;
  }[];
const me = async (p: P) => MeSchema.parse(await (await call('GET', '/api/me', undefined, p.cookie)).json());
const baseline = (p: P) => (f.db.prepare('select push_baseline_at as b from players where id = ?').get(p.id) as { b: number | null }).b;

describe('/api/push', () => {
  it('key route returns the public key and null when unset', async () => {
    expect(await (await call('GET', '/api/push/key')).json()).toEqual({ publicKey: null });
    (f.env as { VAPID_PUBLIC_KEY?: string }).VAPID_PUBLIC_KEY = 'BPub';
    expect(await (await call('GET', '/api/push/key')).json()).toEqual({ publicKey: 'BPub' });
  });

  it('subscribe stores a device and me reports devices 1', async () => {
    const a = await player('Ada');
    expect((await me(a)).push).toEqual({ ...DEFAULTS, devices: 0 });
    const res = await subscribe(a, 1);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(rows()).toEqual([{ user_id: a.id, endpoint: device(1).endpoint, p256dh: 'p256-1', auth: 'auth-1' }]);
    // Subscribing the same browser again keeps one row.
    expect((await subscribe(a, 1)).status).toBe(200);
    expect((await me(a)).push.devices).toBe(1);
  });

  it('subscribe moves an endpoint from another player', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await subscribe(a, 1);
    const res = await call('POST', '/api/push/subscribe', { ...device(1), keys: { p256dh: 'new-p', auth: 'new-a' } }, b.cookie);
    expect(res.status).toBe(200);
    expect(rows()).toEqual([{ user_id: b.id, endpoint: device(1).endpoint, p256dh: 'new-p', auth: 'new-a' }]);
    expect((await me(a)).push.devices).toBe(0);
    expect((await me(b)).push.devices).toBe(1);
  });

  it('unsubscribe removes only my device', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await subscribe(a, 1);
    await subscribe(b, 2);
    // Someone else's endpoint is left alone, and a repeat is still ok.
    expect(await (await unsubscribe(a, 2)).json()).toEqual({ ok: true });
    expect(rows().map((r) => r.user_id)).toEqual([a.id, b.id]);
    expect(await (await unsubscribe(a, 1)).json()).toEqual({ ok: true });
    expect(await (await unsubscribe(a, 1)).json()).toEqual({ ok: true });
    expect(rows().map((r) => r.user_id)).toEqual([b.id]);
  });

  it('prefs saves a partial update and returns all ten', async () => {
    const a = await player('Ada');
    const res = await call('POST', '/api/push/prefs', { crewSend: true, quiet: false }, a.cookie);
    expect(res.status).toBe(200);
    const all = { ...DEFAULTS, crewSend: true, quiet: false };
    expect(await res.json()).toEqual(all);
    expect(await (await call('POST', '/api/push/prefs', { league: false }, a.cookie)).json()).toEqual({ ...all, league: false });
    expect((await me(a)).push).toEqual({ ...all, league: false, devices: 0 });
    expect((await call('POST', '/api/push/prefs', { league: 'no' }, a.cookie)).status).toBe(400);
  });

  it('the five social switches default on and round-trip; a bad value is 400', async () => {
    const a = await player('Ada');
    expect(await (await call('POST', '/api/push/prefs', {}, a.cookie)).json()).toMatchObject({ comment: true, reply: true, respect: true, follow: true, friendGrade: true });
    const off = await call('POST', '/api/push/prefs', { comment: false, reply: false, respect: false, follow: false, friendGrade: false }, a.cookie);
    expect(await off.json()).toEqual({ ...DEFAULTS, comment: false, reply: false, respect: false, follow: false, friendGrade: false });
    expect(f.db.prepare('select push_comment c, push_reply r, push_respect p, push_follow f, push_friend_grade g from players where id = ?').get(a.id)).toEqual({ c: 0, r: 0, p: 0, f: 0, g: 0 });
    expect(await (await call('POST', '/api/push/prefs', { friendGrade: true }, a.cookie)).json()).toMatchObject({ friendGrade: true, comment: false });
    const bad = await call('POST', '/api/push/prefs', { friendGrade: 'yes' }, a.cookie);
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: 'invalid', field: 'friendGrade' });
  });

  it('subscribe rejects a non-https endpoint with 400', async () => {
    const a = await player('Ada');
    const bad = [
      { ...device(1), endpoint: 'http://fcm.googleapis.com/fcm/send/1' },
      { ...device(1), endpoint: 'not a url' },
      { endpoint: device(1).endpoint },
      { ...device(1), keys: { p256dh: '', auth: 'x' } },
    ];
    for (const body of bad) expect((await call('POST', '/api/push/subscribe', body, a.cookie)).status).toBe(400);
    expect(rows()).toEqual([]);
  });

  it('signed out is 401 on subscribe and prefs', async () => {
    expect((await call('POST', '/api/push/subscribe', device(1))).status).toBe(401);
    expect((await call('POST', '/api/push/prefs', { league: false })).status).toBe(401);
    expect((await call('POST', '/api/push/unsubscribe', { endpoint: device(1).endpoint })).status).toBe(401);
  });

  it('subscribing with no devices left clears the baseline; a second device leaves it', async () => {
    const a = await player('Ada');
    await subscribe(a, 1);
    f.db.prepare('update players set push_baseline_at = ? where id = ?').run(NOW, a.id); // the sweep baselined
    await subscribe(a, 2);
    expect(baseline(a)).toBe(NOW);
    await unsubscribe(a, 1);
    await unsubscribe(a, 2);
    await subscribe(a, 3);
    expect(baseline(a)).toBeNull();
  });

  it('the 11th device evicts the oldest', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await subscribe(b, 99);
    for (let n = 1; n <= 10; n++) {
      vi.setSystemTime(NOW + n * 1000);
      expect((await subscribe(a, n)).status).toBe(200);
    }
    // Re-subscribing a device it already has never evicts.
    vi.setSystemTime(NOW + 11_000);
    await subscribe(a, 5);
    expect((await me(a)).push.devices).toBe(10);
    vi.setSystemTime(NOW + 12_000);
    await subscribe(a, 11);
    expect((await me(a)).push.devices).toBe(10);
    const mine = rows().filter((r) => r.user_id === a.id).map((r) => r.endpoint);
    expect(mine).not.toContain(device(1).endpoint);
    expect(mine).toContain(device(11).endpoint);
    expect(mine).toContain(device(2).endpoint);
    // Someone else's device is untouched.
    expect((await me(b)).push.devices).toBe(1);
  });

  it('accepts each push service family and rejects any other host with 400', async () => {
    const a = await player('Ada');
    const good = [
      'https://fcm.googleapis.com/fcm/send/x',
      'https://updates.push.services.mozilla.com/wpush/v2/x',
      'https://web.push.apple.com/x',
      'https://wns2-by3p.notify.windows.com/w/?token=x',
    ];
    for (const endpoint of good) {
      expect((await call('POST', '/api/push/subscribe', { ...device(1), endpoint }, a.cookie)).status).toBe(200);
    }
    const bad = [
      'https://push.example.com/send/1',
      'https://evil.com/fcm.googleapis.com',
      'https://push.apple.com.evil.com/x',
      'https://notpush.apple.com/x',
      'http://web.push.apple.com/x',
    ];
    for (const endpoint of bad) {
      expect((await call('POST', '/api/push/subscribe', { ...device(1), endpoint }, a.cookie)).status).toBe(400);
    }
    expect(rows()).toHaveLength(4);
  });
});
