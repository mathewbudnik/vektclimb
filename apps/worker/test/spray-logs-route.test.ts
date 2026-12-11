// S5: POST /api/spray/problems/:id/logs and PATCH, DELETE /api/spray/logs/:id. Spray logs live in `spray_logs`, never in `ascents`.
import { beforeEach, describe, expect, it } from 'vitest';
import { SprayLogAnswerSchema } from '@vekt/shared';
import { app } from '../src/index';
import {
  DAY, HOUR, beforeBatch, call, count, counted, dayAgo, db, h, logSpray, noonOf, nowDay, patchLog, rowsOf, seedActs, setup, undoLog, uuid, world,
  type World,
} from './spray-social-helpers';
import { ORIGIN } from './setter-fixture';

let x: World;
beforeEach(async () => {
  setup();
  x = await world();
});

const stored = (id: string) => db().prepare('select * from spray_logs where id = ?').get(id) as Record<string, unknown>;

describe('log', () => {
  it('P logs a flash: 201, stored flash, tries 1, today in SST', async () => {
    const r = await logSpray(x.P, x.a, { result: 'flash' });
    expect(r.status).toBe(201);
    expect(r.headers.get('cache-control')).toBe('private, no-store');
    expect(r.headers.get('vary')).toContain('Cookie');
    const body = SprayLogAnswerSchema.parse(await r.json());
    expect(body).toMatchObject({ log: { result: 'flash', tries: 1, day: nowDay(), note: null }, sends: 1 });
    expect(rowsOf('select user_id, problem_id, wall_id, gym_id, result, tries, voided_at from spray_logs')).toEqual([
      { user_id: x.P.id, problem_id: x.a, wall_id: x.w, gym_id: 'sst', result: 'flash', tries: 1, voided_at: null },
    ]);
    expect(count('spray_acts', "where kind = 'log'")).toBe(1);
  });
  it('a send carries its tries, or none; an attempt defaults to 1 try', async () => {
    const s = (await (await logSpray(x.Q, x.a, { result: 'send', tries: 5 })).json()) as { log: { tries: number | null; result: string } };
    expect(s.log).toMatchObject({ result: 'send', tries: 5 });
    const n = (await (await logSpray(x.Q, x.a, { result: 'send' })).json()) as { log: { tries: number | null } };
    expect(n.log.tries).toBeNull();
    const a = (await (await logSpray(x.Q, x.a, { result: 'attempt' })).json()) as { log: { tries: number | null } };
    expect(a.log.tries).toBe(1);
  });
  it('a flash is earned: any earlier live log makes the second a send', async () => {
    expect((await logSpray(x.Q, x.a, { result: 'attempt', tries: 3 })).status).toBe(201);
    const r = await logSpray(x.Q, x.a, { result: 'flash', tries: 1 });
    expect(r.status).toBe(201);
    expect(await r.json()).toMatchObject({ log: { result: 'send' } });
    // The same answer for another player on the same problem: their flash is their own first.
    expect(await (await logSpray(x.R, x.a, { result: 'flash' })).json()).toMatchObject({ log: { result: 'flash', tries: 1 } });
  });
  it('at most one live flash per player and problem: a backdated flash after today’s flash is a send, in either order, and an undo promotes nothing', async () => {
    db().prepare('update spray_problems set published_at = ? where id = ?').run(Date.now() - 10 * DAY, x.a);
    const today = await (await logSpray(x.Q, x.a, { result: 'flash' })).json();
    expect(today).toMatchObject({ log: { result: 'flash' } });
    const back = (await (await logSpray(x.Q, x.a, { result: 'flash', day: dayAgo(1) })).json()) as { log: { id: string; result: string } };
    expect(back.log.result).toBe('send');
    expect((await undoLog(x.Q, (today as { log: { id: string } }).log.id)).status).toBe(204);
    expect(rowsOf("select result from spray_logs where user_id = ? and voided_at is null", x.Q.id)).toEqual([{ result: 'send' }]);
    // The other order: yesterday's flash first, today's flash is a send.
    expect(await (await logSpray(x.R, x.a, { result: 'flash', day: dayAgo(1) })).json()).toMatchObject({ log: { result: 'flash' } });
    expect(await (await logSpray(x.R, x.a, { result: 'flash' })).json()).toMatchObject({ log: { result: 'send' } });
    // An edit to flash is demoted the same way while another flash is live.
    const s = (await (await logSpray(x.R, x.a, { result: 'attempt', day: dayAgo(2) })).json()) as { log: { id: string } };
    expect(await (await patchLog(x.R, s.log.id, { result: 'flash' })).json()).toMatchObject({ log: { result: 'send' } });
    expect(rowsOf("select count(*) n from spray_logs where user_id = ? and result = 'flash' and voided_at is null", x.R.id)).toEqual([{ n: 1 }]);
  });
  it('an edit is refused on a problem that is deleted, hidden, held or retired; undo still works', async () => {
    const made = (await (await logSpray(x.Q, x.a, { result: 'attempt' })).json()) as { log: { id: string } };
    db().prepare('update spray_problems set hidden_at = 1 where id = ?').run(x.a);
    const r = await patchLog(x.Q, made.log.id, { result: 'send' });
    expect([404, 409]).toContain(r.status);
    expect(rowsOf('select result from spray_logs where id = ?', made.log.id)).toEqual([{ result: 'attempt' }]);
    db().prepare('update spray_problems set hidden_at = null, deleted_at = 1 where id = ?').run(x.a);
    expect([404, 409]).toContain((await patchLog(x.Q, made.log.id, { result: 'send' })).status);
    db().prepare('update spray_problems set deleted_at = null where id = ?').run(x.a);
    db().prepare("insert into moderation_holds (target_type, target_id, held_at) values ('spray_problem', ?, 1)").run(x.a);
    expect([404, 409]).toContain((await patchLog(x.Q, made.log.id, { result: 'send' })).status);
    expect((await undoLog(x.Q, made.log.id)).status).toBe(204);
  });
  it('race: the problem is hidden after the edit’s reads, so nothing is written', async () => {
    const made = (await (await logSpray(x.Q, x.a, { result: 'attempt' })).json()) as { log: { id: string } };
    beforeBatch(() => void db().prepare('update spray_problems set hidden_at = 1 where id = ?').run(x.a));
    expect([404, 409]).toContain((await patchLog(x.Q, made.log.id, { result: 'send' })).status);
    expect(rowsOf('select result from spray_logs where id = ?', made.log.id)).toEqual([{ result: 'attempt' }]);
  });
  it('a flash after an undone log is a flash again, and a same-day backdated attempt still counts as earlier', async () => {
    const first = (await (await logSpray(x.Q, x.a, { result: 'attempt' })).json()) as { log: { id: string } };
    expect((await undoLog(x.Q, first.log.id)).status).toBe(204);
    expect(await (await logSpray(x.Q, x.a, { result: 'flash' })).json()).toMatchObject({ log: { result: 'flash' } });
    // R: an attempt filed for today, then a flash for today: the flash is not first.
    expect((await logSpray(x.R, x.a, { result: 'attempt', day: nowDay() })).status).toBe(201);
    expect(await (await logSpray(x.R, x.a, { result: 'flash', day: nowDay() })).json()).toMatchObject({ log: { result: 'send' } });
  });
  it('stores a trimmed note, private to the climber', async () => {
    const r = await logSpray(x.Q, x.a, { note: '  heel hook  ' });
    expect(await r.json()).toMatchObject({ log: { note: 'heel hook' } });
    expect((await logSpray(x.Q, x.a, { note: 'x'.repeat(501) })).status).toBe(400);
  });
  it('refuses a body that is too big, malformed or not the schema, writing nothing', async () => {
    const big = await app.request(`${ORIGIN}/api/spray/problems/${x.a}/logs`, { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json', cookie: x.Q.cookie }, body: JSON.stringify({ clientId: uuid(), result: 'send', note: ' '.repeat(3000) }) }, h.f.env);
    expect(big.status).toBe(413);
    for (const bad of [{ result: 'send' }, { clientId: 'x', result: 'send' }, { clientId: uuid(), result: 'top' }, { clientId: uuid(), result: 'send', extra: 1 }, { clientId: uuid(), result: 'send', tries: 0 }]) {
      const r = await call('POST', `/api/spray/problems/${x.a}/logs`, x.Q, bad);
      expect(r.status, JSON.stringify(bad)).toBe(400);
      expect(await r.json()).toMatchObject({ error: 'invalid', reason: 'shape' });
    }
    expect(count('spray_logs')).toBe(0);
    expect(count('spray_acts')).toBe(0);
  });
});

describe('replays', () => {
  it('the same client id by Q answers 200 with the stored log, no new row, no new act', async () => {
    const clientId = uuid();
    const first = await logSpray(x.Q, x.a, { clientId, result: 'send', tries: 2 });
    expect(first.status).toBe(201);
    const again = await logSpray(x.Q, x.a, { clientId, result: 'flash' });
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(await first.json());
    expect([count('spray_logs'), count('spray_acts')]).toEqual([1, 1]);
  });
  it('the same client id by R is 409 duplicate_client_id; on another problem too', async () => {
    const clientId = uuid();
    expect((await logSpray(x.Q, x.a, { clientId })).status).toBe(201);
    const r = await logSpray(x.R, x.a, { clientId });
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ error: 'duplicate_client_id' });
    expect((await logSpray(x.Q, x.b, { clientId })).status).toBe(409);
    expect(count('spray_logs')).toBe(1);
  });
  it('race: the same climber’s client id lands on another problem after the reads, so it is 409 duplicate_client_id, not a replay', async () => {
    const clientId = uuid();
    beforeBatch(() => {
      const prob = db().prepare('select wall_id, gym_id from spray_problems where id = ?').get(x.b) as { wall_id: string; gym_id: string };
      db()
        .prepare(`insert into spray_logs (id, client_id, user_id, problem_id, wall_id, gym_id, result, tries, day, at, logged_at, note, updated_at) values (?, ?, ?, ?, ?, ?, 'send', 1, ?, 1, 1, null, 1)`)
        .run(uuid(), clientId, x.Q.id, x.b, prob.wall_id, prob.gym_id, nowDay());
    });
    const r = await logSpray(x.Q, x.a, { clientId });
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ error: 'duplicate_client_id' });
    expect(count('spray_logs')).toBe(1);
  });
  it('after an undo, a replay answers { voided: true } and the row stays voided', async () => {
    const clientId = uuid();
    const made = (await (await logSpray(x.Q, x.a, { clientId })).json()) as { log: { id: string } };
    expect((await undoLog(x.Q, made.log.id)).status).toBe(204);
    const again = await logSpray(x.Q, x.a, { clientId });
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ voided: true });
    expect(rowsOf('select voided_at from spray_logs')[0]!.voided_at).not.toBeNull();
    expect(count('spray_logs')).toBe(1);
  });
  it('a replay reaches the stored log even when the problem has since been hidden', async () => {
    const clientId = uuid();
    expect((await logSpray(x.Q, x.a, { clientId })).status).toBe(201);
    db().prepare('update spray_problems set hidden_at = 1 where id = ?').run(x.a);
    expect((await logSpray(x.Q, x.a, { clientId })).status).toBe(200);
  });
  it('a parallel pair with one client id leaves one row and one act', async () => {
    const clientId = uuid();
    const [a, b] = await Promise.all([logSpray(x.Q, x.a, { clientId }), logSpray(x.Q, x.a, { clientId })]);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect([count('spray_logs'), count('spray_acts')]).toEqual([1, 1]);
  });
});

