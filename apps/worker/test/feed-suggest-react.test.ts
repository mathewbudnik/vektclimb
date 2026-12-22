// Suggestions on an empty Following, and reactions on feed cards (POST /api/feed/reactions).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FeedResponseSchema, type MilestoneCard, type SessionCard } from '@vekt/shared';
import { suggestions } from '../src/feed/suggest';
import { app } from '../src/index';
import { DAY, HOUR, NOW, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
const TODAY = '2026-11-18'; // NOW is 12:00 Chicago
let f: Fixture;
let ip = 0;
let seq = 0;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  f = fixture();
  const room = { getState: async () => ({ layers: [], asOf: NOW, version: 1 }), crewChanged: vi.fn(async () => {}), forgetNames: async () => {} };
  (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
  f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 60 * DAY})`);
});
afterEach(() => vi.useRealTimers());

const call = (method: string, path: string, body?: unknown, cookie?: string) =>
  app.request(
    `${ORIGIN}${path}`,
    {
      method,
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.9.0.${++ip % 250}`, ...(cookie ? { cookie } : {}) },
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

const feed = async (p: P, query = '') => {
  const res = await call('GET', `/api/feed${query}`, undefined, p.cookie);
  expect(res.status).toBe(200);
  return FeedResponseSchema.parse(await res.json());
};
const follow = async (by: P, who: string) => expect((await call('POST', `/api/follows/${who}`, undefined, by.cookie)).status).toBe(200);
const block = async (by: P, who: string) => expect((await call('POST', '/api/blocks', { userId: who }, by.cookie)).status).toBe(200);
const react = (p: P, body: unknown) => call('POST', '/api/feed/reactions', body, p.cookie);

