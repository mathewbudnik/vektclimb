// POST /api/me/privacy: private mode (spec C1 safety and privacy).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LeagueBoardSchema } from '@vekt/shared';
import { app } from '../src/index';
import { fixture, type Fixture } from './sets-fixture';

const THIS_MON = Date.UTC(2026, 10, 23, 6); // Mon 23 Nov 00:00 CST
const NOW = THIS_MON + 2 * 86_400_000 + 18 * 3_600_000; // Wed 12:00 CST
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
      headers: { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': `10.9.0.${++ip}`, ...(cookie ? { cookie } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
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

describe('POST /api/me/privacy', () => {
  it('turning the name off shows A climber on the public league board', async () => {
    const me = await player('Mat');
    f.db.exec(`insert into league_members (gym_id, week_start, user_id, floor, group_no) values ('sst', ${THIS_MON}, '${me.id}', 0, 0)`);
    f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('x1', '${me.id}', 'sst', 10, 'send', 'r1', ${NOW - 3_600_000})`);
    const names = async () => LeagueBoardSchema.parse(await (await call('GET', '/api/gyms/sst/league')).json()).rows.map((r) => r.displayName);
    expect(await names()).toEqual(['Mat']);

    const res = await call('POST', '/api/me/privacy', { showName: false }, me.cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(await names()).toEqual(['A climber']);

    expect((await call('POST', '/api/me/privacy', { showName: true }, me.cookie)).status).toBe(200);
    expect(await names()).toEqual(['Mat']);
  });

  it('GET /api/me reports showName', async () => {
    const me = await player('Mat');
    const get = async () => ((await (await call('GET', '/api/me', undefined, me.cookie)).json()) as { showName: boolean }).showName;
    expect(await get()).toBe(true);
    await call('POST', '/api/me/privacy', { showName: false }, me.cookie);
    expect(await get()).toBe(false);
  });

  it('privateAccount alone sets the column and GET /api/me reads it', async () => {
    const me = await player('Mat');
    const get = async () => ((await (await call('GET', '/api/me', undefined, me.cookie)).json()) as { privateAccount: boolean; showName: boolean });
    expect(await get()).toMatchObject({ privateAccount: false, showName: true });
    const res = await call('POST', '/api/me/privacy', { privateAccount: true }, me.cookie);
    expect(res.status).toBe(200);
    expect(f.db.prepare('select private_account p, show_name s from players where id = ?').get(me.id)).toEqual({ p: 1, s: 1 });
    expect(await get()).toMatchObject({ privateAccount: true, showName: true });
  });

  it('showName and privateAccount in one body set both', async () => {
    const me = await player('Mat');
    expect((await call('POST', '/api/me/privacy', { showName: false, privateAccount: true }, me.cookie)).status).toBe(200);
    expect(f.db.prepare('select private_account p, show_name s from players where id = ?').get(me.id)).toEqual({ p: 1, s: 0 });
  });

  it('400 on a bad privateAccount, field named; 400 on an empty body, field showName', async () => {
    const me = await player('Mat');
    const bad = await call('POST', '/api/me/privacy', { privateAccount: 'yes' }, me.cookie);
    expect(bad.status).toBe(400);
    expect(await bad.json()).toEqual({ error: 'invalid', field: 'privateAccount' });
    const empty = await call('POST', '/api/me/privacy', {}, me.cookie);
    expect(empty.status).toBe(400);
    expect(await empty.json()).toEqual({ error: 'invalid', field: 'showName' });
    expect(f.db.prepare('select private_account p from players where id = ?').get(me.id)).toEqual({ p: 0 });
  });

  it('400 on a non-boolean showName', async () => {
    const me = await player('Mat');
    for (const body of [{ showName: 'no' }, {}, { showName: 0 }]) {
      expect((await call('POST', '/api/me/privacy', body, me.cookie)).status).toBe(400);
    }
  });

  it('401 when signed out', async () => {
    expect((await call('POST', '/api/me/privacy', { showName: false })).status).toBe(401);
  });
});

describe('POST /api/me/delete and /api/me/restore', () => {
  const DAY = 86_400_000;
  const board = async () => LeagueBoardSchema.parse(await (await call('GET', '/api/gyms/sst/league')).json()).rows.map((r) => r.displayName);
  const signIn = async (name: string) => {
    const res = await call('POST', '/api/auth/preview', { key: 'a'.repeat(32), name });
    return res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  };
  const onBoard = (id: string) => {
    f.db.exec(`insert into league_members (gym_id, week_start, user_id, floor, group_no) values ('sst', ${THIS_MON}, '${id}', 0, 0)`);
    f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('x-${id}', '${id}', 'sst', 10, 'send', 'r1', ${NOW - 3_600_000})`);
  };

  it('delete signs the player out and hides their name', async () => {
    const me = await player('Mat');
    onBoard(me.id);
    expect(await board()).toEqual(['Mat']);

    const res = await call('POST', '/api/me/delete', undefined, me.cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(f.db.prepare('select deleted_at from players where id = ?').get(me.id)).toEqual({ deleted_at: NOW });
    expect(f.db.prepare('select count(*) n from session where user_id = ?').get(me.id)).toEqual({ n: 0 });
    expect((await call('GET', '/api/me', undefined, me.cookie)).status).toBe(401);
    expect(await board()).toEqual(['A climber']);
  });

  it('delete stops a setter\'s push devices at once', async () => {
    const me = await player('Mat');
    f.db.exec(`insert into setter_push_subs (id, user_id, apns_token, created_at) values ('sps1', '${me.id}', 'tok1', ${NOW})`);
    await call('POST', '/api/me/delete', undefined, me.cookie);
    expect(f.db.prepare('select count(*) n from setter_push_subs where user_id = ?').get(me.id)).toEqual({ n: 0 });
  });

  it('a deleted player who signs back in sees deletedAt, and every other route is 403 deleted', async () => {
    const me = await player('Mat');
    await call('POST', '/api/me/delete', undefined, me.cookie);
    const cookie = await signIn('Mat');
    const res = await call('GET', '/api/me', undefined, cookie);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { deletedAt: number | null }).deletedAt).toBe(NOW);
    const blocked = await call('POST', '/api/me/privacy', { showName: false }, cookie);
    expect(blocked.status).toBe(403);
    expect(await blocked.json()).toEqual({ error: 'deleted' });
    expect((await call('GET', '/api/me/export', undefined, cookie)).status).toBe(403);
    expect((await call('POST', '/api/me/profile', { displayName: 'Other', birthYear: 1990 }, cookie)).status).toBe(403);
  });

  it('restore within 30 days brings the name back', async () => {
    const me = await player('Mat');
    onBoard(me.id);
    await call('POST', '/api/me/delete', undefined, me.cookie);
    vi.setSystemTime(NOW + 29 * DAY);
    const cookie = await signIn('Mat');
    const res = await call('POST', '/api/me/restore', undefined, cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(f.db.prepare('select deleted_at from players where id = ?').get(me.id)).toEqual({ deleted_at: null });
    expect(((await (await call('GET', '/api/me', undefined, cookie)).json()) as { deletedAt: number | null }).deletedAt).toBeNull();
    vi.setSystemTime(NOW);
    expect(await board()).toEqual(['Mat']);
  });

  it('restore clears the push baseline so old items are not pushed', async () => {
    const me = await player('Mat');
    f.db.prepare('update players set push_baseline_at = ? where id = ?').run(NOW - DAY, me.id);
    await call('POST', '/api/me/delete', undefined, me.cookie);
    vi.setSystemTime(NOW + DAY);
    const cookie = await signIn('Mat');
    expect((await call('POST', '/api/me/restore', undefined, cookie)).status).toBe(200);
    expect(f.db.prepare('select push_baseline_at b from players where id = ?').get(me.id)).toEqual({ b: null });
  });

  it('restore after 30 days is 410', async () => {
    const me = await player('Mat');
    await call('POST', '/api/me/delete', undefined, me.cookie);
    vi.setSystemTime(NOW + 30 * DAY);
    const cookie = await signIn('Mat');
    const res = await call('POST', '/api/me/restore', undefined, cookie);
    expect(res.status).toBe(410);
    expect(await res.json()).toEqual({ error: 'gone' });
    expect(f.db.prepare('select deleted_at from players where id = ?').get(me.id)).toEqual({ deleted_at: NOW });
  });

  it('an unfinished profile (a players row, no birth year) can be deleted: hidden at once, signed out, purged later', async () => {
    const cookie = await signIn('Nia');
    const { id } = f.db.prepare('select id from user where name = ?').get('Nia') as { id: string };
    const res = await call('POST', '/api/me/delete', undefined, cookie);
    expect(res.status).toBe(200);
    expect(f.db.prepare('select deleted_at from players where id = ?').get(id)).toEqual({ deleted_at: NOW });
    expect(f.db.prepare('select count(*) n from session where user_id = ?').get(id)).toEqual({ n: 0 });
  });

  it('an account with no players row at all (an Apple or Google sign-in that never made a profile) is deleted at once', async () => {
    const cookie = await signIn('Oli');
    const { id } = f.db.prepare('select id from user where name = ?').get('Oli') as { id: string };
    f.db.prepare('delete from players where id = ?').run(id);
    f.db.exec(`insert into setter_push_subs (id, user_id, apns_token, created_at) values ('sps2', '${id}', 'tok2', ${NOW})`);
    f.db.exec(`insert into setter_staff (id, gym_id, email, user_id, name, role, added_at) values ('st1', 'sst', 'oli@example.com', '${id}', 'Oli', 'setter', ${NOW})`);
    const res = await call('POST', '/api/me/delete', undefined, cookie);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    for (const t of ['user where id', 'session where user_id', 'account where user_id', 'setter_push_subs where user_id']) {
      expect(f.db.prepare(`select count(*) n from ${t} = ?`).get(id)).toEqual({ n: 0 });
    }
    expect(f.db.prepare('select user_id from setter_staff where id = ?').get('st1')).toEqual({ user_id: null });
    expect((await call('GET', '/api/me', undefined, cookie)).status).toBe(401);
  });

  it('401 when signed out', async () => {
    expect((await call('POST', '/api/me/delete')).status).toBe(401);
    expect((await call('POST', '/api/me/restore')).status).toBe(401);
  });
});
