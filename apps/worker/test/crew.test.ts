// Crews, reactions and the since-last-visit replay (spec §4.4, §5.9).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LayerStateDTO } from '@vekt/shared';
import { app } from '../src/index';
import { inviteCode } from '../src/routes/crew';
import { DAY, HOUR, NOW, addMemorial, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
let f: Fixture;
let ip = 0;
let layers: LayerStateDTO[];
let room: { getState: () => Promise<unknown>; crewChanged: ReturnType<typeof vi.fn>; forgetNames: ReturnType<typeof vi.fn> };

const layer = (unit: string, tier: LayerStateDTO['tier'], holder: string | null): LayerStateDTO => ({
  key: `${unit}:${tier}`, unit, unitKind: 'wall', tier, holder: holder ? { userId: holder, displayName: holder } : null,
  heldPct: 0.6, contested: false, fading: false, standings: [],
});

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  layers = [];
  // The fixture's room spy has no state; crews read it for scores.
  room = { getState: async () => ({ layers, asOf: NOW, version: 1 }), crewChanged: vi.fn(async () => {}), forgetNames: vi.fn(async () => {}) };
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
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.3.0.${++ip}`, ...(cookie ? { cookie } : {}) },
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

const create = (p: P, name = 'Crux Club') => call('POST', '/api/crews', { name }, p.cookie);
const join = (p: P, inviteCode: string) => call('POST', '/api/crews/join', { inviteCode }, p.cookie);
const json = async <T = Record<string, unknown>>(r: Response) => (await r.json()) as T;
async function crewOf(owner: P, name = 'Crux Club') {
  const r = await json<{ id: string; inviteCode: string }>(await create(owner, name));
  return r;
}

describe('invite codes', () => {
  it('are 6 characters from A–Z and 2–9, and vary', () => {
    const codes = new Set(Array.from({ length: 200 }, inviteCode));
    for (const c of codes) expect(c).toMatch(/^[A-Z2-9]{6}$/);
    expect(codes.size).toBeGreaterThan(190);
  });
});

describe('create, join, leave', () => {
  it('tells the gym room after a create, a join and a leave, so it recounts areas', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const { inviteCode } = await crewOf(a);
    expect(room.crewChanged).toHaveBeenCalledTimes(1);
    await join(b, inviteCode);
    expect(room.crewChanged).toHaveBeenCalledTimes(2);
    await call('POST', '/api/crews/leave', {}, b.cookie);
    expect(room.crewChanged).toHaveBeenCalledTimes(3);
    await join(b, 'ZZZZZZ'); // a refused join says nothing
    expect(room.crewChanged).toHaveBeenCalledTimes(3);
  });

  it('creates a crew and puts its owner in it', async () => {
    const a = await player('Ada');
    const res = await create(a);
    expect(res.status).toBe(200);
    const { inviteCode: code } = await json<{ inviteCode: string }>(res);
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    const mine = await json<{ name: string; members: unknown[]; inviteCode: string }>(await call('GET', '/api/crews/mine', undefined, a.cookie));
    expect(mine).toMatchObject({ name: 'Crux Club', inviteCode: code });
    expect(mine.members).toHaveLength(1);
    const me = await json<{ crewId: string }>(await call('GET', '/api/me', undefined, a.cookie));
    expect(me.crewId).toBeTruthy();
  });

  it('refuses the reserved names A crew and A climber, as a filtered word', async () => {
    const a = await player('Ada');
    for (const name of ['A crew', 'a CREW', "A'crew", 'A Climber']) {
      const res = await create(a, name);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: 'name_not_allowed' });
    }
    expect(f.db.prepare('select count(*) as n from crews').get()).toEqual({ n: 0 });
  });

  it('refuses a short, a long and a filtered name without saying which word matched', async () => {
    const a = await player('Ada');
    expect((await create(a, 'ab')).status).toBe(400);
    expect((await create(a, 'x'.repeat(25))).status).toBe(400);
    const bad = await create(a, 'Fuck Crew');
    expect(bad.status).toBe(400);
    expect(JSON.stringify(await bad.json())).not.toMatch(/fuck/i);
  });

  it('a 9th member gets 409 crew_full', async () => {
    const owner = await player('P0');
    const { inviteCode: code } = await crewOf(owner);
    for (let i = 1; i < 8; i++) expect((await join(await player(`P${i}`), code)).status).toBe(200);
    const ninth = await join(await player('P8'), code);
    expect(ninth.status).toBe(409);
    expect(await ninth.json()).toEqual({ error: 'crew_full' });
  });

  it('joining while already in a crew is 409, for create and for join', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const { inviteCode: code } = await crewOf(a);
    await crewOf(b, 'Other Crew');
    const res = await join(b, code);
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'already_in_crew' });
    expect((await create(a, 'Second Crew')).status).toBe(409);
  });

  it('an unknown code is 404 and lower case works', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const { inviteCode: code } = await crewOf(a);
    expect((await join(b, 'ZZZZZZ')).status).toBe(404);
    expect((await join(b, code.toLowerCase())).status).toBe(200);
    expect((await call('POST', '/api/crews/join', { inviteCode: 'abc' }, b.cookie)).status).toBe(400);
  });

  it('rate-limits create and join attempts per player: 10 an hour', async () => {
    const a = await player('Ada');
    for (let i = 0; i < 10; i++) expect((await join(a, 'ZZZZZZ')).status).toBe(404);
    expect((await join(a, 'ZZZZZZ')).status).toBe(429);
    vi.setSystemTime(NOW + HOUR + 1);
    expect((await join(a, 'ZZZZZZ')).status).toBe(404);
  });

  it('leaving as the last member deletes the crew, and its code stops working', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const { id, inviteCode: code } = await crewOf(a);
    await join(b, code);
    expect((await call('POST', '/api/crews/leave', {}, a.cookie)).status).toBe(200);
    expect(f.db.prepare('select count(*) as n from crews where id = ?').get(id)).toEqual({ n: 1 });
    expect((await call('GET', '/api/crews/mine', undefined, a.cookie)).status).toBe(404);
    expect((await call('POST', '/api/crews/leave', {}, b.cookie)).status).toBe(200);
    expect(f.db.prepare('select count(*) as n from crews where id = ?').get(id)).toEqual({ n: 0 });
    expect((await join(a, code)).status).toBe(404);
  });

  it('needs a session and a completed profile', async () => {
    expect((await call('POST', '/api/crews', { name: 'Crux Club' })).status).toBe(401);
    expect((await call('GET', '/api/crews/mine')).status).toBe(401);
  });
});

describe('score and the public crews list', () => {
  it('counts the layers members hold, and lists the top crews without member ids', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    const { inviteCode: code } = await crewOf(a, 'Alpha');
    await join(b, code);
    await crewOf(c, 'Bravo');
    layers = [layer('w1', 'BASE', a.id), layer('w1', 'CORE', b.id), layer('w2', 'BASE', c.id), layer('w2', 'CORE', 'stranger')];
    const mine = await json<{ score: number; members: { userId: string; held: number }[]; heldWalls: { wall: string; tier: string }[] }>(
      await call('GET', '/api/crews/mine', undefined, a.cookie),
    );
    expect(mine.score).toBe(2);
    expect(mine.members.map((m) => m.held)).toEqual([1, 1]);
    expect(mine.heldWalls).toEqual([
      { wall: 'The Arch', tier: 'BASE', by: 'Ada', userId: a.id },
      { wall: 'The Arch', tier: 'CORE', by: 'Bo', userId: b.id },
    ]);

    const res = await call('GET', '/api/gyms/sst/crews');
    expect(res.status).toBe(200);
    const body = await json<{ crews: { name: string; points: number; walls: number }[] }>(res);
    expect(body.crews.map((x) => [x.name, x.points, x.walls])).toEqual([['Alpha', 2, 1], ['Bravo', 1, 1]]);
    expect(JSON.stringify(body)).not.toContain(a.id);
  });

  it('a wall layer (no tier) lists the holder with their placed tier, BASE when they have none', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const { inviteCode } = await crewOf(a, 'Alpha');
    await join(b, inviteCode);
    f.db.exec(`insert into player_tiers (user_id, gym_id, tier, provisional, promoted_at) values ('${a.id}', 'sst', 'PRIME', 0, ${NOW})`);
    const wall = (unit: string, holder: string): LayerStateDTO => {
      const { tier: _t, ...l } = layer(unit, 'BASE', holder);
      return { ...l, key: unit };
    };
    layers = [wall('w1', a.id), wall('w2', b.id)];
    const mine = await json<{ heldWalls: { wall: string; tier: string }[] }>(await call('GET', '/api/crews/mine', undefined, a.cookie));
    expect(mine.heldWalls).toEqual([
      { wall: 'Cave', tier: 'BASE', by: 'Bo', userId: b.id },
      { wall: 'The Arch', tier: 'PRIME', by: 'Ada', userId: a.id },
    ]);
  });

  it('counts a wall held in three tiers as one wall and three points', async () => {
    const a = await player('Ada');
    await crewOf(a, 'Alpha');
    layers = [layer('w1', 'BASE', a.id), layer('w1', 'CORE', a.id), layer('w1', 'PRIME', a.id)];
    const body = await json<{ crews: { points: number; walls: number }[] }>(await call('GET', '/api/gyms/sst/crews'));
    expect([body.crews[0]?.walls, body.crews[0]?.points]).toEqual([1, 3]);
  });

  it('returns at most 5 crews', async () => {
    for (let i = 0; i < 7; i++) await crewOf(await player(`Z${i}`), `Crew ${i}`);
    expect((await json<{ crews: unknown[] }>(await call('GET', '/api/gyms/sst/crews'))).crews).toHaveLength(5);
  });
});

describe('names on your own crew screen (C1 privacy)', () => {
  type Mine = {
    members: { userId: string; displayName: string; you: boolean }[];
    heldWalls: { wall: string; tier: string; by: string; userId: string }[];
    feed: { targetId: string; who: string; own: boolean }[];
  };
  const mine = async (p: P) => json<Mine>(await call('GET', '/api/crews/mine', undefined, p.cookie));
  const send = (id: string, user: string) =>
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
      values ('${id}', 'cl-${id}', '${user}', 'c1', 's1', 'w1', 'sst', 'vekt', 'CORE', ${NOW - HOUR}, ${NOW - HOUR}, 'verified', 1)`);

  it('a held player reads their own name on the you row and their own feed items', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const { inviteCode } = await crewOf(a);
    await join(b, inviteCode);
    send('as-a', a.id);
    f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('player', '${a.id}', ${NOW})`);
    const own = await mine(a);
    expect(own.members.find((m) => m.you)).toMatchObject({ userId: a.id, displayName: 'Ada' });
    expect(own.feed.find((i) => i.targetId === 'as-a')).toMatchObject({ who: 'Ada', own: true });
    // Everyone else still reads the hold.
    expect((await mine(b)).members.find((m) => m.userId === a.id)?.displayName).toBe('A climber');
  });

  it("a private crewmate's walls read their real name and carry their id", async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const { inviteCode } = await crewOf(a);
    await join(b, inviteCode);
    expect((await call('POST', '/api/me/privacy', { showName: false }, b.cookie)).status).toBe(200);
    // The gym room broadcasts the public name.
    layers = [{ ...layer('w1', 'BASE', b.id), holder: { userId: b.id, displayName: 'A climber' } }];
    for (const viewer of [a, b]) {
      const body = await mine(viewer);
      expect(body.heldWalls).toEqual([{ wall: 'The Arch', tier: 'BASE', by: 'Bo', userId: b.id }]);
      expect(body.members.find((m) => m.userId === b.id)?.displayName).toBe('Bo');
    }
  });
});

describe('reactions', () => {
  async function crewWithSend() {
    const a = await player('Ada');
    const b = await player('Bo');
    const { inviteCode: code } = await crewOf(a);
    await join(b, code);
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
      values ('as1', 'cl1', '${b.id}', 'c1', 's1', 'w1', 'sst', 'vekt', 'CORE', ${NOW - HOUR}, ${NOW - HOUR}, 'verified', 1)`);
    return { a, b };
  }
  const react = (p: P, targetId: string, targetType = 'ascent', kind = 'SEND') =>
    call('POST', '/api/reactions', { targetType, targetId, kind }, p.cookie);

  it('a deleted send takes no reaction', async () => {
    const { a } = await crewWithSend();
    f.db.exec(`insert into ascent_voids (ascent_id, user_id, client_id, voided_at) select id, user_id, client_id, ${NOW} from ascents where id = 'as1'`);
    expect((await react(a, 'as1')).status).toBe(404);
    expect(f.db.prepare('select count(*) as n from reactions').get()).toEqual({ n: 0 });
  });

  it('toggles: the same reaction twice puts it back', async () => {
    const { a } = await crewWithSend();
    expect(await json(await react(a, 'as1'))).toEqual({ on: true });
    expect(f.db.prepare('select count(*) as n from reactions').get()).toEqual({ n: 1 });
    expect(await json(await react(a, 'as1'))).toEqual({ on: false });
    expect(f.db.prepare('select count(*) as n from reactions').get()).toEqual({ n: 0 });
  });

  it('shows in the crew feed with counts and your own marks', async () => {
    const { a } = await crewWithSend();
    await react(a, 'as1', 'ascent', 'RESPECT');
    const mine = await json<{ feed: { targetId: string; own: boolean; counts: Record<string, number>; mine: string[]; label: string }[] }>(
      await call('GET', '/api/crews/mine', undefined, a.cookie),
    );
    expect(mine.feed[0]).toMatchObject({ targetId: 'as1', own: false, label: 'V3', counts: { RESPECT: 1, SEND: 0 }, mine: ['RESPECT'] });
  });

  it('a game-off send shows in the crew feed; an unscored send does not', async () => {
    const { a, b } = await crewWithSend();
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, reason)
      values ('as2', 'cl2', '${b.id}', 'c1', 's1', 'w1', 'sst', 'vekt', 'CORE', ${NOW - 2 * HOUR}, ${NOW - 2 * HOUR}, 'verified', 0, 'game_off'),
             ('as3', 'cl3', '${b.id}', 'c1', 's1', 'w1', 'sst', 'vekt', 'CORE', ${NOW - 3 * HOUR}, ${NOW - 3 * HOUR}, 'verified', 0, 'stale')`);
    const mine = await json<{ feed: { targetId: string }[] }>(await call('GET', '/api/crews/mine', undefined, a.cookie));
    expect(mine.feed.map((i) => i.targetId).sort()).toEqual(['as1', 'as2']);
  });

  it("a crewmate's private day and a send still on hold stay out of the crew feed; the owner still sees their private day", async () => {
    const { a, b } = await crewWithSend();
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, hold_until)
      values ('as4', 'cl4', '${a.id}', 'c1', 's1', 'w1', 'sst', 'vekt', 'CORE', ${NOW - 2 * HOUR}, ${NOW - 2 * HOUR}, 'verified', 1, ${NOW + HOUR})`);
    const feedOf = async (p: P) =>
      (await json<{ feed: { targetId: string }[] }>(await call('GET', '/api/crews/mine', undefined, p.cookie))).feed.map((i) => i.targetId);
    expect(await feedOf(b)).not.toContain('as4');
    expect(await feedOf(a)).toContain('as1');
    expect((await call('PUT', '/api/sessions/sst/2026-11-18/privacy', { private: true }, b.cookie)).status).toBe(200);
    expect(await feedOf(a)).not.toContain('as1');
    expect(await feedOf(b)).toContain('as1');
  });

  it("can't react to your own ascent: 400", async () => {
    const { b } = await crewWithSend();
    const res = await react(b, 'as1');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'own_target' });
  });

  it('a target that is missing or belongs to another crew is 404', async () => {
    const { a } = await crewWithSend();
    expect((await react(a, 'nope')).status).toBe(404);
    const outsider = await player('Cy');
    expect((await react(outsider, 'as1')).status).toBe(404);
    expect((await react(a, 'as1', 'ascent', 'LOL')).status).toBe(400);
  });

  it('banners are crew only; a named FA is public', async () => {
    const { a, b } = await crewWithSend();
    f.db.exec(`insert into banners (id, user_id, set_id, tier, created_at) values ('bn1', '${b.id}', 's1', 'CORE', ${NOW})`);
    f.db.exec(`update climbs set fa_user_id = '${b.id}', fa_name = 'Sunday Drive', fa_at = ${NOW - HOUR} where id = 'c1'`);
    const outsider = await player('Cy');
    expect((await react(a, 'bn1', 'banner', 'CLEAN')).status).toBe(200);
    expect((await react(outsider, 'bn1', 'banner', 'CLEAN')).status).toBe(404);
    expect((await react(outsider, 'c1', 'fa', 'RESPECT')).status).toBe(200);
    expect((await react(b, 'c1', 'fa', 'RESPECT')).status).toBe(400);
  });
});

