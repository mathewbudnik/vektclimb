// S5: GET /api/spray/problems/:id/social and /activity, PUT and DELETE /like, PUT /vote. Counts are worked out on read.
import { beforeEach, describe, expect, it } from 'vitest';
import { SprayActivityPageSchema, SpraySocialSchema } from '@vekt/shared';
import { DAY, beforeBatch, call, count, counted, db, logSpray, nowDay, rowsOf, seedActs, seedLogs, setup, undoLog, uuid, world, type P, type World } from './spray-social-helpers';

let x: World;
beforeEach(async () => {
  setup();
  x = await world();
});

const social = async (p: P | null, id: string) => call('GET', `/api/spray/problems/${id}/social`, p);
const read = async (p: P, id: string) => {
  const r = await social(p, id);
  expect(r.status).toBe(200);
  return SpraySocialSchema.parse(await r.json());
};
const activity = (p: P | null, id: string, cursor?: string) => call('GET', `/api/spray/problems/${id}/activity${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`, p);
const putVote = (p: P | null, id: string, grade: number | null) => call('PUT', `/api/spray/problems/${id}/vote`, p, { grade });
const putLike = (p: P | null, id: string) => call('PUT', `/api/spray/problems/${id}/like`, p);
const delLike = (p: P | null, id: string) => call('DELETE', `/api/spray/problems/${id}/like`, p);
/** Votes by throwaway players who each hold a live send. */
const seedVotes = (problem: string, grades: number[]) => {
  const users = seedLogs(problem, grades.length);
  users.forEach((u, i) => db().prepare('insert into spray_votes (user_id, problem_id, grade, created_at, updated_at) values (?, ?, ?, 1, 1)').run(u, problem, grades[i]!));
  return users;
};

describe('GET /social', () => {
  it('reads Q’s logs, flags, counts, crowd and the grade history', async () => {
    const first = (await (await logSpray(x.Q, x.a, { result: 'attempt', tries: 2 })).json()) as { log: { id: string } };
    await logSpray(x.Q, x.a, { result: 'send', tries: 3 });
    await logSpray(x.R, x.a, { result: 'flash' });
    await putLike(x.R, x.a);
    expect((await undoLog(x.Q, first.log.id)).status).toBe(204);
    const s = await read(x.Q, x.a);
    expect(s.you.logs).toHaveLength(1);
    expect(s.you).toMatchObject({ sent: true, flashed: false, liked: false, vote: null, canVote: true });
    expect(s).toMatchObject({ sends: 2, likes: 1, comments: 0, crowd: { grade: null, votes: 0, spread: null } });
    expect(s.history).toEqual([{ grade: 4, at: expect.any(Number) }]);
    const r = await read(x.R, x.a);
    expect(r.you).toMatchObject({ sent: true, flashed: true, liked: true });
  });
  it('lists at most 20 of the viewer’s live logs, newest first, and 20 history rows newest first', async () => {
    seedLogs(x.a, 25, { users: Array(25).fill(x.Q.id), result: 'attempt' });
    for (let i = 0; i < 25; i++) db().prepare('insert into spray_grade_history (problem_id, grade, at) values (?, ?, ?)').run(x.a, i % 18, 1000 + i);
    const s = await read(x.Q, x.a);
    expect(s.you.logs).toHaveLength(20);
    expect(s.you.logs.map((l) => l.at)).toEqual([...s.you.logs.map((l) => l.at)].sort((a, b) => b - a));
    expect(s.you).toMatchObject({ sent: false, canVote: false });
    expect(s.history).toHaveLength(20);
    expect(s.history.map((h) => h.at)).toEqual([...s.history.map((h) => h.at)].sort((a, b) => b - a));
    expect(s.history[0]!.at).toBeGreaterThan(1024);
  });
  it('a send makes the climber a voter, unless they set the problem', async () => {
    expect((await read(x.Q, x.a)).you.canVote).toBe(false);
    await logSpray(x.Q, x.a);
    expect((await read(x.Q, x.a)).you.canVote).toBe(true);
    await logSpray(x.P, x.a);
    expect((await read(x.P, x.a)).you).toMatchObject({ sent: true, canVote: false });
  });
  it('a hidden problem reads for its setter and the gym’s staff only; others get the one 404', async () => {
    for (const p of [x.P, x.S]) expect((await social(p, x.hp)).status).toBe(200);
    for (const p of [x.Q, x.M]) expect((await social(p, x.hp)).status).toBe(404);
    for (const id of [uuid(), 'a/b', x.dr]) expect((await social(x.Q, id)).status).toBe(404);
    expect((await social(null, x.a)).status).toBe(401);
  });
  it('counts a blocked climber’s send and a private day’s send (anonymous counts)', async () => {
    seedLogs(x.a, 3);
    db().prepare('insert into blocks (blocker_id, blocked_id, created_at) values (?, ?, 1)').run(x.Q.id, x.P.id);
    expect((await social(x.Q, x.a)).status).toBe(404);
    expect((await read(x.R, x.a)).sends).toBe(3);
  });
  it('carries no email and no staff id', async () => {
    await logSpray(x.Q, x.a);
    const bodies = [await (await social(x.Q, x.a)).text(), await (await activity(x.Q, x.a)).text()];
    const staffIds = (rowsOf('select id from setter_staff') as { id: string }[]).map((r) => r.id);
    for (const b of bodies) {
      expect(b).not.toMatch(/@/);
      for (const id of staffIds) expect(b).not.toContain(id);
    }
  });
});

