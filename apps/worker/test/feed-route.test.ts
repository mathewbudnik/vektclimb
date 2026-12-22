// GET /api/feed: session posts worked out on read, with every audience and name rule (the Feed).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FeedResponseSchema, type SessionCard, type TogetherCard } from '@vekt/shared';
import { app } from '../src/index';
import { DAY, HOUR, NOW, addMemorial, addPlayer, fixture, type Fixture } from './sets-fixture';

const ORIGIN = 'http://localhost';
const TODAY = '2026-11-18'; // NOW is 12:00 Chicago
const MINUTE = 60_000;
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
      headers: { 'content-type': 'application/json', origin: ORIGIN, 'cf-connecting-ip': `10.8.0.${++ip % 250}`, ...(cookie ? { cookie } : {}) },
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
  expect(res.headers.get('cache-control')).toBe('private, no-store');
  return FeedResponseSchema.parse(await res.json());
};
const sessions = async (p: P, query = '') => (await feed(p, query)).cards.filter((c): c is SessionCard => c.type === 'session');
const authors = async (p: P, query = '') => (await sessions(p, query)).map((c) => c.person.userId);

const follow = async (by: P, who: string) => expect((await call('POST', `/api/follows/${who}`, undefined, by.cookie)).status).toBe(200);
async function crewOf(...ps: P[]) {
  const r = await call('POST', '/api/crews', { name: 'Crux Club' }, ps[0]!.cookie);
  const { inviteCode } = (await r.json()) as { inviteCode: string };
  for (const p of ps.slice(1)) expect((await call('POST', '/api/crews/join', { inviteCode }, p.cookie)).status).toBe(200);
}

const climb = (label = 'V4', grade = 4, color = '#7f0f7e') => {
  const id = `c${++seq}`;
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${id}', 's1', ${seq}, 0, 0, '${label}', ${grade}, '${color}', '[]', 0)`);
  return id;
};
const send = (user: string, at: number, o: { eff?: number; label?: string; grade?: number; flash?: boolean; counts?: boolean; holdUntil?: number; wall?: string; climbId?: string; gym?: string; reason?: string } = {}) => {
  const id = `a${++seq}`;
  const climbId = o.climbId ?? climb(o.label, o.grade);
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, hold_until, reason)
    values ('${id}', 'ca${seq}', '${user}', '${climbId}', 's1', '${o.wall ?? (o.gym === 'memorial' ? 'memorial-w1' : 'w1')}', '${o.gym ?? 'sst'}', 'vekt', ${o.flash ? 1 : 0}, 'CORE', ${at}, ${o.eff ?? at}, 'verified', ${o.counts === false ? 0 : 1}, ${o.holdUntil ?? 'null'}, ${o.reason ? `'${o.reason}'` : 'null'})`);
  return id;
};
/** A hard scored send from before the window, so a day of new highs (V3 then V5) is no grade milestone (feed-milestones.test.ts). */
const veteran = (...users: string[]) => users.forEach((u) => send(u, NOW - 40 * DAY, { label: 'V12', grade: 12 }));
const took = (user: string, unit: string, at: number, kind = 'wall', type = 'held') =>
  f.db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at)
    values ('e${++seq}', 'sst', '${unit}:CORE', '${unit}', '${kind}', 'CORE', '${type}', '${user}', null, ${at})`);

