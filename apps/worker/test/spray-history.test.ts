// S5: spray sends in the history readers (sessions, session page, pyramid and bests, feed, climber page, weekly goal, privacy,
// first-run list). A spray send is a `spray_logs` row; no game table moves for it.
import { beforeEach, describe, expect, it } from 'vitest';
import { FeedResponseSchema, ProgressSchema, SessionDetailSchema, SessionsSchema, WeeksSchema, type SessionCard } from '@vekt/shared';
import { call, count, counted, db, h, holdOn, logSpray, nowDay, patchLog, seedLogs, seedProblem, setup, undoLog, world, type P, type World } from './spray-social-helpers';

let x: World;
beforeEach(async () => {
  setup();
  x = await world();
});

const json = async <T = Record<string, any>>(r: Response) => (await r.json()) as T;
const sessions = async (p: P) => SessionsSchema.parse(await json(await call('GET', '/api/me/sessions', p)));
const progress = async (p: P) => ProgressSchema.parse(await json(await call('GET', '/api/me/progress', p)));
const page = (viewer: P, owner: P, day = nowDay()) => call('GET', `/api/sessions/${owner.id}/sst/${day}`, viewer);
const follow = async (by: P, who: P) => expect((await call('POST', `/api/follows/${who.id}`, by)).status).toBe(200);
const feed = async (p: P) => FeedResponseSchema.parse(await json(await call('GET', '/api/feed', p)));
const sessionCards = async (p: P) => (await feed(p)).cards.filter((c): c is SessionCard => c.type === 'session');
const sendAs = async (p: P, problem: string, body: Record<string, unknown> = {}) => {
  const r = await logSpray(p, problem, body);
  expect(r.status).toBe(201);
  return (await json<{ log: { id: string } }>(r)).log.id;
};
const GAME_TABLES = ['ascents', 'ascent_voids', 'xp_ledger', 'layer_events', 'player_grades', 'climb_tries'];
const snapshot = () => Object.fromEntries(GAME_TABLES.map((t) => [t, count(t)]));