describe('crowd grade', () => {
  it('with 2 votes there is no grade and no spread', async () => {
    seedVotes(x.a, [4, 6]);
    expect((await read(x.R, x.a)).crowd).toEqual({ grade: null, votes: 2, spread: null });
  });
  it('with 3 the lower median shows to everyone, a non-voter too', async () => {
    seedVotes(x.a, [4, 5, 9]);
    for (const p of [x.R, x.Q, x.P]) expect((await read(p, x.a)).crowd).toMatchObject({ grade: 5, votes: 3, spread: null });
  });
  it('the spread shows only to a voter with 3 other voters', async () => {
    seedVotes(x.a, [3, 4, 5]);
    await logSpray(x.Q, x.a);
    expect((await putVote(x.Q, x.a, 5)).status).toBe(200);
    expect((await read(x.Q, x.a)).crowd).toEqual({ grade: 4, votes: 4, spread: [{ grade: 3, n: 1 }, { grade: 4, n: 1 }, { grade: 5, n: 2 }] });
    expect((await read(x.R, x.a)).crowd.spread).toBeNull();
    // Q with only two others: no spread.
    db().prepare('delete from spray_votes where grade = 3').run();
    expect((await read(x.Q, x.a)).crowd).toMatchObject({ votes: 3, spread: null });
  });
  it('a vote from a deleted account is left out', async () => {
    const users = seedVotes(x.a, [4, 5, 9]);
    db().prepare('update players set deleted_at = 1 where id = ?').run(users[2]!);
    expect((await read(x.R, x.a)).crowd).toMatchObject({ grade: null, votes: 2 });
  });
  it('a voter changing their own vote never reads the others back out (0 then 17 with two other votes)', async () => {
    seedVotes(x.a, [4, 9]);
    await logSpray(x.Q, x.a);
    for (const g of [0, 17]) {
      expect((await putVote(x.Q, x.a, g)).status).toBe(200);
      const s = await read(x.Q, x.a);
      expect(s.crowd).toMatchObject({ grade: null, votes: 3, spread: null });
      expect(s.you.vote).toBe(g);
    }
    // A non-voter sees the three; once a third other vote exists the voter sees the median of the others only.
    expect((await read(x.R, x.a)).crowd.grade).toBe(9);
    seedVotes(x.a, [6]);
    expect((await read(x.Q, x.a)).crowd).toMatchObject({ grade: 6, votes: 4 });
  });
  it('after the only send is undone the vote leaves the count and canVote is false; a new send wakes it', async () => {
    seedVotes(x.a, [4, 5]);
    const sent = (await (await logSpray(x.Q, x.a)).json()) as { log: { id: string } };
    expect((await putVote(x.Q, x.a, 9)).status).toBe(200);
    expect((await read(x.R, x.a)).crowd).toMatchObject({ grade: 5, votes: 3 });
    expect((await undoLog(x.Q, sent.log.id)).status).toBe(204);
    const gone = await read(x.Q, x.a);
    expect(gone.crowd).toMatchObject({ grade: null, votes: 2 });
    expect(gone.you).toMatchObject({ sent: false, canVote: false, vote: null });
    expect((await putVote(x.Q, x.a, 3)).status).toBe(403);
    await logSpray(x.Q, x.a);
    const back = await read(x.Q, x.a);
    expect(back.you).toMatchObject({ canVote: true, vote: 9 });
    expect(back.crowd).toMatchObject({ grade: null, votes: 3 });
  });
});

