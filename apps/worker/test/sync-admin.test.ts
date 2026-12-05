// The sync's owner-facing parts: the alert reaches only the owner's devices, and /api/admin/sync is owner-only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { app } from '../src/index';
import { notifyOwner, syncStateKey } from '../src/sync/scheduled';
import { fixture, type Fixture } from './sets-fixture';

const { sendPush } = vi.hoisted(() => ({ sendPush: vi.fn() }));
vi.mock('../src/push/webpush', () => ({ sendPush }));

let f: Fixture;
beforeEach(() => {
  f = fixture();
  sendPush.mockReset();
  sendPush.mockResolvedValue('ok');
});
afterEach(() => vi.restoreAllMocks());

const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  app.request(
    path,
    { method, headers: { 'content-type': 'application/json', origin: 'http://localhost', ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) },
    f.env,
  );

async function player(name: string) {
  const res = await call('POST', 'http://localhost/api/auth/preview', { key: 'a'.repeat(32), name });
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  await call('POST', 'http://localhost/api/me/profile', { displayName: name, birthYear: 1990 }, cookie);
  const { id } = f.db.prepare('select id from players where display_name = ?').get(name) as { id: string };
  const { email } = f.db.prepare('select email from user where id = ?').get(id) as { email: string };
  return { cookie, id, email };
}
const subscribe = (user: string, device: string) =>
  f.db.exec(`insert into push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at)
    values ('ps-${device}', '${user}', 'https://push.example.invalid/${device}', 'key', 'secret', 0)`);

describe('sync owner alert', () => {
  it('goes to every device of an owner-listed account and no one else', async () => {
    const owner = await player('Owner');
    const other = await player('Other');
    subscribe(owner.id, 'owner-phone');
    subscribe(owner.id, 'owner-laptop');
    subscribe(other.id, 'other-phone');
    f.env.OWNER_EMAILS = ` ${owner.email.toUpperCase()} `;
    await notifyOwner(f.env, 'Silver Street: set sync is failing.', 1);
    const sent = sendPush.mock.calls.map(([, sub, payload]) => [sub.endpoint, payload.body, payload.tag]);
    expect(sent.sort()).toEqual([
      ['https://push.example.invalid/owner-laptop', 'Silver Street: set sync is failing.', 'sync-health'],
      ['https://push.example.invalid/owner-phone', 'Silver Street: set sync is failing.', 'sync-health'],
    ]);
  });

  it('does nothing without an owner list', async () => {
    const owner = await player('Owner');
    subscribe(owner.id, 'owner-phone');
    await notifyOwner(f.env, 'x', 1);
    expect(sendPush).not.toHaveBeenCalled();
  });
});

describe('GET /api/admin/sync', () => {
  it('is a 404 for anyone not on the owner list', async () => {
    const other = await player('Other');
    expect((await call('GET', 'http://localhost/api/admin/sync', undefined, other.cookie)).status).toBe(404);
    f.env.OWNER_EMAILS = 'someone@example.invalid';
    expect((await call('GET', 'http://localhost/api/admin/sync', undefined, other.cookie)).status).toBe(404);
  });

  it('shows the owner each gym\'s last check and runs, and never a token', async () => {
    const owner = await player('Owner');
    f.env.OWNER_EMAILS = owner.email;
    f.env.PLASTIC_REFRESH_TOKEN = 'the-secret';
    await f.env.BLOBS.put(syncStateKey('sst'), JSON.stringify({ checkedAt: 5, fullAt: 4, fingerprint: 'fp' }));
    await f.env.BLOBS.put('plastic/bearer', JSON.stringify({ token: 'the-bearer', until: 9, secret: 'x' }));
    f.db.exec(`insert into sync_runs (id, source, started_at, ok, summary_json) values ('r1', 'plastic:sst', 4, 1, '{"resets":1}')`);
    const res = await call('GET', 'http://localhost/api/admin/sync', undefined, owner.cookie);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain('the-secret');
    expect(text).not.toContain('the-bearer');
    const body = JSON.parse(text) as { enabled: boolean; gyms: { slug: string; checkedAt: number | null; runs: { ok: boolean; summary: unknown }[] }[] };
    expect(body.enabled).toBe(true);
    expect(body.gyms.map((g) => g.slug)).toEqual(['sst', 'memorial', 'katy']);
    expect(body.gyms[0]).toMatchObject({ checkedAt: 5, runs: [{ ok: true, summary: { resets: 1 } }] });
    expect(body.gyms[1]).toMatchObject({ checkedAt: null, runs: [] });
  });
});