describe('days', () => {
  beforeEach(() => {
    db().prepare('update spray_problems set published_at = ? where id = ?').run(Date.now() - 20 * DAY, x.a);
  });
  it('yesterday is SST noon yesterday', async () => {
    const day = dayAgo(1);
    const r = await logSpray(x.Q, x.a, { day });
    expect(r.status).toBe(201);
    expect(await r.json()).toMatchObject({ log: { day, at: noonOf(day) } });
    const row = rowsOf('select at, logged_at from spray_logs')[0]!;
    expect(row.at).toBe(noonOf(day));
    expect(Number(row.logged_at)).toBeGreaterThan(Date.now() - 60_000);
  });
  it('today is now, not noon', async () => {
    const before = Date.now();
    const r = await logSpray(x.Q, x.a, { day: nowDay() });
    const { log } = (await r.json()) as { log: { at: number } };
    expect(log.at).toBeGreaterThanOrEqual(before);
    expect(log.at).toBeLessThanOrEqual(Date.now());
  });
  it('refuses 84 days back, tomorrow and a day before the problem was published', async () => {
    db().prepare('update spray_problems set published_at = ? where id = ?').run(Date.now() - 120 * DAY, x.a);
    for (const day of [dayAgo(84), nowDay(Date.now() + DAY + HOUR)]) {
      const r = await logSpray(x.Q, x.a, { day });
      expect(r.status, day).toBe(400);
      expect(await r.json()).toMatchObject({ error: 'invalid', reason: 'bad_day' });
    }
    expect((await logSpray(x.Q, x.a, { day: dayAgo(83) })).status).toBe(201);
    db().prepare('update spray_problems set published_at = ? where id = ?').run(Date.now() - 2 * DAY, x.a);
    const early = await logSpray(x.Q, x.a, { day: dayAgo(5) });
    expect(early.status).toBe(400);
    expect(await early.json()).toMatchObject({ reason: 'bad_day' });
    expect(count('spray_logs')).toBe(1);
  });
});