describe('You: sessions', () => {
  it('lists the spray send in today’s session as a scored V4 on the spray wall, with its problem', async () => {
    const id = await sendAs(x.Q, x.a);
    const s = await sessions(x.Q);
    const today = s.sessions.find((d) => d.gym === 'sst' && d.day === nowDay())!;
    expect(today).toMatchObject({ sends: 1, flashes: 0, scored: 1, walls: ['Spray wall · Steep'] });
    expect(today.climbs).toHaveLength(1);
    expect(today.climbs[0]).toMatchObject({ ascentId: id, grade: 'V4', hold: '', wall: 'Spray wall · Steep', flash: false, scored: true, reason: null, spray: { problemId: x.a } });
    expect(s.weeks.at(-1)!.sends).toBe(1);
  });
  it('a flash counts as a flash; attempts add to tries and never to sends; an undone log is gone', async () => {
    await sendAs(x.Q, x.b, { result: 'flash' });
    await sendAs(x.Q, x.a, { result: 'attempt', tries: 4 });
    const gone = await sendAs(x.Q, x.vq);
    expect((await undoLog(x.Q, gone)).status).toBe(204);
    const today = (await sessions(x.Q)).sessions.find((d) => d.day === nowDay())!;
    expect(today).toMatchObject({ sends: 1, flashes: 1, tries: 4 });
    expect(today.climbs.map((k) => k.spray?.problemId)).toEqual([x.b]);
  });
  it('a day with only attempts is a session of its own, with its tries and the spray wall', async () => {
    await sendAs(x.Q, x.a, { result: 'attempt', tries: 3 });
    const today = (await sessions(x.Q)).sessions.find((d) => d.day === nowDay())!;
    expect(today).toMatchObject({ sends: 0, tries: 3, climbs: [], walls: ['Spray wall · Steep'] });
  });
  it('a back-dated send lands on its own day', async () => {
    const day = new Date(Date.now() - 3 * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
    db().prepare('update spray_problems set published_at = ? where id = ?').run(Date.now() - 10 * 86_400_000, x.a);
    await sendAs(x.Q, x.a, { day });
    const s = await sessions(x.Q);
    expect(s.sessions.find((d) => d.day === day)).toMatchObject({ sends: 1 });
  });
});

describe('a send on a problem that is gone', () => {
  it('still counts, but its row says the problem is not available (sessions and session page; the feed card has no per-climb links)', async () => {
    await sendAs(x.Q, x.a);
    await sendAs(x.Q, x.b);
    await follow(x.R, x.Q);
    const flags = async () => {
      const mine = (await sessions(x.Q)).sessions.find((d) => d.day === nowDay())!;
      const detail = SessionDetailSchema.parse(await json(await page(x.R, x.Q)));
      const by = (k: { spray?: { problemId: string; problemAvailable: boolean } }[]) => Object.fromEntries(k.map((c) => [c.spray!.problemId, c.spray!.problemAvailable]));
      return [by(mine.climbs), by(detail.climbs)];
    };
    for (const f of await flags()) expect(f).toEqual({ [x.a]: true, [x.b]: true });
    const before = await progress(x.Q);
    db().prepare('update spray_problems set hidden_at = 1 where id = ?').run(x.a);
    db().prepare('update spray_problems set deleted_at = 1 where id = ?').run(x.b);
    for (const f of await flags()) expect(f).toEqual({ [x.a]: false, [x.b]: false });
    expect((await sessions(x.Q)).sessions.find((d) => d.day === nowDay())).toMatchObject({ sends: 2 });
    expect(await progress(x.Q)).toEqual(before);
    // A hold makes it unavailable too, and a retired wall.
    db().prepare('update spray_problems set hidden_at = null, deleted_at = null where id in (?, ?)').run(x.a, x.b);
    holdOn(x.a);
    db().prepare("update spray_walls set status = 'retired' where id = ?").run(x.w);
    for (const f of await flags()) expect(f).toEqual({ [x.a]: false, [x.b]: false });
  });
});

describe('the session page', () => {
  it('a spray-only day opens for others, and the owner’s page carries the note and no move menu', async () => {
    const id = await sendAs(x.Q, x.a, { note: 'heel hook' });
    await follow(x.R, x.Q);
    const other = await page(x.R, x.Q);
    expect(other.status).toBe(200);
    const o = SessionDetailSchema.parse(await json(other));
    expect(o.climbs).toHaveLength(1);
    expect(o.climbs[0]).toMatchObject({ ascentId: id, climbId: x.a, grade: 'V4', hold: '', wall: 'Spray wall · Steep', scored: true, reason: null, spray: { problemId: x.a } });
    expect(o.climbs[0]).not.toHaveProperty('note');
    const own = SessionDetailSchema.parse(await json(await page(x.Q, x.Q)));
    expect(own.climbs[0]).toMatchObject({ note: 'heel hook', canMoveDay: false, spray: { problemId: x.a } });
    expect(own.sends).toBe(1);
  });
  it('a day with only attempts is the owner’s alone', async () => {
    await sendAs(x.Q, x.a, { result: 'attempt', tries: 2 });
    expect((await page(x.R, x.Q)).status).toBe(404);
    const own = SessionDetailSchema.parse(await json(await page(x.Q, x.Q)));
    expect(own).toMatchObject({ sends: 0, tries: 2 });
  });
  it('the day can be made private, and then others get the same 404 as an unknown day', async () => {
    await sendAs(x.Q, x.a);
    const set = await call('PUT', `/api/sessions/sst/${nowDay()}/privacy`, x.Q, { private: true });
    expect(set.status).toBe(200);
    expect((await page(x.R, x.Q)).status).toBe(404);
    expect((await call('PUT', `/api/sessions/sst/${nowDay()}/privacy`, x.R, { private: true })).status).toBe(404);
  });
});

describe('the pyramid and bests', () => {
  it('two sends of one problem are one V4; a V? send adds nothing; a V9 spray send is the hardest', async () => {
    await sendAs(x.Q, x.a);
    await sendAs(x.Q, x.a, { result: 'flash' });
    await sendAs(x.Q, x.vq);
    let p = await progress(x.Q);
    expect(p.pyramid.all).toMatchObject({ sends: 1, hardest: 4 });
    expect(p.bests.hardestSend).toMatchObject({ value: 4 });
    const nine = seedProblem({ setter: x.P.id, photo: x.p2, wall: x.w, name: 'Nine', grade: 9 });
    await sendAs(x.Q, nine, { result: 'flash' });
    p = await progress(x.Q);
    expect(p.bests.hardestSend).toMatchObject({ value: 9 });
    expect(p.bests.hardestFlash).toMatchObject({ value: 9 });
    expect(p.pyramid.all.sends).toBe(2);
  });
  it('a regrade moves the send’s pyramid row', async () => {
    await sendAs(x.Q, x.a);
    const before = await progress(x.Q);
    expect(before.pyramid.all.rows.find((r) => r.grade === 4)).toMatchObject({ sends: 1 });
    db().prepare('update spray_problems set grade = 5 where id = ?').run(x.a);
    const after = await progress(x.Q);
    expect(after.pyramid.all.rows.find((r) => r.grade === 5)).toMatchObject({ sends: 1 });
    expect(after.pyramid.all.rows.find((r) => r.grade === 4)?.sends ?? 0).toBe(0);
  });
});

describe('the feed', () => {
  it('R, following Q, sees Q’s session card with V4, and the spray sends ride in the one statement per chunk (no new feed statement)', async () => {
    await follow(x.R, x.Q);
    await sendAs(x.Q, x.a);
    const real = h.f.env.DB;
    const sql: string[] = [];
    h.f.env.DB = { ...real, prepare: (q: string) => (sql.push(q), real.prepare(q)), batch: real.batch.bind(real) } as unknown as D1Database;
    try {
      expect((await call('GET', '/api/feed', x.R)).status).toBe(200);
    } finally {
      h.f.env.DB = real;
    }
    // Every statement that reads spray_logs is the one UNION ALL with the ascents; the feed never prepares a statement of its own for them.
    const reads = sql.filter((q) => q.includes('FROM spray_logs'));
    expect(reads.length).toBeGreaterThan(0);
    expect(reads.every((q) => q.includes('UNION ALL') && q.includes('FROM ascents'))).toBe(true);
    const cards = await sessionCards(x.R);
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({ sends: 1, flashes: 0, person: { userId: x.Q.id } });
    expect(cards[0]!.grades.map((g) => g.grade)).toEqual(['V4']);
  });
  it('a private day is kept out of the feed', async () => {
    await follow(x.R, x.Q);
    await sendAs(x.Q, x.a);
    expect(await call('PUT', `/api/sessions/sst/${nowDay()}/privacy`, x.Q, { private: true })).toHaveProperty('status', 200);
    expect(await sessionCards(x.R)).toHaveLength(0);
  });
  it('binds stay at 100 or under with 85 followed authors', async () => {
    const users = seedLogs(x.a, 85);
    for (const u of users) db().prepare('insert into follows (follower_id, followee_id, created_at) values (?, ?, 1)').run(x.R.id, u);
    const real = h.f.env.DB;
    let most = 0;
    h.f.env.DB = {
      ...real,
      prepare: (sql: string) => {
        const st = real.prepare(sql);
        const bind = st.bind.bind(st);
        st.bind = ((...a: unknown[]) => ((most = Math.max(most, a.length)), bind(...a))) as typeof st.bind;
        return st;
      },
      batch: real.batch.bind(real),
    } as unknown as D1Database;
    try {
      expect((await call('GET', '/api/feed', x.R)).status).toBe(200);
    } finally {
      h.f.env.DB = real;
    }
    expect(most).toBeLessThanOrEqual(100);
    expect(most).toBeGreaterThan(80);
  });
});

describe('the climber page, the weekly goal, the first-run list', () => {
  it('the climber page shows Q’s spray send in a session and the pyramid', async () => {
    await sendAs(x.Q, x.a);
    await follow(x.R, x.Q);
    const body = await json(await call('GET', `/api/climbers/${x.Q.id}`, x.R));
    expect(body.climbing.sessions).toMatchObject([{ gym: 'sst', day: nowDay(), sends: 1, hardest: 'V4' }]);
    expect(body.climbing.hardest).toBe(4);
    // A private day goes from the page too.
    await call('PUT', `/api/sessions/sst/${nowDay()}/privacy`, x.Q, { private: true });
    const hidden = await json(await call('GET', `/api/climbers/${x.Q.id}`, x.R));
    expect(hidden.climbing.sessions).toEqual([]);
    expect(hidden.climbing.pyramid.all.sends).toBe(0);
  });
  it('counts the day toward the weekly goal', async () => {
    await sendAs(x.Q, x.a);
    const w = WeeksSchema.parse(await json(await call('GET', '/api/me/weeks', x.Q)));
    expect(w.weeks.at(-1)).toMatchObject({ sessions: 1, sends: 1 });
  });
  it('any live spray log ticks the first-climb step, and an undone one does not', async () => {
    const tick = async (p: P) => (await json<{ done: { climb: boolean } }>(await call('GET', '/api/me/checklist', p))).done.climb;
    expect(await tick(x.Q)).toBe(false);
    const id = await sendAs(x.Q, x.a, { result: 'attempt', tries: 1 });
    expect(await tick(x.Q)).toBe(true);
    await undoLog(x.Q, id);
    expect(await tick(x.Q)).toBe(false);
  });
});

describe('outside the game', () => {
  it('logging, editing and undoing change no game table', async () => {
    const before = snapshot();
    const id = await sendAs(x.Q, x.a, { result: 'flash' });
    await sendAs(x.Q, x.a, { result: 'attempt', tries: 2 });
    expect((await patchLog(x.Q, id, { note: 'n', tries: 1 })).status).toBe(200);
    expect((await undoLog(x.Q, id)).status).toBe(204);
    expect(snapshot()).toEqual(before);
  });
  it('every reader answers the same with the game off at every gym and with it on', async () => {
    await sendAs(x.Q, x.a, { result: 'flash' });
    await sendAs(x.Q, x.b, { result: 'attempt', tries: 2 });
    await follow(x.R, x.Q);
    const read = async () => ({
      sessions: await (await call('GET', '/api/me/sessions', x.Q)).text(),
      progress: await (await call('GET', '/api/me/progress', x.Q)).text(),
      weeks: await (await call('GET', '/api/me/weeks', x.Q)).text(),
      page: await (await page(x.R, x.Q)).text(),
      climber: await (await call('GET', `/api/climbers/${x.Q.id}`, x.R)).text(),
      feed: (await sessionCards(x.R)).map((c) => ({ sends: c.sends, grades: c.grades })),
    });
    const env = h.f.env as unknown as { GAME_OFF_GYMS?: string };
    const bodies: Awaited<ReturnType<typeof read>>[] = [];
    for (const off of [undefined, '*', '']) {
      env.GAME_OFF_GYMS = off;
      bodies.push(await read());
    }
    expect(bodies[1]).toEqual(bodies[0]);
    expect(bodies[2]).toEqual(bodies[0]);
  });
});

describe('statements', () => {
  it('each reader stays within 2 statements of its count before S5', async () => {
    await follow(x.R, x.Q);
    const reads = {
      meSessions: () => call('GET', '/api/me/sessions', x.Q),
      meProgress: () => call('GET', '/api/me/progress', x.Q),
      sessionPage: () => page(x.R, x.Q),
      sessionPageOwn: () => page(x.Q, x.Q),
      climberPage: () => call('GET', `/api/climbers/${x.Q.id}`, x.R),
      meWeeks: () => call('GET', '/api/me/weeks', x.Q),
      checklist: () => call('GET', '/api/me/checklist', x.Q),
      feed: () => call('GET', '/api/feed', x.R),
    };
    await sendAs(x.Q, x.a);
    const got: Record<string, number> = {};
    for (const [k, run] of Object.entries(reads)) got[k] = (await counted(run)).n;
    expect(got).toEqual(PINNED_READERS);
  });
});
// Measured with one spray send. The clean tree's counts (before S5) were: meSessions 8, meProgress 6, sessionPage other 23 / own 25,
// climberPage 14, meWeeks 6, checklist 4, so each is at most +2. The feed adds no statement of its own (see the feed test).
// climberPage went from 15 to 21 with the climbs on the walls now and the follow lists (2026-12-18).
// meWeeks went from 7 to 8: sends older than the weeks shown are read on their own, without their climb and wall (2026-12-22).
const PINNED_READERS = { meSessions: 10, meProgress: 7, sessionPage: 24, sessionPageOwn: 26, climberPage: 21, meWeeks: 8, checklist: 4, feed: 32 };