describe('PUT /vote', () => {
  it('stores, changes and clears a vote, and answers the vote and the crowd', async () => {
    await logSpray(x.Q, x.a);
    const r = await putVote(x.Q, x.a, 5);
    expect(r.status).toBe(200);
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    expect(await r.json()).toEqual({ vote: 5, crowd: { grade: null, votes: 1, spread: null } });
    expect((await putVote(x.Q, x.a, 7)).status).toBe(200);
    expect(rowsOf('select user_id, grade from spray_votes')).toEqual([{ user_id: x.Q.id, grade: 7 }]);
    expect(await (await putVote(x.Q, x.a, null)).json()).toMatchObject({ vote: null });
    expect(count('spray_votes')).toBe(0);
    // Nothing to clear is still fine, and writes nothing.
    const acts = count('spray_acts');
    expect((await putVote(x.Q, x.a, null)).status).toBe(200);
    expect(count('spray_acts')).toBe(acts);
  });
  it('refuses the setter, a climber with no send, a bad grade, and a hidden problem', async () => {
    await logSpray(x.P, x.a);
    const own = await putVote(x.P, x.a, 4);
    expect(own.status).toBe(403);
    expect(await own.json()).toMatchObject({ error: 'own_problem' });
    const none = await putVote(x.R, x.a, 4);
    expect(none.status).toBe(403);
    expect(await none.json()).toMatchObject({ error: 'no_send' });
    await logSpray(x.Q, x.a);
    for (const grade of [18, -1, 'V5', 2.5]) expect((await call('PUT', `/api/spray/problems/${x.a}/vote`, x.Q, { grade })).status).toBe(400);
    expect((await call('PUT', `/api/spray/problems/${x.a}/vote`, x.Q, { grade: 3, extra: 1 })).status).toBe(400);
    expect(count('spray_votes')).toBe(0);
    seedLogs(x.hp, 1, { users: [x.Q.id] });
    expect((await putVote(x.Q, x.hp, 3)).status).toBe(404);
    expect((await putVote(x.X, x.a, 3)).status).toBe(403);
  });
  it('a V? problem takes a V grade vote', async () => {
    await logSpray(x.Q, x.vq);
    expect((await putVote(x.Q, x.vq, 6)).status).toBe(200);
  });
  it('the 61st vote write in an hour is 429, and a repeat of the same vote is no write', async () => {
    await logSpray(x.Q, x.a);
    expect((await putVote(x.Q, x.a, 4)).status).toBe(200);
    const acts = count('spray_acts');
    expect((await putVote(x.Q, x.a, 4)).status).toBe(200);
    expect(count('spray_acts')).toBe(acts);
    seedActs(x.Q.id, 'vote', 59);
    const r = await putVote(x.Q, x.a, 6);
    expect(r.status).toBe(429);
    expect(await r.json()).toMatchObject({ error: 'rate_limited', limit: 'vote' });
    expect(rowsOf('select grade from spray_votes')).toEqual([{ grade: 4 }]);
  });
  it('race: the only send is undone after the reads, so the vote is not written', async () => {
    const sent = (await (await logSpray(x.Q, x.a)).json()) as { log: { id: string } };
    beforeBatch(() => void db().prepare('update spray_logs set voided_at = 1 where id = ?').run(sent.log.id));
    expect((await putVote(x.Q, x.a, 5)).status).toBe(403);
    expect(count('spray_votes')).toBe(0);
  });
});