describe('who may log', () => {
  it('a hidden problem: 409 problem_hidden for the setter and gym staff, 404 for Q and for another gym’s staff', async () => {
    for (const p of [x.P, x.S]) {
      const r = await logSpray(p, x.hp);
      expect(r.status).toBe(409);
      expect(await r.json()).toMatchObject({ error: 'problem_hidden' });
    }
    for (const p of [x.Q, x.M]) expect((await logSpray(p, x.hp)).status).toBe(404);
    expect(count('spray_logs')).toBe(0);
  });
  it('a draft is 409 not_published for its setter and 404 for others', async () => {
    const r = await logSpray(x.P, x.dr);
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ error: 'not_published' });
    expect((await logSpray(x.Q, x.dr)).status).toBe(404);
    expect((await logSpray(x.S, x.dr)).status).toBe(404);
  });
  it('a problem under a moderation hold is 409 problem_held for its setter and 404 for others', async () => {
    const r = await logSpray(x.P, x.mh);
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ error: 'problem_held' });
    expect((await logSpray(x.Q, x.mh)).status).toBe(404);
  });
  it('a blocked setter is a 404, and so is an unknown, deleted or malformed id', async () => {
    expect((await call('POST', '/api/blocks', x.Q, { userId: x.P.id })).ok).toBe(true);
    expect((await logSpray(x.Q, x.a)).status).toBe(404);
    expect((await logSpray(x.R, x.a)).status).toBe(201);
    for (const id of [uuid(), 'a/b', 'x'.repeat(65)]) expect((await logSpray(x.R, id)).status).toBe(404);
    db().prepare('update spray_problems set deleted_at = 1 where id = ?').run(x.b);
    expect((await logSpray(x.R, x.b)).status).toBe(404);
  });
  it('a problem on an older published photo still takes a log', async () => {
    expect((await logSpray(x.Q, x.old)).status).toBe(201);
  });
  it('a retired wall is a 404', async () => {
    db().prepare("update spray_walls set status = 'retired' where id = ?").run(x.w);
    expect((await logSpray(x.Q, x.a)).status).toBe(404);
  });
  it('a suspended climber is 403 suspended; signed out is 401; an unfinished profile is 403 profile_incomplete', async () => {
    const r = await logSpray(x.X, x.a);
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ error: 'suspended' });
    expect((await logSpray(null, x.a)).status).toBe(401);
    const fresh = await h.f.signIn('Newbie');
    const u = await logSpray(fresh, x.a);
    expect(u.status).toBe(403);
    expect(await u.json()).toMatchObject({ error: 'profile_incomplete' });
    expect(count('spray_logs')).toBe(0);
  });
  it('race: staff hide the problem after the route’s reads, so the batch writes nothing', async () => {
    beforeBatch(() => void db().prepare('update spray_problems set hidden_at = 1 where id = ?').run(x.a));
    const r = await logSpray(x.Q, x.a);
    expect(r.status).toBe(404);
    expect([count('spray_logs'), count('spray_acts')]).toEqual([0, 0]);
  });
  it('race: a block lands after the reads', async () => {
    beforeBatch(() => void db().prepare('insert into blocks (blocker_id, blocked_id, created_at) values (?, ?, 1)').run(x.Q.id, x.P.id));
    expect((await logSpray(x.Q, x.a)).status).toBe(404);
    expect(count('spray_logs')).toBe(0);
  });
  it('race: a moderation hold lands after the reads', async () => {
    beforeBatch(() => void db().prepare("insert into moderation_holds (target_type, target_id, held_at) values ('spray_problem', ?, 1)").run(x.a));
    expect((await logSpray(x.P, x.a)).status).toBe(409);
    expect(count('spray_logs')).toBe(0);
  });
});

