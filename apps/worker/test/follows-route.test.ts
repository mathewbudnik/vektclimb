// Follow, unfollow and list who you follow (the Feed). Refusals share one 404 so they never say why.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FollowingSchema } from '@vekt/shared';
import { app } from '../src/index';
import { NOW, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  const room = { getState: async () => ({ layers: [], asOf: NOW, version: 1 }), crewChanged: vi.fn(async () => {}), forgetNames: async () => {} };
  (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.7.0.${++ip}`, ...(cookie ? { cookie } : {}) },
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

const json = async <T = Record<string, unknown>>(r: Response) => (await r.json()) as T;
const follow = (by: P, who: string) => call('POST', `/api/follows/${who}`, undefined, by.cookie);
const unfollow = (by: P, who: string) => call('DELETE', `/api/follows/${who}`, undefined, by.cookie);
const following = async (p: P) => FollowingSchema.parse(await json(await call('GET', '/api/me/following', undefined, p.cookie)));
const rows = () => f.db.prepare('select follower_id, followee_id from follows').all();
const shape = async (r: Response) => ({ status: r.status, body: await r.json() });
async function crewOf(...ps: P[]) {
  const { inviteCode } = await json<{ inviteCode: string }>(await call('POST', '/api/crews', { name: 'Crux Club' }, ps[0]!.cookie));
  for (const p of ps.slice(1)) expect((await call('POST', '/api/crews/join', { inviteCode }, p.cookie)).status).toBe(200);
}

describe('follows', () => {
  it('follow lists the person; a second follow is still one row', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    expect((await follow(a, b.id)).status).toBe(200);
    expect((await follow(a, b.id)).status).toBe(200);
    expect(rows()).toHaveLength(1);
    const { people } = await following(a);
    expect(people).toHaveLength(1);
    expect(people[0]).toMatchObject({ userId: b.id, name: 'Bo', grade: null, followable: true, following: true });
  });

  it('unfollow removes the row and is idempotent', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    expect((await unfollow(a, b.id)).status).toBe(200);
    expect((await unfollow(a, b.id)).status).toBe(200);
    expect(rows()).toHaveLength(0);
    expect((await following(a)).people).toEqual([]);
  });

  it('refuses yourself, a character, a deleted account, a block and a hidden-name stranger with the same 404', async () => {
    const a = await player('Ada');
    const blocked = await player('Blake');
    const hidden = await player('Hana');
    const gone = await player('Gone');
    f.db.exec(`update players set show_name = 0 where id = '${hidden.id}'`);
    f.db.exec(`update players set deleted_at = ${NOW} where id = '${gone.id}'`);
    f.db.exec(`insert into players (id, display_name, is_character) values ('char-1', 'Vesper', 1)`);
    await call('POST', '/api/blocks', { userId: blocked.id }, a.cookie);
    const missing = await shape(await follow(a, 'no-such-player'));
    expect(missing.status).toBe(404);
    for (const id of [a.id, 'char-1', gone.id, blocked.id, hidden.id]) expect(await shape(await follow(a, id))).toEqual(missing);
    expect(await shape(await follow(blocked, a.id))).toEqual(missing);
    expect(rows()).toHaveLength(0);
  });

  it('a hidden-name crewmate can be followed; a follow made before the switch is kept', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    await crewOf(a, b);
    f.db.exec(`update players set show_name = 0 where id = '${b.id}'`);
    expect((await follow(a, b.id)).status).toBe(200);
    await follow(c, a.id);
    f.db.exec(`update players set show_name = 0 where id = '${a.id}'`);
    expect((await following(c)).people.map((p) => p.userId)).toEqual([a.id]);
    expect((await following(c)).people[0]!.name).toBe('A climber');
  });

  it('a name under a moderation hold cannot gain followers outside its crew (Ruling E)', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    await crewOf(a, b);
    for (const p of [b, c]) f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('player', '${p.id}', ${NOW})`);
    expect((await follow(a, c.id)).status).toBe(404);
    expect((await follow(a, b.id)).status).toBe(200);
    expect((await following(a)).people).toEqual([expect.objectContaining({ userId: b.id, name: 'A climber', ink: null, followable: true })]);
    f.db.exec(`update moderation_holds set resolved_at = ${NOW} where target_id = '${c.id}'`);
    expect((await follow(a, c.id)).status).toBe(200);
  });

  it('a followed climber with no ink of their own shows their default ink', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    f.db.exec(`update players set ink = null where id = '${b.id}'`);
    await follow(a, b.id);
    expect((await following(a)).people[0]!.ink).not.toBeNull();
  });

  it('a block deletes follows both ways', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    await follow(b, a.id);
    expect(rows()).toHaveLength(2);
    expect((await call('POST', '/api/blocks', { userId: b.id }, a.cookie)).status).toBe(200);
    expect(rows()).toHaveLength(0);
  });
});
