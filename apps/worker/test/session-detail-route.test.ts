// GET /api/sessions/:userId/:gym/:day and its comments: the session page, with the feed's audience and name rules.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COMMENT_MAX, SessionCommentSchema, SessionDetailSchema, type SessionDetail } from '@vekt/shared';
import { app } from '../src/index';
import { purgeDeleted } from '../src/purge';
import { DAY, HOUR, NOW, fixture, type Fixture } from './sets-fixture';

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
  const room = { getState: async () => ({ layers: [], asOf: NOW, version: 1 }), crewChanged: vi.fn(async () => {}), forgetNames: async () => {}, rebuild: async () => [] };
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

const climb = (label = 'V4', grade = 4, color = '#7f0f7e') => {
  const id = `c${++seq}`;
  f.db.exec(`insert into climbs (id, set_id, spatial_index, pin_x, pin_y, grade_label, grade_numeric, hold_color, style_tags_json, is_feature)
    values ('${id}', 's1', ${seq}, 0, 0, '${label}', ${grade}, '${color}', '[]', 0)`);
  return id;
};
const send = (user: string, at: number, o: { eff?: number; label?: string; grade?: number; flash?: boolean; counts?: boolean; reason?: string } = {}) => {
  const id = `a${++seq}`;
  f.db.exec(`insert into ascents (id, client_id, user_id, climb_id, set_id, wall_id, gym_id, source, is_flash, tier_at_send, logged_at, effective_at, geo_status, counts_for_territory, reason)
    values ('${id}', 'ca${seq}', '${user}', '${climb(o.label, o.grade)}', 's1', 'w1', 'sst', 'vekt', ${o.flash ? 1 : 0}, 'CORE', ${at}, ${o.eff ?? at}, 'verified', ${o.counts === false ? 0 : 1}, ${o.reason ? `'${o.reason}'` : 'null'})`);
  return id;
};
const visit = (user: string, first: number, last: number) =>
  f.db.exec(`insert into visits (user_id, gym_id, local_day, first_seen, last_seen) values ('${user}', 'sst', '${TODAY}', ${first}, ${last})`);

const path = (owner: P, day = TODAY) => `/api/sessions/${owner.id}/sst/${day}`;
const detail = async (viewer: P, owner: P) => {
  const res = await call('GET', path(owner), undefined, viewer.cookie);
  expect(res.status).toBe(200);
  return SessionDetailSchema.parse(await res.json());
};
const status = async (viewer: P, owner: P) => (await call('GET', path(owner), undefined, viewer.cookie)).status;
const comment = (viewer: P, owner: P, body: unknown = { body: 'Nice' }) => call('POST', `${path(owner)}/comments`, body, viewer.cookie);
const follow = async (by: P, who: P) => expect((await call('POST', `/api/follows/${who.id}`, undefined, by.cookie)).status).toBe(200);

