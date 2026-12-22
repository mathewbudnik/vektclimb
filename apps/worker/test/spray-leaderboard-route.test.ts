// GET /api/gyms/:slug/spray-leaderboard: sends per climber on a gym's spray walls, this gym-local month or all time.
import { beforeEach, describe, expect, it } from 'vitest';
import { SprayLeaderboardSchema, type SprayLeaderboard } from '@vekt/shared';
import { call, counted, db, h, nowDay, seedLogs, seedProblem, setup, world, type P, type World } from './spray-social-helpers';

let x: World;
beforeEach(async () => {
  setup();
  x = await world();
});

const board = async (p: P, q = '', slug = 'sst'): Promise<SprayLeaderboard['rows']> => {
  const res = await call('GET', `/api/gyms/${slug}/spray-leaderboard${q}`, p);
  expect(res.status).toBe(200);
  expect(res.headers.get('cache-control')).toBe('private, no-store');
  expect(res.headers.get('vary')).toContain('Cookie');
  return SprayLeaderboardSchema.parse(await res.json()).rows;
};
const short = (rows: SprayLeaderboard['rows']) => rows.map((r) => [r.rank, r.name, r.sends, r.hardest]);
const by = (user: P, problem: string, o: Parameters<typeof seedLogs>[2] = {}) => seedLogs(problem, 1, { ...o, users: [user.id] });
const problem = (name: string, grade: number | null = 4) => seedProblem({ setter: x.P.id, photo: x.p2, wall: x.w, name, grade });
const block = (a: P, b: P) => db().prepare('insert into blocks (blocker_id, blocked_id, created_at) values (?, ?, 1)').run(a.id, b.id);