describe('limits', () => {
  it('the 61st log in an hour is 429 rate_limited with limit: log', async () => {
    seedActs(x.Q.id, 'log', 60);
    const r = await logSpray(x.Q, x.a);
    expect(r.status).toBe(429);
    expect(await r.json()).toMatchObject({ error: 'rate_limited', limit: 'log' });
    expect(count('spray_logs')).toBe(0);
    // An older act no longer counts.
    db().prepare('update spray_acts set created_at = ? where rowid = (select min(rowid) from spray_acts)').run(Date.now() - HOUR - 1000);
    expect((await logSpray(x.Q, x.a)).status).toBe(201);
    // Another kind of act does not count against logs.
    seedActs(x.R.id, 'like', 200);
    expect((await logSpray(x.R, x.a)).status).toBe(201);
  });
  it('ten parallel posts at 55 save exactly 5', async () => {
    seedActs(x.Q.id, 'log', 55);
    const rs = await Promise.all(Array.from({ length: 10 }, () => logSpray(x.Q, x.a)));
    expect(rs.filter((r) => r.status === 201)).toHaveLength(5);
    expect(rs.filter((r) => r.status === 429)).toHaveLength(5);
    expect(count('spray_logs')).toBe(5);
    expect(count('spray_acts', `where user_id = '${x.Q.id}'`)).toBe(60);
  });
});

