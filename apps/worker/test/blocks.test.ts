// Block (C1 safety): hides two players' social interactions from each other, both ways. Scores never change.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { InboxSchema, LeagueBoardSchema, type LayerStateDTO } from '@vekt/shared';
import { app } from '../src/index';
import { blockedWith } from '../src/blocks';
import { DAY, HOUR, NOW, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  const room = { getState: async () => ({ layers: [] as LayerStateDTO[], asOf: NOW, version: 1 }), crewChanged: vi.fn(async () => {}), forgetNames: async () => {} };
  (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 5 * DAY})`);
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, is_feature)
    values ('c1', 's1', 1, 0, 0, 'V3', 3, '#000', 1)`);
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.6.0.${++ip}`, ...(cookie ? { cookie } : {}) },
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
const block = (by: P, who: string) => call('POST', '/api/blocks', { userId: who }, by.cookie);
const unblock = (by: P, who: string) => call('DELETE', `/api/blocks/${who}`, undefined, by.cookie);
const react = (p: P, targetId: string, targetType = 'ascent', kind = 'SEND') =>
  call('POST', '/api/reactions', { targetType, targetId, kind }, p.cookie);
const ascent = (user: string) => {
  const id = `as${++seq}`;
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
    values ('${id}', 'cl${seq}', '${user}', 'c1', 's1', 'w1', 'sst', 'vekt', 'CORE', ${NOW - HOUR}, ${NOW - HOUR}, 'verified', 1)`);
  return id;
};
async function crewOf(...ps: P[]) {
  const { inviteCode } = await json<{ inviteCode: string }>(await call('POST', '/api/crews', { name: 'Crux Club' }, ps[0]!.cookie));
  for (const p of ps.slice(1)) expect((await call('POST', '/api/crews/join', { inviteCode }, p.cookie)).status).toBe(200);
  return inviteCode;
}
type Feed = { feed: { targetId: string; counts: Record<string, number> }[]; members: { userId: string }[] };
const crewMine = async (p: P) => json<Feed>(await call('GET', '/api/crews/mine', undefined, p.cookie));
/** Status and body: a refusal for a block must not be told apart from a plain not-found. */
const shape = async (r: Response) => ({ status: r.status, body: await r.json() });
const inbox = async (p: P) => InboxSchema.parse(await json(await call('GET', '/api/me/inbox', undefined, p.cookie)));