const climb = (label = 'V4', grade = 4) => {
  const id = `c${++seq}`;
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${id}', 's1', ${seq}, 0, 0, '${label}', ${grade}, '#7f0f7e', '[]', 0)`);
  return id;
};
const send = (user: string, at: number, o: { wall?: string; label?: string; grade?: number } = {}) => {
  const id = `a${++seq}`;
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, hold_until)
    values ('${id}', 'ca${seq}', '${user}', '${climb(o.label, o.grade)}', 's1', '${o.wall ?? 'w1'}', 'sst', 'vekt', 0, 'CORE', ${at}, ${at}, 'verified', 1, null)`);
  return id;
};
const sessionOf = (id: string, day = TODAY) => `${id}:sst:${day}`;

describe('suggestions', () => {
  it('counts game-off sends, not unscored ones', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    const off = (user: string, at: number, reason: string) => {
      const id = send(user, at);
      f.db.exec(`update ascents set counts_for_territory = 0, reason = '${reason}' where id = '${id}'`);
    };
    off(a.id, NOW - 5 * DAY, 'game_off');
    off(b.id, NOW - 4 * DAY, 'game_off');
    off(c.id, NOW - 3 * DAY, 'stale');
    expect((await suggestions(f.env.DB, a.id, 'sst', NOW)).map((p) => p.userId)).toEqual([b.id]);
  });

  it('a climber who follows nobody gets climbers on the same walls, most shared first, and the gym page below', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    const d = await player('Di');
    f.db.exec(`insert into players (id, display_name, birth_year, is_character) values ('char-1', 'Bot', 1990, 1)`);
    send(a.id, NOW - 10 * DAY, { wall: 'w1' });
    send(a.id, NOW - 10 * DAY + HOUR, { wall: 'w2' });
    send(b.id, NOW - 8 * DAY, { wall: 'w1' });
    send(b.id, NOW - 8 * DAY + HOUR, { wall: 'w2' });
    send(c.id, NOW - 6 * DAY, { wall: 'w1' });
    send(d.id, NOW - 4 * DAY, { wall: 'w1' });
    send(d.id, NOW - 4 * DAY + HOUR, { wall: 'w2' });
    send('char-1', NOW - 2 * DAY, { wall: 'w1' });
    send('char-1', NOW - 2 * DAY + HOUR, { wall: 'w2' });
    f.db.exec(`update players set show_name = 0 where id = '${d.id}'`);

    const r = await feed(a);
    expect(r.suggestions?.map((p) => p.userId)).toEqual([b.id, c.id]);
    expect(r.suggestions![0]).toMatchObject({ name: 'Bo', followable: true, following: false, grade: 'V4' });
    // The gym view's first page: Bo's and Cy's sessions are in it, never the character's.
    const authors = r.cards.flatMap((card) => (card.type === 'session' ? [card.person.userId] : []));
    expect(authors).toEqual(expect.arrayContaining([b.id, c.id]));
    expect(authors).not.toContain('char-1');
  });

  it("keeps the climber's own cards and adds This gym's without repeating a session the gym merged", async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(a.id, NOW - 2 * HOUR);
    send(b.id, NOW - 2 * HOUR + 10 * 60_000);
    send(a.id, NOW - 3 * DAY); // a private day: Ada's own, never in This gym
    expect((await call('PUT', `/api/sessions/sst/2026-11-15/privacy`, { private: true }, a.cookie)).status).toBe(200);
    const r = await feed(a);
    expect(r.suggestions?.map((p) => p.userId)).toEqual([b.id]);
    const together = r.cards.filter((c) => c.type === 'together');
    expect(together).toHaveLength(1);
    const own = r.cards.filter((c): c is SessionCard => c.type === 'session');
    expect(own.map((c) => [c.id, c.private])).toEqual([[sessionOf(a.id, '2026-11-15'), true]]);
    expect(new Set(r.cards.map((c) => c.id)).size).toBe(r.cards.length);
  });

  it('with no sends of your own, the climbers with the most sends at your home gym this week', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    send(c.id, NOW - 2 * HOUR);
    send(b.id, NOW - 3 * HOUR);
    send(b.id, NOW - 2 * HOUR);
    send(c.id, NOW - 20 * DAY); // not this week
    send(c.id, NOW - 20 * DAY + HOUR);
    expect((await feed(a)).suggestions?.map((p) => p.userId)).toEqual([b.id, c.id]);
    // A private account takes new followers from its crew only, so it is never suggested.
    f.db.exec(`update players set private_account = 1 where id = '${b.id}'`);
    expect((await feed(a)).suggestions?.map((p) => p.userId)).toEqual([c.id]);
  });

  it('leaves out followed, crew and blocked climbers; a following with posts gets no suggestions', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    const d = await player('Di');
    const e = await player('Ed');
    const g = await player('Gil');
    send(b.id, NOW - 5 * HOUR);
    send(c.id, NOW - 4 * HOUR);
    send(d.id, NOW - 3 * HOUR);
    send(e.id, NOW - 2 * HOUR);
    send(g.id, NOW - HOUR);
    await block(a, c.id);
    const r = await call('POST', '/api/crews', { name: 'Crux Club' }, a.cookie);
    const { inviteCode } = (await r.json()) as { inviteCode: string };
    expect((await call('POST', '/api/crews/join', { inviteCode }, d.cookie)).status).toBe(200);
    await follow(a, e.id);
    // Straight from the function: the route would not ask, since Ada's Following has Di's and Ed's posts.
    expect((await suggestions(f.env.DB, a.id, 'sst', NOW)).map((p) => p.userId)).toEqual([g.id, b.id]);

    const after = await feed(a);
    expect(after.suggestions).toBeNull();
    expect(after.cards.some((card) => card.type === 'session' && card.person.userId === e.id)).toBe(true);
  });
});

describe('feed reactions', () => {
  it('toggles a reaction on a session: the card shows it, a second call takes it back', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    send(b.id, NOW - HOUR);
    const on = await react(a, { targetType: 'session', targetId: sessionOf(b.id), kind: 'BURL' });
    expect(on.status).toBe(200);
    expect(await on.json()).toMatchObject({ on: true, reactions: { counts: { BURL: 1 }, mine: ['BURL'] } });
    const card = (await feed(a)).cards.find((c): c is SessionCard => c.type === 'session')!;
    expect(card.reactions).toEqual({ counts: { SEND: 0, BURL: 1, CLEAN: 0, RESPECT: 0 }, mine: ['BURL'] });

    const off = await react(a, { targetType: 'session', targetId: sessionOf(b.id), kind: 'BURL' });
    expect(await off.json()).toMatchObject({ on: false, reactions: { counts: { BURL: 0 }, mine: [] } });
    const again = (await feed(a)).cards.find((c): c is SessionCard => c.type === 'session')!;
    expect(again.reactions.counts.BURL).toBe(0);
  });

  it('own, private, blocked, hidden-name, missing and malformed targets all get the same 404', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    const d = await player('Di');
    const h = await player('Hu');
    send(a.id, NOW - HOUR);
    send(b.id, NOW - HOUR);
    send(c.id, NOW - HOUR);
    send(d.id, NOW - HOUR);
    send(h.id, NOW - HOUR);
    expect((await call('PUT', `/api/sessions/sst/${TODAY}/privacy`, { private: true }, b.cookie)).status).toBe(200);
    await block(c, a.id);
    f.db.exec(`update players set show_name = 0 where id = '${h.id}'`);

    const targets = [sessionOf(a.id), sessionOf(b.id), sessionOf(c.id), sessionOf(h.id), sessionOf(d.id, '2026-11-17'), 'nonsense', `${d.id}:grade:9`];
    const bodies = [];
    for (const targetId of targets) {
      const type = targetId.includes(':grade:') ? 'milestone' : 'session';
      const res = await react(a, { targetType: type, targetId, kind: type === 'milestone' ? 'RESPECT' : 'SEND' });
      expect(res.status, targetId).toBe(404);
      bodies.push(await res.text());
    }
    expect(new Set(bodies).size).toBe(1);
    expect(f.db.prepare('select count(*) as n from reactions').get()).toEqual({ n: 0 });
    // Di's session today is open to react to.
    expect((await react(a, { targetType: 'session', targetId: sessionOf(d.id), kind: 'SEND' })).status).toBe(200);
  });

  it('respect works on any session whose page opens, past the feed window; a private one is still 404', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    const OLD = '2026-10-09'; // 40 days back: no feed card any more, but the page still opens
    send(b.id, NOW - 40 * DAY);
    send(b.id, NOW - 41 * DAY);
    const res = await react(a, { targetType: 'session', targetId: sessionOf(b.id, OLD), kind: 'RESPECT' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ on: true, reactions: { counts: { RESPECT: 1 }, mine: ['RESPECT'] } });

    expect((await call('PUT', `/api/sessions/sst/2026-10-08/privacy`, { private: true }, b.cookie)).status).toBe(200);
    expect((await react(a, { targetType: 'session', targetId: sessionOf(b.id, '2026-10-08'), kind: 'RESPECT' })).status).toBe(404);
    expect(f.db.prepare('select count(*) as n from reactions').get()).toEqual({ n: 1 });
  });

  it('a milestone takes RESPECT only; congratulating shows on the card', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    send(b.id, NOW - 10 * DAY, { label: 'V3', grade: 3 });
    send(b.id, NOW - 3 * DAY, { label: 'V5', grade: 5 });
    const id = `${b.id}:grade:5`;
    expect((await react(a, { targetType: 'milestone', targetId: id, kind: 'SEND' })).status).toBe(400);
    expect((await react(b, { targetType: 'milestone', targetId: id, kind: 'RESPECT' })).status).toBe(404);
    expect((await react(a, { targetType: 'milestone', targetId: id, kind: 'RESPECT' })).status).toBe(200);
    const card = (await feed(a)).cards.find((c): c is MilestoneCard => c.type === 'milestone' && c.id === id)!;
    expect(card).toMatchObject({ congrats: 1, mine: true });
  });

  it("a reaction on a session that goes private is kept but not shown, even to its owner", async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(b.id, NOW - HOUR);
    expect((await react(a, { targetType: 'session', targetId: sessionOf(b.id), kind: 'SEND' })).status).toBe(200);
    expect((await call('PUT', `/api/sessions/sst/${TODAY}/privacy`, { private: true }, b.cookie)).status).toBe(200);
    const card = (await feed(b)).cards.find((c): c is SessionCard => c.type === 'session' && c.id === sessionOf(b.id))!;
    expect(card).toMatchObject({ private: true, own: true });
    expect(card.reactions).toEqual({ counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 0 }, mine: [] });
    expect(f.db.prepare('select count(*) as n from reactions').get()).toEqual({ n: 1 });
  });
});