describe('activity_at', () => {
  it('moves to now on a log, never backwards, and an edit or undo leaves it', async () => {
    db().prepare('update spray_problems set activity_at = ? where id = ?').run(Date.now() + 5 * DAY, x.a);
    const made = (await (await logSpray(x.Q, x.a)).json()) as { log: { id: string } };
    const at = () => (db().prepare('select activity_at a from spray_problems where id = ?').get(x.a) as { a: number }).a;
    expect(at()).toBeGreaterThan(Date.now() + 4 * DAY);
    db().prepare('update spray_problems set activity_at = null where id = ?').run(x.a);
    expect((await logSpray(x.R, x.a)).status).toBe(201);
    const t = at();
    expect(t).toBeGreaterThan(Date.now() - 60_000);
    expect((await patchLog(x.Q, made.log.id, { note: 'x' })).status).toBe(200);
    expect((await undoLog(x.Q, made.log.id)).status).toBe(204);
    expect(at()).toBe(t);
  });
});

describe('edit and undo', () => {
  let logId: string;
  beforeEach(async () => {
    db().prepare('update spray_problems set published_at = ? where id = ?').run(Date.now() - 20 * DAY, x.a);
    logId = ((await (await logSpray(x.Q, x.a, { result: 'send', tries: 3 })).json()) as { log: { id: string } }).log.id;
  });
  it('PATCH changes the day, note, tries and result of the owner’s log', async () => {
    const day = dayAgo(2);
    const r = await patchLog(x.Q, logId, { day, note: ' beta ', tries: 7 });
    expect(r.status).toBe(200);
    expect(SprayLogAnswerSchema.parse(await r.json())).toMatchObject({ log: { id: logId, day, at: noonOf(day), note: 'beta', tries: 7, result: 'send' }, sends: 1 });
    expect((await patchLog(x.Q, logId, { tries: null, note: '' })).status).toBe(200);
    expect(stored(logId)).toMatchObject({ tries: null, note: null });
    const r2 = await patchLog(x.Q, logId, { result: 'attempt' });
    expect(await r2.json()).toMatchObject({ log: { result: 'attempt', tries: 1 } });
  });
  it('result flash with an earlier log is stored as send; with none it is a flash', async () => {
    const r = await patchLog(x.Q, logId, { result: 'flash' });
    expect(await r.json()).toMatchObject({ log: { id: logId, result: 'flash', tries: 1 } });
    // The row is now the only one: a second log of Q's, then a flash edit of the second.
    const second = ((await (await logSpray(x.Q, x.a, { result: 'send' })).json()) as { log: { id: string } }).log.id;
    expect(await (await patchLog(x.Q, second, { result: 'flash' })).json()).toMatchObject({ log: { result: 'send' } });
  });
  it('refuses a bad day and an empty or unknown body, changing nothing', async () => {
    for (const body of [{ day: dayAgo(84) }, { day: nowDay(Date.now() + 2 * DAY) }]) {
      const r = await patchLog(x.Q, logId, body);
      expect(r.status).toBe(400);
      expect(await r.json()).toMatchObject({ reason: 'bad_day' });
    }
    for (const body of [{}, { extra: 1 }, { tries: 0 }]) expect((await patchLog(x.Q, logId, body)).status).toBe(400);
    expect(stored(logId)).toMatchObject({ tries: 3, day: nowDay() });
  });
  it('someone else’s log, a voided one and an unknown id are 404 no_log', async () => {
    const r = await patchLog(x.R, logId, { note: 'mine' });
    expect(r.status).toBe(404);
    expect(await r.json()).toMatchObject({ error: 'no_log' });
    expect((await undoLog(x.R, logId)).status).toBe(404);
    expect((await patchLog(x.Q, uuid(), { note: 'x' })).status).toBe(404);
    expect((await undoLog(x.Q, uuid())).status).toBe(404);
    expect(stored(logId).note).toBeNull();
    expect((await undoLog(x.Q, logId)).status).toBe(204);
    expect((await patchLog(x.Q, logId, { note: 'x' })).status).toBe(404);
  });
  it('DELETE voids it, clears the note, and again is 204', async () => {
    expect((await patchLog(x.Q, logId, { note: 'secret' })).status).toBe(200);
    const r = await undoLog(x.Q, logId);
    expect(r.status).toBe(204);
    expect(stored(logId)).toMatchObject({ note: null });
    expect(stored(logId).voided_at).not.toBeNull();
    expect((await undoLog(x.Q, logId)).status).toBe(204);
    expect(count('spray_acts', "where kind = 'log_edit'")).toBe(2);
  });
  it('a suspended climber may still undo their own log but not edit it', async () => {
    const own = ((await (await logSpray(x.R, x.a)).json()) as { log: { id: string } }).log.id;
    db().prepare('update players set suspended_until = ? where id = ?').run(Date.now() + DAY, x.R.id);
    expect((await patchLog(x.R, own, { note: 'x' })).status).toBe(403);
    expect((await undoLog(x.R, own)).status).toBe(204);
  });
  it('an undo on a hidden problem still works for the climber’s own log; an edit does not', async () => {
    db().prepare('update spray_problems set hidden_at = 1 where id = ?').run(x.a);
    expect((await patchLog(x.Q, logId, { note: 'x' })).status).toBe(404);
    expect((await undoLog(x.Q, logId)).status).toBe(204);
  });
  it('the 31st edit or undo in an hour is 429', async () => {
    seedActs(x.Q.id, 'log_edit', 30);
    const r = await patchLog(x.Q, logId, { note: 'x' });
    expect(r.status).toBe(429);
    expect(await r.json()).toMatchObject({ error: 'rate_limited', limit: 'log_edit' });
    expect((await undoLog(x.Q, logId)).status).toBe(429);
    expect(stored(logId).voided_at).toBeNull();
    expect(stored(logId).note).toBeNull();
  });
});