describe('session detail route', () => {
  it("a private account's session opens for its crew and earlier followers only, by its URL too; a block wins", async () => {
    const [a, b, c, d] = [await player('Ada'), await player('Bo'), await player('Cy'), await player('Di')];
    await follow(a, b);
    await follow(c, b);
    f.db.exec(`update players set private_account = 1 where id = '${b.id}';
      insert into crews (id, gym_id, name, invite_code, created_by, created_at) values ('cr1', 'sst', 'Crew', 'ABC', '${d.id}', 0);
      insert into crew_members (crew_id, user_id, joined_at) values ('cr1', '${d.id}', 0), ('cr1', '${b.id}', 0)`);
    send(b.id, NOW - HOUR);
    const stranger = await player('Eve');
    expect(await status(stranger, b)).toBe(404);
    expect(await status(a, b)).toBe(200);
    expect(await status(d, b)).toBe(200);
    expect(await status(b, b)).toBe(200);
    expect((await call('POST', '/api/blocks', { userId: c.id }, b.cookie)).status).toBe(200);
    expect(await status(c, b)).toBe(404);
    expect((await comment(stranger, b)).status).toBe(404);
  });

  it("a private commenter's grade shows only to its crew and earlier followers", async () => {
    const [o, p, a, stranger] = [await player('Ola'), await player('Pip'), await player('Ada'), await player('Eve')];
    send(o.id, NOW - HOUR);
    send(p.id, NOW - 2 * DAY, { label: 'V5', grade: 5 });
    await follow(a, p);
    expect((await comment(p, o)).status).toBe(201);
    f.db.exec(`update players set private_account = 1 where id = '${p.id}'`);
    const gradeSeenBy = async (v: P) => (await detail(v, o)).comments.map((k) => [k.author.name, k.author.grade]);
    expect(await gradeSeenBy(a)).toEqual([['Pip', 'V5']]);
    expect(await gradeSeenBy(stranger)).toEqual([['Pip', null]]);
  });

  it('signed out gets 401', async () => {
    expect((await call('GET', `/api/sessions/x/sst/${TODAY}`)).status).toBe(401);
  });

  it('a send logged now for an earlier day opens that day\'s session, not today\'s', async () => {
    const a = await player('Ada');
    send(a.id, NOW - HOUR, { eff: NOW - 2 * DAY, label: 'V3', grade: 3 });
    const earlier = '2026-11-16';
    const res = await call('GET', path(a, earlier), undefined, a.cookie);
    expect(res.status).toBe(200);
    expect(SessionDetailSchema.parse(await res.json())).toMatchObject({ day: earlier, sends: 1, startAt: NOW - 2 * DAY });
    expect((await call('GET', path(a), undefined, a.cookie)).status).toBe(404);
  });

  it('a day with 120 sends reads the owner notes within the parameter limit', async () => {
    const a = await player('Ada');
    const first = send(a.id, NOW - 5 * HOUR);
    for (let i = 1; i < 120; i++) send(a.id, NOW - 5 * HOUR + i * 1000);
    f.db.exec(`update ascents set note = 'left heel' where id = '${first}'`);
    const d = await detail(a, a);
    expect(d.climbs).toHaveLength(120);
    expect(d.climbs.find((k) => k.ascentId === first)?.note).toBe('left heel');
  });

  it('the owner sees every send, with the reason for an unscored one; hardest first, then time', async () => {
    const a = await player('Ada');
    send(a.id, NOW - 3 * HOUR, { label: 'V3', grade: 3 });
    send(a.id, NOW - 2 * HOUR, { label: 'V5', grade: 5, flash: true });
    send(a.id, NOW - HOUR, { counts: false, reason: 'stale', label: 'V2', grade: 2 });
    const d = await detail(a, a);
    expect(d).toMatchObject({
      id: `${a.id}:sst:${TODAY}`, own: true, private: false, gym: 'sst', day: TODAY, startAt: NOW - 3 * HOUR, minutes: null,
      sends: 3, flashes: 1, hardest: 'V5', piecesTaken: [], pieceNames: [],
    });
    expect(d.person).toMatchObject({ userId: a.id, name: 'Ada' });
    expect(d.climbs.map((k) => [k.grade, k.scored, k.reason])).toEqual([['V5', true, null], ['V3', true, null], ['V2', false, 'stale']]);
    expect(d.climbs[0]).toMatchObject({ hold: 'Purple', holdHex: '#7f0f7e', wall: expect.any(String), flash: true });
    expect(d.reactions).toEqual({ counts: { SEND: 0, BURL: 0, CLEAN: 0, RESPECT: 0 }, mine: [] });
    expect(d.comments).toEqual([]);
  });

  it('another climber sees only scored sends; a session with none is 404', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(a.id, NOW - 2 * HOUR, { label: 'V3', grade: 3 });
    send(a.id, NOW - HOUR, { counts: false, reason: 'stale' });
    const d = await detail(b, a);
    expect(d).toMatchObject({ own: false, sends: 1 });
    expect(d.climbs).toHaveLength(1);
    expect(d.climbs.every((k) => k.scored && k.reason === null)).toBe(true);
    const c = await player('Cy');
    send(c.id, NOW - HOUR, { counts: false, reason: 'stale' });
    expect(await status(b, c)).toBe(404);
    expect((await call('GET', path(c), undefined, c.cookie)).status).toBe(200);
  });

  it('missing, malformed and unknown sessions are one and the same 404', async () => {
    const a = await player('Ada');
    send(a.id, NOW - HOUR);
    for (const p of [`/api/sessions/${a.id}/sst/2026-11-01`, `/api/sessions/${a.id}/nowhere/${TODAY}`, `/api/sessions/${a.id}/sst/2026-13-45`, `/api/sessions/nobody/sst/${TODAY}`]) {
      const res = await call('GET', p, undefined, a.cookie);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: 'not_found' });
    }
  });

  it('a private session is 404 for others and shows its owner private: true', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(a.id, NOW - HOUR);
    await follow(b, a);
    expect((await call('PUT', `/api/sessions/sst/${TODAY}/privacy`, { private: true }, a.cookie)).status).toBe(200);
    expect(await status(b, a)).toBe(404);
    expect((await detail(a, a)).private).toBe(true);
  });

  it('a block either way is 404', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    send(a.id, NOW - HOUR);
    expect((await call('POST', '/api/blocks', { userId: a.id }, b.cookie)).status).toBe(200);
    expect((await call('POST', '/api/blocks', { userId: c.id }, a.cookie)).status).toBe(200);
    expect(await status(b, a)).toBe(404);
    expect(await status(c, a)).toBe(404);
  });

  it('a hidden name: 404 for a stranger, "A climber" for a follower', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    send(a.id, NOW - HOUR);
    await follow(b, a);
    f.db.exec(`update players set show_name = 0 where id = '${a.id}'`);
    expect(await status(c, a)).toBe(404);
    expect((await detail(b, a)).person.name).toBe('A climber');
  });

  it('minutes come from the visit, null with none or under 10 minutes', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(a.id, NOW - HOUR);
    send(b.id, NOW - HOUR);
    expect((await detail(a, a)).minutes).toBeNull();
    visit(a.id, NOW - 90 * MINUTE, NOW - 30 * MINUTE);
    expect((await detail(b, a)).minutes).toBe(60);
    visit(b.id, NOW - 9 * MINUTE, NOW);
    expect((await detail(b, b)).minutes).toBeNull();
  });

  it('the pieces the climber took that day come with their names', async () => {
    const a = await player('Ada');
    send(a.id, NOW - HOUR);
    f.db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at)
      values ('e1', 'sst', 'w1:CORE', 'w1', 'wall', 'CORE', 'held', '${a.id}', null, ${NOW - HOUR})`);
    const d = await detail(a, a);
    expect(d.piecesTaken).toEqual(['w1']);
    expect(d.pieceNames).toHaveLength(1);
  });

  it("takes late in a gym-local day, past UTC midnight, still count", async () => {
    const a = await player('Ada');
    const day = '2026-11-17';
    const evening = Date.parse('2026-11-18T03:30:00Z'); // 21:30 in Chicago on the 17th
    send(a.id, evening - MINUTE);
    f.db.exec(`insert into layer_events (id, gym_id, layer_key, unit, unit_kind, tier, type, user_id, prev_user_id, at)
      values ('e2', 'sst', 'w1:CORE', 'w1', 'wall', 'CORE', 'held', '${a.id}', null, ${evening})`);
    const res = await call('GET', path(a, day), undefined, a.cookie);
    expect(SessionDetailSchema.parse(await res.json()).piecesTaken).toEqual(['w1']);
  });

  it('a reaction on the session shows in its tally', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(a.id, NOW - HOUR);
    expect((await call('POST', '/api/feed/reactions', { targetType: 'session', targetId: `${a.id}:sst:${TODAY}`, kind: 'SEND' }, b.cookie)).status).toBeLessThan(300);
    expect((await detail(b, a)).reactions).toEqual({ counts: { SEND: 1, BURL: 0, CLEAN: 0, RESPECT: 0 }, mine: ['SEND'] });
  });
});

describe('session detail: tries', () => {
  const tries = (user: string, n: number, at: number, climbId = climb()) =>
    f.db.exec(`insert into climb_tries (user_id, climb_id, gym_id, day, tries, updated_at) values ('${user}', '${climbId}', 'sst', '${TODAY}', ${n}, ${at})`);

  it('a day with only tries opens for its owner: no sends, the day\'s tries, started at the first tap', async () => {
    const a = await player('Ada');
    tries(a.id, 4, NOW - 2 * HOUR);
    tries(a.id, 3, NOW - HOUR);
    const d = await detail(a, a);
    expect(d).toMatchObject({ own: true, sends: 0, flashes: 0, hardest: null, climbs: [], tries: 7, startAt: NOW - 2 * HOUR });
  });

  it('a day with only tries is 404 for anyone else, and takes no comments', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    tries(a.id, 4, NOW - HOUR);
    expect(await status(b, a)).toBe(404);
    expect((await comment(a, a)).status).toBe(404);
  });

  it('the owner sees which try each send was and the day\'s tries; others see neither', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const id = send(a.id, NOW - HOUR, { label: 'V5', grade: 5 });
    f.db.exec(`update ascents set tries_before = 3 where id = '${id}'`);
    const { climb_id } = f.db.prepare('select climb_id from ascents where id = ?').get(id) as { climb_id: string };
    tries(a.id, 3, NOW - 2 * HOUR, climb_id);
    const own = await detail(a, a);
    expect(own.tries).toBe(3);
    expect(own.climbs[0]!.sentOnTry).toBe(4);
    const theirs = await detail(b, a);
    expect(theirs.tries).toBeUndefined();
    expect(theirs.climbs[0]!.sentOnTry).toBeUndefined();
  });
});

describe('session comments', () => {
  it('a posted comment appears in the page, own: true for its author', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(a.id, NOW - HOUR);
    const res = await comment(b, a, { body: '  Strong day  ' });
    expect(res.status).toBe(201);
    const posted = SessionCommentSchema.parse(await res.json());
    expect(posted).toMatchObject({ body: 'Strong day', at: NOW, own: true, author: { userId: b.id, name: 'Bo' } });
    const forB = await detail(b, a);
    expect(forB.comments).toEqual([posted]);
    const forA = await detail(a, a);
    expect(forA.comments).toEqual([{ ...posted, own: false, author: { ...posted.author, followable: true } }]); // followable is from Ada's side
  });

  it('a retry with the same id gives back the stored comment and uses no hourly room; a different body is 409 duplicate_id', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    send(a.id, NOW - HOUR);
    const id = '8E1C1C0E-3A52-4F3E-9C55-2A1A5B0F8C11';
    const first = await comment(b, a, { id, body: 'Strong day' });
    expect(first.status).toBe(201);
    const posted = SessionCommentSchema.parse(await first.json());
    expect(posted.id).toBe(id.toLowerCase());
    const stored = () => (f.db.prepare('select count(*) n from session_comments').get() as { n: number }).n;
    const acts = () => (f.db.prepare("select count(*) n from act_requests where kind = 'session_comment'").get() as { n: number }).n;
    const again = await comment(b, a, { id, body: 'Strong day' });
    expect(again.status).toBe(200);
    expect(SessionCommentSchema.parse(await again.json())).toEqual(posted);
    expect([stored(), acts()]).toEqual([1, 1]);
    expect(await (await comment(b, a, { id, body: 'Weak day' })).json()).toEqual({ error: 'duplicate_id' });
    expect((await comment(c, a, { id, body: 'Strong day' })).status).toBe(409);
    expect(stored()).toBe(1);
  });

  it('two retries at once with one id make one comment', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(a.id, NOW - HOUR);
    const id = 'ad1c1c0e-3a52-4f3e-9c55-2a1a5b0f8c11';
    const [x, y] = await Promise.all([comment(b, a, { id, body: 'same' }), comment(b, a, { id, body: 'same' })]);
    expect([x.status, y.status].sort()).toEqual([200, 201]);
    expect((f.db.prepare('select count(*) n from session_comments').get() as { n: number }).n).toBe(1);
  });

  it('a NEVER word is 400 comment_not_allowed: no row, no echo, the hourly count does not move; swearing still posts', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(a.id, NOW - HOUR);
    const res = await comment(b, a, { body: 'you are a f a g g o t' });
    expect(res.status).toBe(400);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: 'comment_not_allowed' });
    expect(text).not.toMatch(/g g o t/);
    expect((f.db.prepare('select count(*) n from session_comments').get() as { n: number }).n).toBe(0);
    for (let i = 0; i < 30; i++) expect((await comment(b, a, { body: 'heil hitler' })).status).toBe(400); // refusals never count toward the limit
    expect((await comment(b, a, { body: 'that crimp is fucking sharp' })).status).toBe(201);
    expect((f.db.prepare('select count(*) n from session_comments').get() as { n: number }).n).toBe(1);
  });

  it('a suspended player cannot comment on a session: 403 suspended, no row', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(a.id, NOW - HOUR);
    f.db.exec(`update players set suspended_until = ${NOW + DAY} where id = '${b.id}'`);
    const res = await comment(b, a);
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: 'suspended' });
    expect((f.db.prepare('select count(*) n from session_comments').get() as { n: number }).n).toBe(0);
  });

  it('501 characters and whitespace only are 400; 500 is fine', async () => {
    const a = await player('Ada');
    send(a.id, NOW - HOUR);
    expect((await comment(a, a, { body: 'x'.repeat(COMMENT_MAX + 1) })).status).toBe(400);
    expect((await comment(a, a, { body: '   ' })).status).toBe(400);
    expect((await comment(a, a, {})).status).toBe(400);
    expect((await comment(a, a, { body: 'x'.repeat(COMMENT_MAX) })).status).toBe(201);
  });

  it('a comment of many lines, stacked marks or a link is 400', async () => {
    const a = await player('Ada');
    send(a.id, NOW - HOUR);
    for (const body of ['a\n'.repeat(250), 'a\n\n\nb', 'a' + '\u0301'.repeat(40), 'see www.example.com']) expect((await comment(a, a, { body })).status, body).toBe(400);
    expect((await comment(a, a, { body: 'Strong day\n\nproud of it' })).status).toBe(201);
  });

  it('the 31st comment within an hour is 429; an hour later it works again', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(a.id, NOW - HOUR);
    for (let i = 0; i < 30; i++) expect((await comment(b, a, { body: `c${i}` })).status).toBe(201);
    const res = await comment(b, a);
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    expect((await comment(a, a)).status).toBe(201); // the limit is per author
    vi.setSystemTime(NOW + HOUR + 1000);
    expect((await comment(b, a)).status).toBe(201);
  });

  it('deleting comments does not give back the hour: post and delete 30 times, the 31st post is 429', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(a.id, NOW - HOUR);
    for (let i = 0; i < 30; i++) {
      const res = await comment(b, a, { body: `c${i}` });
      expect(res.status).toBe(201);
      const { id } = (await res.json()) as { id: string };
      expect((await call('DELETE', `/api/comments/${id}`, undefined, b.cookie)).status).toBe(204);
    }
    expect((await comment(b, a)).status).toBe(429);
  });

  it('a comment on a private, missing or blocked session is 404 and stores nothing', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    send(a.id, NOW - HOUR);
    await call('PUT', `/api/sessions/sst/${TODAY}/privacy`, { private: true }, a.cookie);
    expect((await comment(b, a)).status).toBe(404);
    expect((await comment(b, c)).status).toBe(404);
    expect((await call('POST', `/api/sessions/${a.id}/sst/2026-11-01/comments`, { body: 'x' }, a.cookie)).status).toBe(404);
    expect((await comment(a, a)).status).toBe(404); // nobody comments on a private session, its owner included
    expect((f.db.prepare('select count(*) n from session_comments').get() as { n: number }).n).toBe(0);
  });

  it('a session with no scored send takes no comments, its owner included', async () => {
    const a = await player('Ada');
    send(a.id, NOW - HOUR, { counts: false, reason: 'outside_hours' });
    expect(await status(a, a)).toBe(200); // the owner still sees the page
    expect((await comment(a, a)).status).toBe(404);
    expect((f.db.prepare('select count(*) n from session_comments').get() as { n: number }).n).toBe(0);
  });

  it("a blocked author's comment is hidden from the viewer", async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    send(a.id, NOW - HOUR);
    await comment(b, a, { body: 'from Bo' });
    await comment(c, a, { body: 'from Cy' });
    expect((await call('POST', '/api/blocks', { userId: b.id }, a.cookie)).status).toBe(200);
    expect((await detail(a, a)).comments.map((k) => k.body)).toEqual(['from Cy']);
    expect((await detail(c, a)).comments.map((k) => k.body).sort()).toEqual(['from Bo', 'from Cy']);
  });

  it("DELETE takes the comment's reports and hold with it, so the owner's review page has no dead item", async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    send(a.id, NOW - HOUR);
    const id = ((await (await comment(b, a)).json()) as { id: string }).id;
    f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, note, created_at) values ('r1', '${a.id}', 'comment', '${id}', 'harassment', null, ${NOW})`);
    f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('comment', '${id}', ${NOW})`);
    expect((await call('DELETE', `/api/comments/${id}`, undefined, b.cookie)).status).toBe(204);
    expect(f.db.prepare("select count(*) n from reports where target_type = 'comment'").get()).toEqual({ n: 0 });
    expect(f.db.prepare("select count(*) n from moderation_holds where target_type = 'comment'").get()).toEqual({ n: 0 });
  });

  it('DELETE: a third party gets 404, the author and the session owner 204', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    send(a.id, NOW - HOUR);
    const mk = async (by: P) => ((await (await comment(by, a)).json()) as { id: string }).id;
    const one = await mk(b);
    expect((await call('DELETE', `/api/comments/${one}`, undefined, c.cookie)).status).toBe(404);
    expect((await call('DELETE', `/api/comments/nope`, undefined, c.cookie)).status).toBe(404);
    expect((await call('DELETE', `/api/comments/${one}`, undefined, a.cookie)).status).toBe(204);
    const two = await mk(b);
    expect((await call('DELETE', `/api/comments/${two}`, undefined, b.cookie)).status).toBe(204);
    expect((f.db.prepare('select count(*) n from session_comments').get() as { n: number }).n).toBe(0);
  });

  it('a hidden-name commenter shows as "A climber" with no grade, to a stranger too', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    const d = await player('Di');
    send(a.id, NOW - HOUR);
    await comment(b, a, { body: 'psst' });
    await follow(d, b);
    f.db.exec(`update players set show_name = 0 where id = '${b.id}'`);
    const seen = (await detail(c, a)).comments;
    expect(seen.map((k) => [k.body, k.author.name, k.author.grade])).toEqual([['psst', 'A climber', null]]);
    expect((await detail(d, a)).comments.map((k) => k.author.name)).toEqual(['A climber']);
    expect((await detail(b, a)).comments.map((k) => k.body)).toEqual(['psst']);
  });

  it('purging an account removes the comments it wrote and those on its sessions; export lists your own', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const c = await player('Cy');
    send(a.id, NOW - HOUR);
    send(c.id, NOW - HOUR);
    await comment(b, a, { body: 'by Bo on Ada' });
    await comment(a, a, { body: 'by Ada on Ada' });
    await comment(b, c, { body: 'by Bo on Cy' });
    const exp = (await (await call('GET', '/api/me/export', undefined, b.cookie)).json()) as { comments: { body: string; ownerId: string }[] };
    expect(exp.comments.map((k) => k.body).sort()).toEqual(['by Bo on Ada', 'by Bo on Cy']);
    f.db.exec(`update players set deleted_at = ${NOW - 31 * DAY} where id = '${b.id}'`);
    await purgeDeleted(f.env, NOW);
    expect((f.db.prepare('select body from session_comments order by body').all() as { body: string }[]).map((r) => r.body)).toEqual(['by Ada on Ada']);
    f.db.exec(`update players set deleted_at = ${NOW - 31 * DAY} where id = '${a.id}'`);
    await purgeDeleted(f.env, NOW);
    expect((f.db.prepare('select count(*) n from session_comments').get() as { n: number }).n).toBe(0);
  });
  it('session climbs carry the climber\'s clip id; hidden when held or reported', async () => {
    const a = await player('Ada');
    const b = await player('Bo');
    const ascent = send(a.id, NOW - 2 * HOUR);
    const bare = send(a.id, NOW - HOUR);
    const climbOf = (id: string) => (f.db.prepare('select climb_id c from ascents where id = ?').get(id) as { c: string }).c;
    f.db.exec(`insert into beta_clips (id, user_id, climb_id, gym_id, kind, duration_ms, bytes, content_type, has_poster, created_at)
      values ('clip1', '${a.id}', '${climbOf(ascent)}', 'sst', 'send', 5000, 1000, 'video/mp4', 0, ${NOW})`);
    await follow(b, a);
    for (const viewer of [a, b]) {
      const d = await detail(viewer, a);
      const byAscent = new Map(d.climbs.map((k) => [k.ascentId, k]));
      expect(byAscent.get(ascent)).toMatchObject({ climbId: climbOf(ascent), clipId: 'clip1' });
      expect(byAscent.get(bare)).toMatchObject({ climbId: climbOf(bare), clipId: null });
    }
    // Held: hidden from Bo, still shown to its climber.
    f.db.exec(`insert into moderation_holds (target_type, target_id, held_at) values ('clip', 'clip1', ${NOW})`);
    expect((await detail(b, a)).climbs.every((k) => k.clipId === null)).toBe(true);
    expect((await detail(a, a)).climbs.some((k) => k.clipId === 'clip1')).toBe(true);
    f.db.exec(`update moderation_holds set resolved_at = ${NOW} where target_id = 'clip1'`);
    expect((await detail(b, a)).climbs.some((k) => k.clipId === 'clip1')).toBe(true);
    // Reported by Bo: hidden from Bo.
    f.db.exec(`insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('r1', '${b.id}', 'clip', 'clip1', 'other', ${NOW})`);
    expect((await detail(b, a)).climbs.every((k) => k.clipId === null)).toBe(true);
  });

  it('with no bucket, session detail, export and purge never touch beta_clips (migration 0033 not applied)', async () => {
    f = fixture({ beta: false });
    const room = { getState: async () => ({ layers: [], asOf: NOW, version: 1 }), crewChanged: vi.fn(async () => {}), forgetNames: async () => {}, rebuild: async () => [] };
    (f.env as unknown as { GYM_ROOM: unknown }).GYM_ROOM = { idFromName: (n: string) => n, get: () => room };
    f.db.exec(`insert into sets (id, wall_id, status, started_at) values ('s1', 'w1', 'turf', ${NOW - 60 * DAY})`);
    const a = await player('Ada');
    const ascent = send(a.id, NOW - HOUR);
    f.db.exec('drop table beta_clips');
    const d = await detail(a, a);
    expect(d.climbs.find((k) => k.ascentId === ascent)?.clipId).toBeNull();
    const res = await call('GET', '/api/me/export', undefined, a.cookie);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { betaClips: unknown[] }).betaClips).toEqual([]);
    const b = await player('Bo');
    const rep = await call('POST', '/api/reports', { targetType: 'clip', targetId: 'clip1', reason: 'other' }, b.cookie);
    expect(rep.status).toBe(404);
    f.db.exec(`update players set deleted_at = ${NOW - 31 * DAY} where id = '${a.id}'`);
    expect(await purgeDeleted(f.env, NOW)).toEqual({ purged: 1 });
    expect((f.db.prepare('select count(*) n from players where id = ?').get(a.id) as { n: number }).n).toBe(0);
  });
});