describe('the spray leaderboard', () => {
  it('counts each problem once, sends and flashes only, ordered by sends, hardest, name', async () => {
    by(x.Q, x.a);
    by(x.Q, x.a, { result: 'flash' }); // the same problem again
    by(x.Q, x.b);
    by(x.Q, x.vq, { result: 'attempt' });
    by(x.R, x.a);
    by(x.R, x.old, { result: 'flash' }); // an older photo of the same wall
    by(x.R, x.vq, { voided: true });
    by(x.S, x.vq);
    by(x.P, x.a); // V4, ties with Mia on sends and grade
    by(x.M, x.a);
    by(x.M, x.mem); // another gym
    expect(short(await board(x.P))).toEqual([
      [1, 'Quin', 2, 6],
      [2, 'Rae', 2, 4],
      [3, 'Mia', 1, 4],
      [4, 'Pat', 1, 4],
      [5, 'Sam', 1, null],
    ]);
    const mine = (await board(x.P)).filter((r) => r.you);
    expect(mine).toMatchObject([{ userId: x.P.id, name: 'Pat' }]);
    expect(short(await board(x.P, '', 'memorial'))).toEqual([[1, 'Mia', 1, 4]]);
  });

  it('takes the month from the gym-local log day; all time takes every day', async () => {
    const month = nowDay().slice(0, 7);
    by(x.Q, x.a, { day: `${month}-01` });
    by(x.Q, x.b, { day: '2020-01-31' });
    by(x.R, x.a, { day: '2020-01-31' });
    for (const q of ['', '?period=month']) expect(short(await board(x.P, q))).toEqual([[1, 'Quin', 1, 4]]);
    expect(short(await board(x.P, '?period=all'))).toEqual([[1, 'Quin', 2, 6], [2, 'Rae', 1, 4]]);
  });

  it('leaves out problems the viewer could not see', async () => {
    const gone = problem('Gone', 9);
    for (const id of [x.a, x.hp, x.mh, gone]) by(x.Q, id);
    db().prepare('update spray_problems set deleted_at = 1 where id = ?').run(gone);
    expect(short(await board(x.R))).toEqual([[1, 'Quin', 1, 4]]);
    // The setter still sees their hidden and held problems.
    expect(short(await board(x.P))).toEqual([[1, 'Quin', 3, 4]]);
    db().prepare("insert into reports (id, reporter_id, target_type, target_id, reason, created_at) values ('r1', ?, 'spray_problem', ?, 'spam', 1)").run(x.R.id, x.a);
    expect(await board(x.R)).toEqual([]);
    db().prepare("update spray_walls set status = 'retired' where id = ?").run(x.w);
    expect(await board(x.P)).toEqual([]);
  });

  it('leaves out sends on a wall that is not published yet, for staff too', async () => {
    by(x.Q, x.a);
    db().prepare("update spray_walls set status = 'draft' where id = ?").run(x.w);
    expect(await board(x.P)).toEqual([]);
    expect(await board(x.O)).toEqual([]);
  });

  it('leaves out private accounts (but to their crew and earlier followers), characters, deleted accounts and blocks both ways, keeping your own private row', async () => {
    for (const p of [x.P, x.Q, x.R, x.S, x.M, x.O, x.Z]) by(p, x.b);
    db().prepare('insert into follows (follower_id, followee_id, created_at) values (?, ?, 1), (?, ?, 1)').run(x.O.id, x.Q.id, x.S.id, x.P.id);
    db().prepare('update players set private_account = 1 where id in (?, ?)').run(x.Q.id, x.P.id);
    db().prepare('update players set is_character = 1 where id = ?').run(x.M.id);
    block(x.R, x.P);
    block(x.P, x.S);
    // P sees Q, a crewmate; O sees Q, followed before; S followed P, but P blocks S.
    expect((await board(x.P)).map((r) => r.name)).toEqual(['Owner', 'Pat', 'Quin']); // Z is deleted
    expect((await board(x.O)).map((r) => r.name)).toEqual(['Owner', 'Quin', 'Rae', 'Sam']);
    expect((await board(x.S)).map((r) => r.name)).toEqual(['Owner', 'Rae', 'Sam']);
  });

  it('leaves another climber’s private session day out of their count', async () => {
    by(x.Q, x.a, { day: nowDay() });
    db().prepare("insert into session_privacy (user_id, gym_slug, day, private, updated_at) values (?, 'sst', ?, 1, 1)").run(x.Q.id, nowDay());
    expect(await board(x.R)).toEqual([]);
    expect(short(await board(x.Q))).toEqual([[1, 'Quin', 1, 4]]);
  });

  it('shows a hidden name as A climber with no id, and a crewmate by name', async () => {
    by(x.T, x.a); // show_name off, not in the crew
    by(x.Q, x.a);
    db().prepare('update players set show_name = 0 where id = ?').run(x.Q.id);
    expect((await board(x.P)).map((r) => [r.name, r.userId])).toEqual([['A climber', null], ['Quin', x.Q.id]]);
    expect((await board(x.T)).map((r) => [r.name, r.userId, r.you])).toEqual([['A climber', null, false], ['Tess', x.T.id, true]]);
    expect((await board(x.P)).map((r) => r.ink === null)).toEqual([true, false]);
  });

  it('gives the top 50 and your own row with its rank, in a bounded number of statements and with no table scan', async () => {
    const two = problem('Two');
    seedLogs(x.a, 55);
    for (const user of seedLogs(two, 10)) seedLogs(x.a, 1, { users: [user] });
    by(x.P, x.vq);
    const real = h.f.env.DB;
    const seen: string[] = [];
    h.f.env.DB = { ...real, prepare: (sql: string) => (seen.push(sql), real.prepare(sql)) } as unknown as D1Database;
    const { out: rows, n } = await counted(() => board(x.P));
    h.f.env.DB = real;
    expect(n).toBeLessThanOrEqual(15);
    expect(rows).toHaveLength(51);
    expect(rows.slice(0, 10).every((r) => r.sends === 2 && !r.you)).toBe(true);
    expect(rows.map((r) => r.rank).slice(0, 50)).toEqual(Array.from({ length: 50 }, (_, i) => i + 1));
    expect(rows.at(-1)).toMatchObject({ rank: 66, name: 'Pat', you: true, sends: 1 });
    const sql = seen.find((s) => s.includes('row_number'))!;
    const binds = sql.match(/\?\d+/g)!.map((b) => Number(b.slice(1)));
    const plan = db().prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...Array.from({ length: Math.max(...binds) }, () => '') as never[]) as { detail: string }[];
    const details = plan.map((r) => r.detail).join('\n');
    expect(details).not.toMatch(/SCAN (w|k|p|s|pl|sp|h|r|fo|cm|cv|follows|blocks|crew_members|spray_\w+|players)\b/);
  });

  it('refuses the signed out, a bad period and an unknown gym', async () => {
    const out = await call('GET', '/api/gyms/sst/spray-leaderboard', null);
    expect(out.status).toBe(401);
    expect(out.headers.get('cache-control')).toBe('private, no-store');
    expect(out.headers.get('vary')).toContain('Cookie');
    expect((await call('GET', '/api/gyms/sst/spray-leaderboard?period=week', x.P)).status).toBe(400);
    expect((await call('GET', '/api/gyms/nowhere/spray-leaderboard', x.P)).status).toBe(404);
  });
});