describe('game-free', () => {
  it('writes nothing to the ledger, territory or tries tables', async () => {
    const tables = ['ascents', 'ascent_voids', 'xp_ledger', 'layer_events', 'player_grades', 'climb_tries'];
    const before = tables.map((t) => count(t));
    const made = (await (await logSpray(x.Q, x.a, { result: 'flash' })).json()) as { log: { id: string } };
    await logSpray(x.Q, x.b, { result: 'attempt', tries: 4 });
    await patchLog(x.Q, made.log.id, { note: 'n' });
    await undoLog(x.Q, made.log.id);
    expect(tables.map((t) => count(t))).toEqual(before);
  });
});

describe('statements', () => {
  it('stays inside the pinned budget', async () => {
    const post = await counted(() => logSpray(x.Q, x.a, { result: 'send' }));
    expect(post.out.status).toBe(201);
    const replay = await counted(() => logSpray(x.Q, x.a, { clientId: rowsOf('select client_id c from spray_logs')[0]!.c as string }));
    const log = (await (await logSpray(x.Q, x.a)).json()) as { log: { id: string } };
    const edit = await counted(() => patchLog(x.Q, log.log.id, { note: 'x', day: nowDay() }));
    const undo = await counted(() => undoLog(x.Q, log.log.id));
    const refused = await counted(() => logSpray(x.Q, x.hp));
    const limited = await (async () => {
      seedActs(x.R.id, 'log', 60);
      return counted(() => logSpray(x.R, x.a));
    })();
    const got = { post: post.n, replay: replay.n, edit: edit.n, undo: undo.n, refused: refused.n, limited: limited.n };
    expect(Object.values(got).every((n) => n <= 30)).toBe(true);
    expect(got).toEqual(PINNED_LOGS);
  });
});
// Measured: statements prepared in one request, auth and staff lookups included. D1 Free allows 50 an invocation; the plan's ceiling is 30.
const PINNED_LOGS = { post: 15, replay: 5, edit: 14, undo: 6, refused: 10, limited: 16 };