describe('blocks', () => {
  it("a blocked player cannot react to the blocker's ascent, nor the blocker to theirs", async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await crewOf(a, b);
    const aSend = ascent(a.id);
    const bSend = ascent(b.id);
    expect((await block(a, b.id)).status).toBe(200);

    const missing = await shape(await react(b, 'no-such-ascent'));
    expect(missing).toEqual({ status: 404, body: { error: 'target_not_found' } });
    expect(await shape(await react(b, aSend))).toEqual(missing);
    expect(await shape(await react(a, bSend))).toEqual(missing);
    // A named FA is public, but still not between these two.
    f.db.exec(`update climbs set fa_user_id = '${a.id}', fa_name = 'Sunday Drive', fa_at = ${NOW - HOUR} where id = 'c1'`);
    expect(await shape(await react(b, 'c1', 'fa', 'RESPECT'))).toEqual(await shape(await react(b, 'no-such-climb', 'fa', 'RESPECT')));
    expect(f.db.prepare('select count(*) as n from reactions').get()).toEqual({ n: 0 });

    expect((await unblock(a, b.id)).status).toBe(200);
    expect((await react(b, aSend)).status).toBe(200);
  });

  it('cannot join a crew that contains someone you blocked or who blocked you', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    const code = await crewOf(a, c);
    await block(a, b.id); // a blocked b
    const badInvite = await shape(await call('POST', '/api/crews/join', { inviteCode: 'ZZZZZZ' }, b.cookie));
    expect(badInvite).toEqual({ status: 404, body: { error: 'invite_not_found' } });
    expect(await shape(await call('POST', '/api/crews/join', { inviteCode: code }, b.cookie))).toEqual(badInvite);

    const d = await player('Di');
    await block(d, c.id); // d blocked a member
    expect(await shape(await call('POST', '/api/crews/join', { inviteCode: code }, d.cookie))).toEqual(badInvite);
    expect(f.db.prepare('select count(*) as n from crew_members').get()).toEqual({ n: 2 });
  });

  it('blocking a crewmate keeps both in the crew and removes their sends from your inbox', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    await crewOf(a, b, c);
    const bSend = ascent(b.id);
    const aSend = ascent(a.id);
    ascent(c.id);
    // Reactions that already exist stay in the table but drop out of what each one reads.
    expect((await react(b, aSend, 'ascent', 'RESPECT')).status).toBe(200);
    expect((await react(c, aSend, 'ascent', 'RESPECT')).status).toBe(200);
    expect((await inbox(a)).items.filter((i) => i.kind === 'crew_send')).toHaveLength(2);

    expect((await block(a, b.id)).status).toBe(200);
    expect((await block(a, b.id)).status).toBe(200); // idempotent
    expect(f.db.prepare('select count(*) as n from blocks').get()).toEqual({ n: 1 });

    const aMine = await crewMine(a);
    expect(aMine.members.map((m) => m.userId).sort()).toEqual([a.id, b.id, c.id].sort());
    expect(aMine.feed.map((i) => i.targetId)).not.toContain(bSend);
    expect(aMine.feed.find((i) => i.targetId === aSend)?.counts.RESPECT).toBe(1);
    const bMine = await crewMine(b);
    expect(bMine.members).toHaveLength(3);
    expect(bMine.feed.map((i) => i.targetId)).not.toContain(aSend);

    const aSends = (await inbox(a)).items.filter((i) => i.kind === 'crew_send');
    expect(aSends.map((i) => i.title)).toEqual([expect.stringContaining('Cy')]);
    const bSends = (await inbox(b)).items.filter((i) => i.kind === 'crew_send');
    expect(bSends.every((i) => !i.title.includes('Ada'))).toBe(true);
    expect(f.db.prepare('select count(*) as n from reactions').get()).toEqual({ n: 2 });

    const list = await json<{ blocked: { userId: string; displayName: string }[] }>(await call('GET', '/api/blocks', undefined, a.cookie));
    expect(list).toEqual({ blocked: [{ userId: b.id, displayName: 'Bo' }] });
    expect(await blockedWith(f.env.DB, b.id)).toEqual(new Set([a.id]));
  });

  it('the blocked list names people as you would see them anywhere else: a private stranger reads A climber', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    const d = await player('Di');
    await crewOf(a, c);
    for (const p of [b, c]) expect((await call('POST', '/api/me/privacy', { showName: false }, p.cookie)).status).toBe(200);
    for (const p of [b, c, d]) await block(a, p.id);
    const list = await json<{ blocked: { userId: string; displayName: string }[] }>(await call('GET', '/api/blocks', undefined, a.cookie));
    const byId = (x: { userId: string }, y: { userId: string }) => x.userId.localeCompare(y.userId);
    expect([...list.blocked].sort(byId)).toEqual(
      [
        { userId: b.id, displayName: 'A climber' }, // private stranger
        { userId: c.id, displayName: 'Cy' }, // private crewmate keeps their name
        { userId: d.id, displayName: 'Di' },
      ].sort(byId),
    );
    // Unblock still works on a hidden row.
    expect((await unblock(a, b.id)).status).toBe(200);
    expect(f.db.prepare('select count(*) as n from blocks where blocked_id = ?').get(b.id)).toEqual({ n: 0 });
  });

  it('blocking yourself is 400', async () => {
    const a = await player('Ada');
    expect((await block(a, a.id)).status).toBe(400);
    expect((await block(a, 'nobody')).status).toBe(404);
    expect((await unblock(a, 'nobody')).status).toBe(200);
    expect((await call('POST', '/api/blocks', { userId: 'x' })).status).toBe(401);
    expect((await call('GET', '/api/blocks')).status).toBe(401);
    expect((await call('DELETE', '/api/blocks/x')).status).toBe(401);
  });

  it('the league board still lists both players', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await block(a, b.id);
    const week = Date.UTC(2026, 10, 16, 6); // Mon 16 Nov 00:00 CST, the week of NOW
    for (const [u, xp] of [[a.id, 10], [b.id, 20]] as const) {
      f.db.exec(`insert into league_members (gym_id, week_start, user_id, floor, group_no) values ('sst', ${week}, '${u}', 0, 0)`);
      f.db.exec(`insert into xp_ledger (id, user_id, gym_id, xp, kind, ref_id, created_at) values ('x${++seq}', '${u}', 'sst', ${xp}, 'send', 'r${seq}', ${NOW - HOUR})`);
    }
    const board = LeagueBoardSchema.parse(await json(await call('GET', '/api/gyms/sst/league', undefined, a.cookie)));
    expect(board.rows.map((r) => r.userId)).toEqual([b.id, a.id]);
  });
});