describe('feed route', () => {
  it('signed out gets 401', async () => {
    expect((await call('GET', '/api/feed')).status).toBe(401);
  });

  it("a followed climber's day is one session card: sends, flashes, hardest and grades hardest first", async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    veteran(b.id);
    send(b.id, NOW - 3 * HOUR, { label: 'V3', grade: 3 });
    send(b.id, NOW - 2 * HOUR, { label: 'V5', grade: 5, flash: true });
    send(b.id, NOW - HOUR, { label: 'V4', grade: 4 });
    send(b.id, NOW - HOUR, { counts: false }); // unscored: left out
    const r = await feed(a);
    expect(r).toMatchObject({ caughtUp: true, nextBefore: null, suggestions: null });
    expect(r.cards).toHaveLength(1);
    const card = r.cards[0] as SessionCard;
    expect(card).toMatchObject({
      type: 'session', id: `${b.id}:sst:${TODAY}`, at: NOW - HOUR, gym: 'sst', day: TODAY, start: NOW - 3 * HOUR, end: NOW - HOUR,
      private: false, own: false, sends: 3, flashes: 1, hardest: 'V5', moreGrades: 0, piecesTaken: [], pieceNames: [], faNames: [],
    });
    expect(card.grades).toEqual([{ grade: 'V5', hold: 'Purple' }, { grade: 'V4', hold: 'Purple' }, { grade: 'V3', hold: 'Purple' }]);
    expect(card.person).toMatchObject({ userId: b.id, name: 'Bo', followable: true, following: true, grade: 'V12' });
    expect(card.person.ink).not.toBeNull();
    expect(card.reactions).toEqual({ counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 0 }, mine: [] });
  });

  it('game-off sends make a session card; unscored sends with other reasons stay out', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    send(b.id, NOW - 2 * HOUR, { label: 'V3', grade: 3, counts: false, reason: 'game_off' });
    send(b.id, NOW - HOUR, { label: 'V5', grade: 5, counts: false, reason: 'game_off' });
    send(b.id, NOW - HOUR, { counts: false, reason: 'stale' });
    const [card] = await sessions(a);
    expect(card).toMatchObject({ sends: 2, hardest: 'V5' });
  });

  it('a send logged now for an earlier day shows on that day\'s card; a long-ago logged_at stays out of the window', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    send(b.id, NOW - HOUR, { eff: NOW - 2 * DAY, label: 'V3', grade: 3, counts: false, reason: 'game_off' });
    send(b.id, NOW - 40 * DAY, { eff: NOW - 41 * DAY, label: 'V4', grade: 4, counts: false, reason: 'game_off' });
    const cards = await sessions(a);
    expect(cards.map((c) => [c.day, c.sends])).toEqual([['2026-11-16', 1]]);
  });

  it('a private day older than the feed window stays private for a send logged now', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    send(b.id, NOW - HOUR, { eff: NOW - 40 * DAY, counts: false, reason: 'game_off' });
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(NOW - 40 * DAY);
    f.db.exec(`insert into session_privacy (user_id, gym_slug, day, private, updated_at) values ('${b.id}', 'sst', '${day}', 1, 0)`);
    expect(await sessions(a)).toEqual([]);
  });

  it('two followed climbers with overlapping sessions come back as one together card; a private one stays out', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    const d = await player('Di');
    await follow(a, b.id);
    await follow(a, c.id);
    await follow(a, d.id);
    send(b.id, NOW - 3 * HOUR);
    send(b.id, NOW - 2 * HOUR);
    send(c.id, NOW - 2 * HOUR - 30 * MINUTE);
    send(c.id, NOW - HOUR);
    send(d.id, NOW - 2 * HOUR);
    expect((await call('PUT', `/api/sessions/sst/${TODAY}/privacy`, { private: true }, d.cookie)).status).toBe(200);
    const r = await feed(a);
    expect(r.cards).toHaveLength(1);
    const card = r.cards[0] as TogetherCard;
    expect(card.type).toBe('together');
    expect(card).toMatchObject({ gym: 'sst', day: TODAY, start: NOW - 3 * HOUR, end: NOW - HOUR, at: NOW - HOUR });
    expect(card.people.map((p) => [p.person.name, p.sessionId, p.sends])).toEqual([
      ['Bo', `${b.id}:sst:${TODAY}`, 2],
      ['Cy', `${c.id}:sst:${TODAY}`, 2],
    ]);
    expect(JSON.stringify(r)).not.toContain('Di');
  });

  it('shows at most 8 grades and counts the rest; your own sessions are in your feed', async () => {
    const a = await player('Ada');
    for (let i = 0; i < 11; i++) send(a.id, NOW - HOUR - i * MINUTE, { label: `V${i}`, grade: i });
    const [card] = await sessions(a);
    expect(card).toMatchObject({ own: true, sends: 11, hardest: 'V10', moreGrades: 3 });
    expect(card!.grades.map((g) => g.grade)).toEqual(['V10', 'V9', 'V8', 'V7', 'V6', 'V5', 'V4', 'V3']);
  });

  it('a private session is gone for followers and the gym, and marked private for its owner', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    send(b.id, NOW - HOUR);
    expect((await call('PUT', `/api/sessions/sst/${TODAY}/privacy`, { private: true }, b.cookie)).status).toBe(200);
    expect(await sessions(a)).toEqual([]);
    expect(await sessions(a, '?view=gym')).toEqual([]);
    expect((await sessions(b)).map((c) => c.private)).toEqual([true]);
    expect(await sessions(b, '?view=gym')).toEqual([]);
  });

  it('a held send shows only once its hold ends; a deleted send takes its session with it', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    const held = send(b.id, NOW - HOUR, { holdUntil: NOW + HOUR });
    expect(await sessions(a)).toEqual([]);
    vi.setSystemTime(NOW + 2 * HOUR);
    expect((await sessions(a)).map((c) => c.sends)).toEqual([1]);
    // Ascents are append-only outside the account purge; lift the guard to show a removed send leaves no post behind.
    f.db.exec('drop trigger ascents_no_delete');
    f.db.exec(`delete from ascents where id = '${held}'`);
    expect(await sessions(a)).toEqual([]);
  });

  it('leaves out sessions older than four weeks', async () => {
    const a = await player('Ada');
    send(a.id, NOW - 29 * DAY);
    send(a.id, NOW - 27 * DAY);
    expect((await sessions(a)).map((c) => c.end)).toEqual([NOW - 27 * DAY]);
  });

  it('a name switched off after a follow shows as A climber; a stranger never sees it in the gym view', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    await follow(a, b.id);
    f.db.exec(`update players set show_name = 0 where id = '${b.id}'`);
    send(b.id, NOW - HOUR);
    send(c.id, NOW - 2 * HOUR);
    const [card] = await sessions(a);
    expect(card!.person).toMatchObject({ userId: b.id, name: 'A climber', ink: null, grade: null, followable: false, following: true });
    expect(await authors(a, '?view=gym')).toEqual([b.id, c.id]);
    expect(await authors(c, '?view=gym')).toEqual([c.id]);
    // Bo follows nobody, so his Following adds This gym (spec call 5): his own card there carries his name.
    expect((await sessions(b)).filter((x) => x.own).map((x) => x.person.name)).toEqual(['Bo']);
  });

  it("a private account's sessions reach its crew and earlier followers only; a stranger can't follow; blocks win", async () => {
    const [a, b, c, d, e] = [await player('Ada'), await player('Bo'), await player('Cy'), await player('Di'), await player('Ed')];
    await follow(a, b.id);
    await follow(e, b.id);
    await crewOf(d, b);
    expect((await call('POST', '/api/me/privacy', { privateAccount: true }, b.cookie)).status).toBe(200);
    send(b.id, NOW - HOUR);
    send(c.id, NOW - 2 * HOUR);
    expect(await authors(a)).toEqual([b.id]);
    expect((await sessions(a))[0]!.person).toMatchObject({ name: 'Bo', following: true, followable: false });
    expect(await authors(a, '?view=gym')).toEqual([b.id, c.id]);
    expect(await authors(c, '?view=gym')).toEqual([c.id]);
    expect(await authors(d, '?view=crew')).toEqual([b.id]);
    expect((await call('POST', `/api/follows/${b.id}`, undefined, c.cookie)).status).toBe(404);
    expect((await call('POST', '/api/blocks', { userId: e.id }, b.cookie)).status).toBe(200);
    expect(await authors(e, '?view=gym')).toEqual([c.id]);
  });

  it('a name under a moderation hold is hidden the same way (Ruling E)', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    await follow(a, b.id);
    f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('player', '${b.id}', ${NOW})`);
    send(b.id, NOW - HOUR);
    expect((await sessions(a)).map((x) => x.person.name)).toEqual(['A climber']);
    expect(await authors(c, '?view=gym')).toEqual([]);
    expect((await sessions(b)).map((x) => x.person.name)).toEqual(['Bo']);
  });

  it('a crewmate is in Following and Crew without a follow row, named even with their name off', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await crewOf(a, b);
    f.db.exec(`update players set show_name = 0 where id = '${b.id}'`);
    send(b.id, NOW - HOUR);
    send(a.id, NOW - 2 * HOUR);
    expect(await authors(a)).toEqual([b.id, a.id]);
    expect(await authors(a, '?view=crew')).toEqual([b.id, a.id]);
    expect((await sessions(a, '?view=crew'))[0]!.person).toMatchObject({ name: 'Bo', following: false, followable: true });
  });

  it('crew view with no crew is empty and caught up', async () => {
    const a = await player('Ada');
    send(a.id, NOW - HOUR);
    expect(await feed(a, '?view=crew')).toEqual({ cards: [], nextBefore: null, caughtUp: true, suggestions: null });
  });

  it('a block either way removes cards from every view', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    await crewOf(a, b);
    send(a.id, NOW - 2 * HOUR);
    send(b.id, NOW - HOUR);
    send(c.id, NOW - 3 * HOUR);
    expect(await authors(a, '?view=crew')).toEqual([b.id, a.id]);
    expect(await authors(a, '?view=gym')).toEqual([b.id, a.id, c.id]);
    expect((await call('POST', '/api/blocks', { userId: b.id }, a.cookie)).status).toBe(200);
    expect((await call('POST', '/api/blocks', { userId: a.id }, c.cookie)).status).toBe(200);
    expect(await authors(a, '?view=crew')).toEqual([a.id]);
    expect(await authors(a)).toEqual([a.id]);
    expect(await authors(a, '?view=gym')).toEqual([a.id]);
    expect(await authors(b, '?view=crew')).toEqual([b.id]);
    expect(await authors(c, '?view=gym')).toEqual([b.id, c.id]);
  });

  it("a game character's sends never make a card", async () => {
    const a = await player('Ada');
    f.db.exec(`insert into players (id, display_name, is_character) values ('char-sst-1', 'Vesper', 1)`);
    send('char-sst-1', NOW - HOUR);
    addPlayer(f.db, 'gone', 'Gone');
    f.db.exec(`update players set deleted_at = ${NOW} where id = 'gone'`);
    send('gone', NOW - HOUR);
    expect(await sessions(a, '?view=gym')).toEqual([]);
  });

  it('the gym view is the home gym only', async () => {
    const a = await player('Ada');
    f.db.exec(`insert into gyms (id, slug, name, timezone, lat, lng, open_hours_json, config_json)
      select 'memorial', 'memorial', 'Memorial City', timezone, lat, lng, open_hours_json, config_json from gyms where id = 'sst'`);
    f.db.exec(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('mw1', 'memorial', 'Memorial Wall', '[]', '{}', 0)`);
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('ms1', 'mw1', 'turf', ${NOW - 60 * DAY})`);
    addPlayer(f.db, 'u1', 'Uma');
    send('u1', NOW - HOUR);
    f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory)
      values ('am', 'cam', 'u1', '${climb()}', 'ms1', 'mw1', 'memorial', 'vekt', 0, 'CORE', ${NOW - 2 * HOUR}, ${NOW - 2 * HOUR}, 'verified', 1)`);
    expect((await sessions(a, '?view=gym')).map((c) => c.gym)).toEqual(['sst']);
    f.db.exec(`update players set home_gym_id = 'memorial' where id = '${a.id}'`);
    expect((await sessions(a, '?view=gym')).map((c) => c.gym)).toEqual(['memorial']);
  });

  it('pages 25 sessions as 20 then 5, with a tie on the page edge repeated or skipped nowhere', async () => {
    const viewer = await player('Ada');
    // Sessions 31 minutes apart so none join into a together card. A tie needs two gyms: same gym and day would merge.
    addMemorial(f.db);
    for (let i = 0; i < 25; i++) {
      const id = `u${String(i).padStart(2, '0')}`;
      addPlayer(f.db, id, `Climber ${i}`);
      await follow(viewer, id);
      send(id, NOW - (i === 20 ? 19 : i) * 31 * MINUTE, i === 20 ? { gym: 'memorial' } : {}); // positions 19 and 20 share one end
    }
    const first = await feed(viewer);
    expect(first.cards).toHaveLength(20);
    expect(first.caughtUp).toBe(false);
    expect(first.nextBefore).toBe(`${first.cards[19]!.at}:${first.cards[19]!.id}`);
    const second = await feed(viewer, `?before=${encodeURIComponent(first.nextBefore!)}`);
    expect(second.cards).toHaveLength(5);
    expect(second).toMatchObject({ caughtUp: true, nextBefore: null });
    const ids = [...first.cards, ...second.cards].map((c) => c.id);
    expect(new Set(ids).size).toBe(25);
    const sorted = [...first.cards, ...second.cards].map((c) => [c.at, c.id] as const);
    for (let i = 1; i < sorted.length; i++) {
      const [pa, pi] = sorted[i - 1]!;
      const [ca, ci] = sorted[i]!;
      expect(pa > ca || (pa === ca && pi > ci)).toBe(true);
    }
  });

  it('exactly 20 sessions are one page and caught up', async () => {
    const viewer = await player('Ada');
    for (let i = 0; i < 20; i++) {
      addPlayer(f.db, `u${i}`, `Climber ${i}`);
      send(`u${i}`, NOW - (i + 1) * 31 * MINUTE);
    }
    expect(await feed(viewer, '?view=gym')).toMatchObject({ caughtUp: true, nextBefore: null });
  });

  it('refuses a bad view or cursor with 400', async () => {
    const a = await player('Ada');
    for (const q of ['?view=world', '?before=abc', '?before=12', '?before=:x', '?before=12x:y'])
      expect((await call('GET', `/api/feed${q}`, undefined, a.cookie)).status).toBe(400);
  });

  it('pieces taken that day are listed with their shown names; FA names follow the moderation rule', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    await follow(a, b.id);
    send(b.id, NOW - HOUR);
    took(b.id, 'w1', NOW - HOUR);
    took(b.id, 'w2', NOW - DAY); // yesterday: another session
    took(b.id, 'r1', NOW - HOUR, 'region'); // a region, not a piece
    took(b.id, 'w2', NOW - HOUR, 'wall', 'lost');
    const named = climb();
    const held = climb();
    f.db.exec(`update climbs set fa_user_id = '${b.id}', fa_name = 'Crimp Cathedral', fa_at = ${NOW - HOUR} where id = '${named}'`);
    f.db.exec(`update climbs set fa_user_id = '${b.id}', fa_name = 'Rude Word', fa_at = ${NOW - HOUR} where id = '${held}'`);
    f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('fa', '${held}', ${NOW})`);
    const [card] = await sessions(a);
    expect(card).toMatchObject({ piecesTaken: ['w1'], pieceNames: ['The Arch'], faNames: [{ wall: 'The Arch', name: 'Crimp Cathedral' }] });
    expect((await sessions(b))[0]!.faNames.map((x) => x.name).sort()).toEqual(['Crimp Cathedral', 'Rude Word']);
  });

  it("reads a session's reactions, leaving out blocked reactors", async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    await follow(a, b.id);
    send(b.id, NOW - HOUR);
    const sid = `${b.id}:sst:${TODAY}`;
    f.db.exec(`insert into reactions (id, user_id, target_type, target_id, kind, created_at) values
      ('r1', '${a.id}', 'session', '${sid}', 'BURL', ${NOW}), ('r2', '${c.id}', 'session', '${sid}', 'BURL', ${NOW}),
      ('r3', '${c.id}', 'ascent', '${sid}', 'SEND', ${NOW})`);
    expect((await sessions(a))[0]!.reactions).toEqual({ counts: { SEND: 0, BURL: 2, CLEAN: 0, RESPECT: 0 }, mine: ['BURL'] });
    expect((await call('POST', '/api/blocks', { userId: c.id }, a.cookie)).status).toBe(200);
    expect((await sessions(a))[0]!.reactions.counts.BURL).toBe(1);
  });

  it("each climber in a together card carries their own session's reactions", async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    await follow(a, b.id);
    await follow(a, c.id);
    send(b.id, NOW - 3 * HOUR);
    send(b.id, NOW - 2 * HOUR);
    send(c.id, NOW - 2 * HOUR - 30 * MINUTE);
    send(c.id, NOW - HOUR);
    const bs = `${b.id}:sst:${TODAY}`;
    f.db.exec(`insert into reactions (id, user_id, target_type, target_id, kind, created_at) values
      ('r1', '${a.id}', 'session', '${bs}', 'SEND', ${NOW}), ('r2', '${c.id}', 'session', '${bs}', 'CLEAN', ${NOW})`);
    const card = (await feed(a)).cards[0] as TogetherCard;
    expect(card.type).toBe('together');
    const by = Object.fromEntries(card.people.map((p) => [p.person.name, p.reactions]));
    expect(by.Bo).toEqual({ counts: { SEND: 1, BURL: 0, CLEAN: 1, RESPECT: 0 }, mine: ['SEND'] });
    expect(by.Cy).toEqual({ counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 0 }, mine: [] });
  });

  it('counts the comments the viewer can see on each public session: not a blocked author, not one they reported, 0 when private', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    const d = await player('Di');
    await follow(a, b.id);
    await follow(a, d.id);
    send(b.id, NOW - 5 * HOUR);
    send(d.id, NOW - HOUR);
    const bs = `${b.id}:sst:${TODAY}`;
    const ds = `${d.id}:sst:${TODAY}`;
    const post = (by: P, owner: P) => call('POST', `/api/sessions/${owner.id}/sst/${TODAY}/comments`, { body: 'Nice' }, by.cookie);
    for (const by of [a, b, c]) expect((await post(by, b)).status).toBe(201);
    expect((await post(a, d)).status).toBe(201);
    const counts = async () => Object.fromEntries((await sessions(a)).map((s) => [s.id, s.comments]));
    expect(await counts()).toEqual({ [bs]: 3, [ds]: 1 });
    // Ada reports Bo's own comment: she stops counting it.
    const { id: bosComment } = f.db.prepare('select id from session_comments where author_id = ?').get(b.id) as { id: string };
    expect((await call('POST', '/api/reports', { targetType: 'comment', targetId: bosComment, reason: 'spam' }, a.cookie)).status).toBe(200);
    expect(await counts()).toEqual({ [bs]: 2, [ds]: 1 });
    // A block either way drops Cy's comment.
    expect((await call('POST', '/api/blocks', { userId: c.id }, a.cookie)).status).toBe(200);
    expect(await counts()).toEqual({ [bs]: 1, [ds]: 1 });
    // A held comment drops out for everyone but its author; a deleted author's comment drops out too.
    const e = await player('Ed');
    const g = await player('Gus');
    for (const by of [e, g]) expect((await post(by, b)).status).toBe(201);
    expect(await counts()).toEqual({ [bs]: 3, [ds]: 1 });
    const idOf = (who: P) => (f.db.prepare('select id from session_comments where author_id = ? and owner_id = ?').get(who.id, b.id) as { id: string }).id;
    f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('comment', '${idOf(e)}', ${NOW}), ('comment', '${idOf(a)}', ${NOW})`);
    f.db.exec(`update players set deleted_at = ${NOW} where id = '${g.id}'`);
    expect(await counts()).toEqual({ [bs]: 1, [ds]: 1 }); // Ada's own held comment still counts for her
    // Di's session goes private: Di sees it marked private with no count.
    expect((await call('PUT', `/api/sessions/sst/${TODAY}/privacy`, { private: true }, d.cookie)).status).toBe(200);
    const own = (await sessions(d)).find((s) => s.id === ds)!;
    expect(own).toMatchObject({ private: true, comments: 0 });
  });
});