describe('likes', () => {
  it('PUT twice leaves one row, DELETE twice none', async () => {
    const a = await putLike(x.Q, x.a);
    expect(a.status).toBe(200);
    expect(await a.json()).toEqual({ liked: true, likes: 1 });
    expect(await (await putLike(x.Q, x.a)).json()).toEqual({ liked: true, likes: 1 });
    expect(count('spray_likes')).toBe(1);
    expect(count('spray_acts', "where kind = 'like'")).toBe(1);
    expect(await (await putLike(x.R, x.a)).json()).toEqual({ liked: true, likes: 2 });
    expect(await (await delLike(x.Q, x.a)).json()).toEqual({ liked: false, likes: 1 });
    expect(await (await delLike(x.Q, x.a)).json()).toEqual({ liked: false, likes: 1 });
    expect(await (await delLike(x.R, x.a)).json()).toEqual({ liked: false, likes: 0 });
    expect(count('spray_likes')).toBe(0);
  });
  it('the setter may like their own problem', async () => {
    expect(await (await putLike(x.P, x.a)).json()).toEqual({ liked: true, likes: 1 });
  });
  it('toggling counts: the 121st change in an hour is 429', async () => {
    seedActs(x.Q.id, 'like', 119);
    expect((await putLike(x.Q, x.a)).status).toBe(200);
    const r = await delLike(x.Q, x.a);
    expect(r.status).toBe(429);
    expect(await r.json()).toMatchObject({ error: 'rate_limited', limit: 'like' });
    expect(count('spray_likes')).toBe(1);
  });
  it('a hidden problem: 409 problem_hidden for the setter, 404 for Q', async () => {
    const r = await putLike(x.P, x.hp);
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ error: 'problem_hidden' });
    expect((await putLike(x.Q, x.hp)).status).toBe(404);
    expect((await delLike(x.Q, x.hp)).status).toBe(404);
    expect((await putLike(x.X, x.a)).status).toBe(403);
    expect((await putLike(null, x.a)).status).toBe(401);
    expect(count('spray_likes')).toBe(0);
  });
  it('race: a hide lands after the reads', async () => {
    beforeBatch(() => void db().prepare('update spray_problems set hidden_at = 1 where id = ?').run(x.a));
    expect((await putLike(x.Q, x.a)).status).toBe(404);
    expect([count('spray_likes'), count('spray_acts')]).toEqual([0, 0]);
  });
  it('a hidden problem takes no like writes, an unlike included', async () => {
    await putLike(x.Q, x.a);
    db().prepare('update spray_problems set hidden_at = 1 where id = ?').run(x.a);
    expect((await delLike(x.Q, x.a)).status).toBe(404);
    expect(count('spray_likes')).toBe(1);
  });
});

