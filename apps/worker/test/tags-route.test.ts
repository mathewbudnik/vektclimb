// PUT /api/climbs/:id/tag and GET /api/me/tags: climbers tag a climb they sent (Tag Step plan, task 1).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MyTagsSchema } from '@vekt/shared';
import { app } from '../src/index';
import { purgeDeleted } from '../src/purge';
import { DAY, HOUR, NOW, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  const room = { getState: async () => ({ layers: [] }), rebuild: async () => {}, forgetNames: async () => {} };
  (f.env as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 5 * DAY})`);
  climb('c1');
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.4.0.${++ip}`, ...(cookie ? { cookie } : {}) },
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

const climb = (id: string) =>
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${id}', 's1', ${++seq}, 0, 0, 'V3', 3, '#000', '[]', 0)`);

function send(user: string, climbId: string, over: { counts?: number; hold?: number | null } = {}) {
  const id = `a${++seq}`;
  const at = NOW - HOUR;
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_repeat, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, hold_until)
    values ('${id}', 'c${id}', '${user}', '${climbId}', 's1', 'w1', 'sst', 'vekt', 0, 'CORE', ${at}, ${at}, 'verified', ${over.counts ?? 1}, ${over.hold ?? 'null'})`);
}

const put = (climbId: string, body: unknown, cookie?: string) => call('PUT', `/api/climbs/${climbId}/tag`, body, cookie);
const mine = async (cookie: string, ids = 'c1') => {
  const res = await call('GET', `/api/me/tags?climbs=${ids}`, undefined, cookie);
  expect(res.status).toBe(200);
  return MyTagsSchema.parse(await res.json());
};
const row = (user: string, climbId = 'c1') =>
  f.db.prepare('select terrain, hold, movement from climb_tags where user_id = ? and climb_id = ?').get(user, climbId);

const full = { terrain: 'terrain-slab', hold: 'holds-crimp', movement: 'movement-dyno' };

describe('PUT /api/climbs/:id/tag', () => {
  it('signed out gets 401', async () => {
    expect((await put('c1', full)).status).toBe(401);
  });

  it('403 no_send without a send of that climb', async () => {
    const me = await player('Mat');
    const res = await put('c1', full, me.cookie);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'no_send' });
  });

  it('a held send is enough', async () => {
    const me = await player('Mat');
    send(me.id, 'c1', { hold: NOW + DAY });
    expect(await (await put('c1', full, me.cookie)).json()).toEqual({ ok: true });
    expect(row(me.id)).toEqual({ terrain: 'terrain-slab', hold: 'holds-crimp', movement: 'movement-dyno' });
  });

  it('a non-counting send is enough', async () => {
    const me = await player('Mat');
    send(me.id, 'c1', { counts: 0 });
    expect((await put('c1', full, me.cookie)).status).toBe(200);
  });

  it('404 for an unknown climb', async () => {
    const me = await player('Mat');
    expect((await put('nope', full, me.cookie)).status).toBe(404);
  });

  it('400 for a skill in the wrong strand', async () => {
    const me = await player('Mat');
    send(me.id, 'c1');
    expect((await put('c1', { terrain: null, hold: null, movement: 'holds-crimp' }, me.cookie)).status).toBe(400);
  });

  it('400 for a skill that is not among the 18', async () => {
    const me = await player('Mat');
    send(me.id, 'c1');
    expect((await put('c1', { terrain: 'terrain-cave', hold: null, movement: null }, me.cookie)).status).toBe(400);
    expect(row(me.id)).toBeUndefined();
  });

  it('a second PUT replaces the first, nulls included', async () => {
    const me = await player('Mat');
    send(me.id, 'c1');
    await put('c1', full, me.cookie);
    await put('c1', { terrain: null, hold: 'holds-jug', movement: null }, me.cookie);
    expect(row(me.id)).toEqual({ terrain: null, hold: 'holds-jug', movement: null });
    expect(f.db.prepare('select count(*) n from climb_tags').get()).toEqual({ n: 1 });
  });

  it('pays no XP', async () => {
    const me = await player('Mat');
    send(me.id, 'c1');
    await put('c1', full, me.cookie);
    expect(f.db.prepare("select count(*) n from xp_ledger where user_id = ?").get(me.id)).toEqual({ n: 0 });
  });

  it('refuses a suspended player', async () => {
    const me = await player('Mat');
    send(me.id, 'c1');
    f.db.exec(`update players set suspended_until = ${NOW + DAY} where id = '${me.id}'`);
    const res = await put('c1', full, me.cookie);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'suspended' });
    expect(row(me.id)).toBeUndefined();
  });
});

describe('GET /api/me/tags', () => {
  it('signed out gets 401', async () => {
    expect((await call('GET', '/api/me/tags?climbs=c1')).status).toBe(401);
  });

  it('400 for more than 20 ids', async () => {
    const me = await player('Mat');
    const ids = Array.from({ length: 21 }, (_, i) => `x${i}`).join(',');
    expect((await call('GET', `/api/me/tags?climbs=${ids}`, undefined, me.cookie)).status).toBe(400);
  });

  it('returns the own row, null when untagged', async () => {
    const me = await player('Mat');
    send(me.id, 'c1');
    expect((await mine(me.cookie)).climbs.c1!.own).toBeNull();
    await put('c1', full, me.cookie);
    expect((await mine(me.cookie)).climbs.c1!.own).toEqual(full);
  });

  it('lists other players tags as common, most picked first, then locked consensus', async () => {
    const me = await player('Mat');
    const a = await player('Ann');
    const b = await player('Bo');
    const c = await player('Cy');
    for (const p of [me, a, b, c]) send(p.id, 'c1');
    await put('c1', { terrain: 'terrain-vert', hold: null, movement: 'movement-dyno' }, a.cookie);
    await put('c1', { terrain: 'terrain-slab', hold: null, movement: null }, b.cookie);
    await put('c1', { terrain: 'terrain-slab', hold: null, movement: null }, c.cookie);
    await put('c1', { terrain: 'terrain-roof', hold: null, movement: null }, me.cookie); // own, not common
    f.db.exec(`update climbs set scout_locked_at = ${NOW}, consensus_styles_json = '["terrain-overhang","terrain-slab","holds-jug","terrain-cave","movement-dyno"]' where id = 'c1'`);
    const { climbs } = await mine(me.cookie);
    // slab picked twice, vert once, then consensus: overhang, (slab dup), cave -> roof; jug and dyno by strand
    expect(climbs.c1!.common.terrain).toEqual(['terrain-slab', 'terrain-vert', 'terrain-overhang', 'terrain-roof']);
    expect(climbs.c1!.common.hold).toEqual(['holds-jug']);
    expect(climbs.c1!.common.movement).toEqual(['movement-dyno']);
  });

  it("leaves a deleted player's tags out of common", async () => {
    const me = await player('Mat');
    const gone = await player('Ann');
    for (const p of [me, gone]) send(p.id, 'c1');
    await put('c1', { terrain: 'terrain-vert', hold: 'holds-jug', movement: null }, gone.cookie);
    expect((await mine(me.cookie)).climbs.c1!.common.hold).toEqual(['holds-jug']);
    f.db.exec(`update players set deleted_at = ${NOW - DAY} where id = '${gone.id}'`);
    expect((await mine(me.cookie)).climbs.c1!.common).toEqual({ terrain: [], hold: [], movement: [] });
  });

  it('ignores consensus until the climb is locked', async () => {
    const me = await player('Mat');
    f.db.exec(`update climbs set consensus_styles_json = '["terrain-slab"]' where id = 'c1'`);
    expect((await mine(me.cookie)).climbs.c1!.common.terrain).toEqual([]);
  });

  it('usual is the most used skills per strand across own rows', async () => {
    const me = await player('Mat');
    for (const id of ['c2', 'c3', 'c4']) {
      climb(id);
      send(me.id, id);
    }
    await put('c2', { terrain: 'terrain-slab', hold: 'holds-jug', movement: null }, me.cookie);
    await put('c3', { terrain: 'terrain-slab', hold: 'holds-crimp', movement: 'movement-dyno' }, me.cookie);
    await put('c4', { terrain: 'terrain-vert', hold: 'holds-crimp', movement: null }, me.cookie);
    const { usual } = await mine(me.cookie, 'c2');
    expect(usual.terrain).toEqual(['terrain-slab', 'terrain-vert']);
    expect(usual.hold).toEqual(['holds-crimp', 'holds-jug']);
    expect(usual.movement).toEqual(['movement-dyno']);
  });
});

describe('account data', () => {
  it('export lists the player tags', async () => {
    const me = await player('Mat');
    send(me.id, 'c1');
    await put('c1', full, me.cookie);
    const res = await call('GET', '/api/me/export', undefined, me.cookie);
    const body = (await res.json()) as { tags: { climbId: string; terrain: string; hold: string; movement: string }[] };
    expect(body.tags).toMatchObject([{ climbId: 'c1', ...full }]);
  });

  it('purge deletes them', async () => {
    const me = await player('Mat');
    send(me.id, 'c1');
    await put('c1', full, me.cookie);
    f.db.exec(`update players set deleted_at = ${NOW - 31 * DAY} where id = '${me.id}'`);
    await purgeDeleted(f.env, NOW);
    expect(f.db.prepare('select count(*) n from climb_tags where user_id = ?').get(me.id)).toEqual({ n: 0 });
  });
});