describe('GET /api/replay', () => {
  const event = (o: { user: string; type: string; prev?: string | null; at: number; unit?: string; tier?: string }) =>
    f.db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at)
      values ('e${++ip}', 'sst', '${o.unit ?? 'w1'}:${o.tier ?? 'BASE'}', '${o.unit ?? 'w1'}', 'wall', '${o.tier ?? 'BASE'}', '${o.type}', '${o.user}', ${o.prev ? `'${o.prev}'` : 'null'}, ${o.at})`);
  const replay = async (p: P, since: number, wall?: string) => json<{ events: { type: string; wall: string; layerKey: string | null; tier: string | null; at: number; by?: string; name?: string }[] }>(await call('GET', `/api/replay?since=${since}${wall ? `&wall=${wall}` : ''}`, undefined, p.cookie));

  it('a private crewmate who took your wall is named; a private stranger reads A climber', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    const { inviteCode } = await crewOf(a);
    await join(b, inviteCode);
    f.db.exec(`update players set show_name = 0 where id in ('${b.id}', '${c.id}')`);
    event({ user: a.id, type: 'lost', prev: b.id, at: NOW - 2 * HOUR, unit: 'w1' });
    event({ user: a.id, type: 'lost', prev: c.id, at: NOW - HOUR, unit: 'w2' });
    const { events } = await replay(a, NOW - DAY);
    expect(events.map((e) => e.by)).toEqual(['A climber', 'Bo']);
  });

  it('returns lost, with who took it, after another player overtakes', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    event({ user: a.id, type: 'held', at: NOW - 3 * HOUR });
    event({ user: b.id, type: 'held', prev: a.id, at: NOW - HOUR });
    event({ user: a.id, type: 'lost', prev: b.id, at: NOW - HOUR });
    const { events } = await replay(a, NOW - DAY);
    expect(events.map((e) => e.type)).toEqual(['lost', 'held']);
    expect(events[0]).toMatchObject({ type: 'lost', wall: 'The Arch', tier: 'BASE', by: 'Bo' });
    expect((await replay(b, NOW - DAY)).events.map((e) => e.type)).toEqual(['held']);
  });

  it('only the events after since, only the caller\'s, newest first, 50 at most', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    event({ user: a.id, type: 'held', at: NOW - 2 * DAY });
    event({ user: b.id, type: 'held', at: NOW - HOUR });
    for (let i = 0; i < 60; i++) event({ user: a.id, type: 'contested', at: NOW - 1000 - i });
    const { events } = await replay(a, NOW - DAY);
    expect(events).toHaveLength(50);
    expect(events.every((e) => e.type === 'contested')).toBe(true);
    expect(events[0]!.at).toBeGreaterThan(events[49]!.at);
  });

  it('clamps since to the last 90 days, longer than a set stays up', async () => {
    const a = await player('Ada');
    event({ user: a.id, type: 'held', at: NOW - 91 * DAY });
    event({ user: a.id, type: 'lost', at: NOW - 30 * DAY });
    expect((await replay(a, 0)).events.map((e) => e.type)).toEqual(['lost']);
  });

  it('with a wall: only when I gained or lost it, however much else has happened since', async () => {
    const a = await player('Ada');
    const other = (f.db.prepare("select id from walls where gym_id = 'sst' and id != 'w1' limit 1").get() as { id: string }).id;
    event({ user: a.id, type: 'held', at: NOW - 3 * DAY });
    event({ user: a.id, type: 'lost', at: NOW - 2 * DAY });
    event({ user: a.id, type: 'held', at: NOW - DAY, unit: other });
    for (let i = 0; i < 60; i++) event({ user: a.id, type: 'contested', at: NOW - 1000 - i });
    f.db.exec(`update climbs set fa_user_id = '${a.id}', fa_name = 'Sunday Drive', fa_at = ${NOW - HOUR} where id = 'c1'`);
    f.db.exec(`insert into bank_events (id, set_id, tier, user_id, xp, share, created_at) values ('be1', 's1', 'CORE', '${a.id}', 90, 'pool70', ${NOW - 2 * HOUR})`);
    expect((await replay(a, 0)).events.map((e) => e.type)).not.toContain('lost');
    expect((await replay(a, 0, 'w1')).events.map((e) => [e.type, e.layerKey])).toEqual([['lost', 'w1'], ['held', 'w1']]);
    expect((await replay(a, 0, 'no-such-wall')).events).toEqual([]);
  });

  it('adds the FAs the player named and their banked sets', async () => {
    const a = await player('Ada');
    f.db.exec(`update climbs set fa_user_id = '${a.id}', fa_name = 'Sunday Drive', fa_at = ${NOW - HOUR} where id = 'c1'`);
    f.db.exec(`insert into bank_events (id, set_id, tier, user_id, xp, share, created_at) values ('be1', 's1', 'CORE', '${a.id}', 90, 'pool70', ${NOW - 2 * HOUR})`);
    const { events } = await replay(a, NOW - DAY);
    expect(events).toEqual([
      { type: 'fa', wall: 'The Arch', layerKey: null, tier: null, at: NOW - HOUR, name: 'Sunday Drive' },
      { type: 'banked', wall: 'The Arch', layerKey: null, tier: 'CORE', at: NOW - 2 * HOUR },
    ]);
  });

  it('needs a session and a numeric since', async () => {
    expect((await call('GET', '/api/replay?since=1')).status).toBe(401);
    const a = await player('Ada');
    expect((await call('GET', '/api/replay?since=soon', undefined, a.cookie)).status).toBe(400);
  });

  it('layer_events is append-only', () => {
    event({ user: 'x', type: 'held', at: NOW });
    expect(() => f.db.exec('delete from layer_events')).toThrow(/append-only/);
    expect(() => f.db.exec(`update layer_events set type = 'lost'`)).toThrow(/append-only/);
  });
});

describe('crew walls follow ?gym=', () => {
  it('crew walls follow ?gym=', async () => {
    addMemorial(f.db);
    const rooms: string[] = [];
    (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = {
      idFromName: (n: string) => n,
      get: (n: string) => ({
        getState: async () => (rooms.push(n), { layers: n === 'memorial' ? [layer('memorial-w1', 'BASE', a.id)] : [layer('w1', 'BASE', a.id)], asOf: NOW, version: 1 }),
        crewChanged: async () => {},
      }),
    };
    const a = await player('Ada');
    await crewOf(a);
    const walls = async (q: string) => {
      const res = await call('GET', `/api/crews/mine${q}`, undefined, a.cookie);
      expect(res.status).toBe(200);
      return (await json<{ heldWalls: { wall: string }[] }>(res)).heldWalls.map((h) => h.wall);
    };
    expect(await walls('')).toEqual(['The Arch']);
    expect(await walls('?gym=sst')).toEqual(['The Arch']);
    expect(await walls('?gym=memorial')).toEqual(['Memorial Wall']);
    expect(rooms).toEqual(['sst', 'sst', 'memorial']);
    expect((await call('GET', '/api/crews/mine?gym=nonsense', undefined, a.cookie)).status).toBe(404);
  });
});

describe('crews span gyms', () => {
  it('a crew founded at sst counts at memorial: top crews list and gym holder', async () => {
    addMemorial(f.db);
    const a = await player('Ada');
    await crewOf(a, 'Alpha'); // founded with no ?gym: sst
    layers = [layer('memorial-w1', 'BASE', a.id)];
    const body = await json<{ crews: { name: string; points: number; walls: number }[] }>(await call('GET', '/api/gyms/memorial/crews'));
    expect(body.crews.map((x) => [x.name, x.points, x.walls])).toEqual([['Alpha', 1, 1]]);
  });

  it('a membership change notifies every seeded gym room', async () => {
    addMemorial(f.db);
    const told: string[] = [];
    (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = {
      idFromName: (n: string) => n,
      get: (n: string) => ({ getState: async () => ({ layers, asOf: NOW, version: 1 }), crewChanged: async () => void told.push(n) }),
    };
    const a = await player('Ada');
    const b = await player('Bo');
    const { inviteCode } = await crewOf(a);
    expect(told.sort()).toEqual(['memorial', 'sst']);
    told.length = 0;
    await join(b, inviteCode);
    expect(told.sort()).toEqual(['memorial', 'sst']);
    told.length = 0;
    await call('POST', '/api/crews/leave', {}, b.cookie);
    expect(told.sort()).toEqual(['memorial', 'sst']);
  });

  it('creating a crew does not depend on the selected gym', async () => {
    const a = await player('Ada');
    expect((await call('POST', '/api/crews?gym=katy', { name: 'Crux Club' }, a.cookie)).status).toBe(200);
  });
});

describe('crew ink', () => {
  const setInk = (p: P, ink: unknown) => call('POST', '/api/crews/ink', { ink }, p.cookie);

  it('a member sets the crew ink', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const { id, inviteCode } = await crewOf(a);
    await join(b, inviteCode);
    const res = await setInk(b, 'teal');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(f.db.prepare('select ink from crews where id = ?').get(id)).toEqual({ ink: 'teal' });
    expect(room.forgetNames).toHaveBeenCalled();
  });

  it('GET /api/crews/mine carries the picked ink, or null', async () => {
    const a = await player('Ada');
    await crewOf(a);
    const mine = async () => (await (await call('GET', '/api/crews/mine', undefined, a.cookie)).json()) as { ink: string | null };
    expect((await mine()).ink).toBeNull();
    await setInk(a, 'teal');
    expect((await mine()).ink).toBe('teal');
  });

  it('an unknown ink is 400', async () => {
    const a = await player('Ada');
    await crewOf(a);
    const res = await setInk(a, 'chartreuse');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid', field: 'ink' });
  });

  it('indigo is not an ink', async () => {
    const a = await player('Ada');
    await crewOf(a);
    expect((await setInk(a, 'indigo')).status).toBe(400);
  });

  it('a suspended member is refused, as /api/me/ink does', async () => {
    const a = await player('Ada');
    const { id } = await crewOf(a);
    f.db.exec(`update players set suspended_until = ${NOW + DAY} where id = '${a.id}'`);
    const res = await setInk(a, 'teal');
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'suspended' });
    expect(f.db.prepare('select ink from crews where id = ?').get(id)).toEqual({ ink: null });
  });

  it('no crew is 409', async () => {
    const a = await player('Ada');
    const res = await setInk(a, 'teal');
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'no_crew' });
  });
});