describe('GET /activity', () => {
  const sends = (r: Awaited<ReturnType<typeof activity>>) => r.json().then((b) => SprayActivityPageSchema.parse(b));
  it('lists sends and flashes only, newest first, in keyset pages of 20 with no repeats over 45', async () => {
    seedLogs(x.a, 45, { step: 1000 });
    seedLogs(x.a, 3, { result: 'attempt' });
    const seen: string[] = [];
    let cursor: string | undefined;
    const sizes: number[] = [];
    for (let i = 0; i < 5; i++) {
      const page = await sends(await activity(x.R, x.a, cursor));
      sizes.push(page.items.length);
      seen.push(...page.items.map((it) => it.id));
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
    expect(sizes).toEqual([20, 20, 5]);
    expect(new Set(seen).size).toBe(45);
    const ats = seen.map((id) => (db().prepare('select at from spray_logs where id = ?').get(id) as { at: number }).at);
    expect(ats).toEqual([...ats].sort((a, b) => b - a));
  });
  it('a row has a name, a result, tries, a day, and `first` only on the earliest live send', async () => {
    seedLogs(x.a, 3, { step: 1000 });
    const page = await sends(await activity(x.R, x.a));
    expect(page.items).toHaveLength(3);
    expect(page.items.filter((it) => it.first)).toHaveLength(1);
    expect(page.items.at(-1)!.first).toBe(true);
    expect(page.items[0]).toMatchObject({ result: 'send', tries: 1, person: { name: expect.any(String) } });
    expect(page.items[0]!.day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it('never shows another climber’s attempt; shows the viewer’s own sends', async () => {
    await logSpray(x.Q, x.a, { result: 'attempt', tries: 4 });
    expect((await sends(await activity(x.R, x.a))).items).toHaveLength(0);
    await logSpray(x.Q, x.a, { result: 'send', tries: 5 });
    const page = await sends(await activity(x.R, x.a));
    expect(page.items).toMatchObject([{ person: { userId: x.Q.id, name: 'Quin' }, result: 'send', tries: 5 }]);
  });
  it('leaves out a hidden name outside the crew, but shows crew and the viewer’s own row', async () => {
    seedLogs(x.a, 1, { users: [x.T.id] });
    expect((await sends(await activity(x.R, x.a))).items).toHaveLength(0);
    expect((await sends(await activity(x.T, x.a))).items).toHaveLength(1);
    // Q is in P's crew, so a crewmate's row shows even when their name is switched off.
    db().prepare('update players set show_name = 0 where id = ?').run(x.Q.id);
    seedLogs(x.a, 1, { users: [x.Q.id] });
    const page = await sends(await activity(x.R, x.a));
    expect(page.items.map((it) => it.person.name)).toEqual(['Quin']);
  });
  it('leaves out a climber’s private session day and a held name', async () => {
    seedLogs(x.a, 1, { users: [x.Q.id], day: nowDay() });
    db().prepare("insert into session_privacy (user_id, gym_slug, day, private, updated_at) values (?, 'sst', ?, 1, 1)").run(x.Q.id, nowDay());
    const other = seedLogs(x.a, 1);
    db().prepare("insert into moderation_holds (target_type, target_id, held_at) values ('player', ?, 1)").run(other[0]!);
    expect((await sends(await activity(x.S, x.a))).items).toHaveLength(0);
    expect((await sends(await activity(x.Q, x.a))).items).toHaveLength(1);
  });
  it('shows a private account to its crew and earlier followers only, a suspended one to nobody, and the climber their own rows', async () => {
    seedLogs(x.a, 1, { users: [x.Q.id] });
    db().prepare('update players set private_account = 1 where id = ?').run(x.Q.id);
    expect((await sends(await activity(x.R, x.a))).items).toHaveLength(1);
    expect((await sends(await activity(x.P, x.a))).items).toHaveLength(1);
    expect((await sends(await activity(x.Q, x.a))).items).toHaveLength(1);
    expect((await sends(await activity(x.S, x.a))).items).toHaveLength(0);
    db().prepare('insert into follows (follower_id, followee_id, created_at) values (?, ?, 1)').run(x.S.id, x.Q.id);
    expect((await sends(await activity(x.S, x.a))).items).toHaveLength(1);
    db().prepare('insert into blocks (blocker_id, blocked_id, created_at) values (?, ?, 1)').run(x.Q.id, x.S.id);
    expect((await sends(await activity(x.S, x.a))).items).toHaveLength(0);
    db().prepare('update players set private_account = 0, suspended_until = ? where id = ?').run(Date.now() + DAY, x.Q.id);
    expect((await sends(await activity(x.R, x.a))).items).toHaveLength(0);
    db().prepare('update players set suspended_until = ? where id = ?').run(Date.now() - DAY, x.Q.id);
    expect((await sends(await activity(x.R, x.a))).items).toHaveLength(1);
  });
  it('a block either way removes the rows', async () => {
    seedLogs(x.a, 1, { users: [x.Q.id] });
    seedLogs(x.a, 1, { users: [x.R.id] });
    db().prepare('insert into blocks (blocker_id, blocked_id, created_at) values (?, ?, 1)').run(x.S.id, x.Q.id);
    db().prepare('insert into blocks (blocker_id, blocked_id, created_at) values (?, ?, 1)').run(x.R.id, x.S.id);
    expect((await sends(await activity(x.S, x.a))).items).toHaveLength(0);
  });
  it('fills a page past rows that are filtered out, reading at most 3 pages', async () => {
    seedLogs(x.a, 60, { users: Array(60).fill(x.T.id), start: Date.now() - 2 * DAY, step: 1000 });
    seedLogs(x.a, 5, { start: Date.now() - 3 * DAY, step: 1000 });
    const page = await sends(await activity(x.R, x.a));
    // 60 hidden rows come first (newest): three reads of 21 reach 63 rows, so 3 shown rows fit and a cursor is left for the rest.
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.nextCursor === null || typeof page.nextCursor === 'string').toBe(true);
    let cursor = page.nextCursor;
    let total = page.items.length;
    for (let i = 0; cursor && i < 10; i++) {
      const next = await sends(await activity(x.R, x.a, cursor));
      total += next.items.length;
      cursor = next.nextCursor;
    }
    expect(total).toBe(5);
  });
  it('a budget spent on hidden rows answers an empty page with a cursor that reaches the rest', async () => {
    seedLogs(x.a, 70, { users: Array(70).fill(x.T.id), start: Date.now() - 2 * DAY, step: 1000 });
    seedLogs(x.a, 5, { start: Date.now() - 3 * DAY, step: 1000 });
    const page = await sends(await activity(x.R, x.a));
    expect(page.items).toEqual([]);
    expect(typeof page.nextCursor).toBe('string');
    const next = await sends(await activity(x.R, x.a, page.nextCursor!));
    expect(next.items).toHaveLength(5);
    expect(next.nextCursor).toBeNull();
  });
  it('answers a forged or malformed cursor 400 invalid cursor', async () => {
    for (const cursor of ['!!!', 'e30', btoa(JSON.stringify({ v: 1, at: 'x', id: 'y' })), btoa(JSON.stringify({ v: 9, at: 1, id: 'y' })), 'x'.repeat(500)]) {
      const r = await activity(x.R, x.a, cursor);
      expect(r.status, cursor).toBe(400);
      expect(await r.json()).toMatchObject({ error: 'invalid', reason: 'cursor' });
    }
  });
  it('a hidden problem: the setter and staff read it, Q gets 404', async () => {
    expect((await activity(x.P, x.hp)).status).toBe(200);
    expect((await activity(x.Q, x.hp)).status).toBe(404);
  });
});

describe('statements', () => {
  it('stay inside the pinned budget', async () => {
    seedLogs(x.a, 30, { step: 1000 });
    await logSpray(x.Q, x.a);
    const got = {
      social: (await counted(() => social(x.Q, x.a))).n,
      activity: (await counted(() => activity(x.R, x.a))).n,
      like: (await counted(() => putLike(x.Q, x.a))).n,
      unlike: (await counted(() => delLike(x.Q, x.a))).n,
      vote: (await counted(() => putVote(x.Q, x.a, 5))).n,
    };
    const pages = (await counted(async () => {
      seedLogs(x.b, 60, { users: Array(60).fill(x.T.id), start: Date.now() - 2 * DAY, step: 1000 });
      return activity(x.R, x.b);
    })).n;
    expect(Object.values(got).every((n) => n <= 30) && pages <= 30).toBe(true);
    expect({ ...got, threeReads: pages }).toEqual(PINNED);
  });
});
// Measured: statements prepared in one request, auth and staff lookups included. `threeReads` is an activity page that has to read 3 rounds past hidden names.
const PINNED = { social: 12, activity: 17, like: 14, unlike: 14, vote: 14, threeReads: 16 };
