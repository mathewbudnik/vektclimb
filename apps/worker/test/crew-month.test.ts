// The crew page's month, its goal, and looking at an invite before joining.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CrewInviteSchema, CrewMonthSchema, defaultInk } from '@vekt/shared';
import { call, clock, h, hide, player, run, send, sendOn, setup, spray, tryOn, type P } from './streak-helpers';

let a: P;
let b: P;
let code: string;
let crewId: string;
beforeEach(async () => {
  setup('2026-10-01T18:00:00Z');
  a = await player('Ada');
  b = await player('Bo');
  ({ id: crewId, inviteCode: code } = (await (await call('POST', '/api/crews', a.cookie, { name: 'Crux Club' })).json()) as { id: string; inviteCode: string });
  expect((await join(b)).status).toBe(200);
  clock('2026-12-15T18:00:00Z');
});
afterEach(() => vi.useRealTimers());

const join = (p: P, c = code) => call('POST', '/api/crews/join', p.cookie, { inviteCode: c });
const leave = (p: P) => call('POST', '/api/crews/leave', p.cookie, {});
const look = (p: P, c = code) => call('GET', `/api/crews/invite/${c}`, p.cookie);
const pick = (p: P, pace: unknown, m = '2027-01') => call('POST', '/api/crews/goal', p.cookie, { month: m, pace });
const month = async (p = a) => {
  const r = await call('GET', '/api/crews/mine/month', p.cookie);
  expect(r.status).toBe(200);
  expect(r.headers.get('cache-control')).toBe('no-store');
  return CrewMonthSchema.parse(await r.json());
};
const goals = () => h.f.db.prepare('select month, pace, goal from crew_goals order by month').all();
const goalRow = (m: string, goal: number, pace = 1) => run(`insert into crew_goals (crew_id, month, pace, goal) values ('${crewId}', '${m}', ${pace}, ${goal})`);
const daysOf = async (p: P, viewer = a) => (await month(viewer)).members.find((m) => m.userId === p.id)?.days;
const refused = async (r: Response, status: number, error: string) => {
  expect(r.status).toBe(status);
  expect(await r.json()).toMatchObject({ error });
};

describe('crew month', () => {
  it('needs a player in a crew', async () => {
    expect((await call('GET', '/api/crews/mine/month')).status).toBe(401);
    await refused(await call('GET', '/api/crews/mine/month', (await player('Cy')).cookie), 404, 'not_in_crew');
  });

  it('counts each member\'s days this month, most first', async () => {
    run(`update players set ink = 'pink' where id = '${b.id}'`);
    sendOn(a, '2026-11-30', '2026-12-02', '2026-12-02');
    sendOn(b, '2026-12-03', '2026-12-04');
    spray(b, '2026-12-05', { result: 'flash' });
    // Tries alone are Bo's own business: nobody else is told of these days.
    tryOn(b, '2026-12-06');
    spray(b, '2026-12-07', { result: 'attempt' });
    expect(await month()).toEqual({
      id: crewId, name: 'Crux Club', inviteCode: code, today: '2026-12-15', month: '2026-12', over: false, goal: null, reachedOn: null, size: 2,
      members: [
        { userId: b.id, displayName: 'Bo', ink: 'pink', you: false, days: 3, lastDay: '2026-12-05' },
        { userId: a.id, displayName: 'Ada', ink: defaultInk(a.id), you: true, days: 1, lastDay: '2026-12-02' },
      ],
      next: { month: '2027-01', pace: null, goal: null },
    });
  });

  it('starts and ends the month on the gym\'s clock, and two gyms on one day are one day', async () => {
    send(a, '2026-12-01T05:30:00Z'); // Nov 30, 23:30 in Chicago
    send(a, '2026-12-01T06:30:00Z'); // Dec 1, 00:30
    send(a, '2026-12-01T18:00:00Z', { gym: 'memorial' });
    expect(await daysOf(a)).toBe(1);
    send(b, '2026-12-01T05:30:00Z', { gym: 'memorial' }); // already Dec 1 in New York
    expect(await daysOf(b)).toBe(1);
  });

  it('leaves out a day only when all of it was private, for the climber too', async () => {
    sendOn(b, '2026-12-02', '2026-12-03');
    send(b, '2026-12-03T18:00:00Z', { gym: 'memorial' });
    hide(b, '2026-12-02');
    hide(b, '2026-12-03');
    expect(await daysOf(b)).toBe(1);
    expect(await daysOf(b, b)).toBe(1);
    hide(b, '2026-12-03', 'memorial');
    expect(await daysOf(b, b)).toBe(0);
    expect((await month()).members.find((m) => m.userId === b.id)!.lastDay).toBeNull();
  });

  it('counts from the day a climber joined; leaving and coming back starts again', async () => {
    const c = await player('Cy');
    sendOn(c, '2026-12-14', '2026-12-15');
    await join(c);
    expect(await daysOf(c)).toBe(1); // the day they joined counts, the one before does not
    sendOn(b, '2026-12-10');
    expect(await daysOf(b)).toBe(1);
    await leave(b);
    await join(b);
    expect(await daysOf(b)).toBe(0);
  });

  it('leaves a blocked member out, both ways, and keeps their seat in the size', async () => {
    sendOn(b, '2026-12-02');
    goalRow('2026-12', 1);
    expect((await month()).reachedOn).toBe('2026-12-02');
    run(`insert into blocks (blocker_id, blocked_id, created_at) values ('${b.id}', '${a.id}', 1)`);
    for (const p of [a, b]) {
      const m = await month(p);
      expect(m.members.map((x) => x.userId)).toEqual([p.id]);
      expect(m.size).toBe(2);
    }
    expect((await month()).reachedOn).toBeNull();
  });

  it('names members as the crew page does', async () => {
    const bo = async () => (await month()).members.find((m) => m.userId === b.id);
    run(`update players set show_name = 0 where id = '${b.id}'`);
    expect((await bo())!.displayName).toBe('Bo');
    run(`update players set deleted_at = 1 where id = '${b.id}'`);
    expect(await bo()).toMatchObject({ displayName: 'A climber', ink: defaultInk(b.id) });
  });

  it('the goal is reached on the day the summed days get there', async () => {
    goalRow('2026-12', 3);
    sendOn(a, '2026-12-02', '2026-12-09');
    expect(await month()).toMatchObject({ goal: 3, reachedOn: null });
    sendOn(b, '2026-12-04', '2026-12-11');
    expect((await month()).reachedOn).toBe('2026-12-09');
  });

  it('the first week shows last month\'s finished goal until this month has one', async () => {
    goalRow('2026-12', 2);
    sendOn(a, '2026-12-30');
    send(b, '2027-01-01T05:30:00Z'); // Dec 31, 23:30
    sendOn(b, '2027-01-02');
    clock('2027-01-01T05:59:00Z');
    expect(await month()).toMatchObject({ month: '2026-12', over: false, next: { month: '2027-01' } });
    clock('2027-01-01T06:01:00Z');
    expect(await month()).toMatchObject({ today: '2027-01-01', month: '2026-12', over: true, goal: 2, reachedOn: '2026-12-31', next: { month: '2027-01', goal: null } });
    clock('2027-01-07T18:00:00Z');
    expect(await month()).toMatchObject({ month: '2026-12', over: true });
    clock('2027-01-08T18:00:00Z');
    expect(await month()).toMatchObject({ month: '2027-01', over: false, goal: null, next: { month: '2027-02' } });
  });

  it('the first week shows this month when it has a goal, or when last month had none', async () => {
    clock('2027-01-03T18:00:00Z');
    expect(await month()).toMatchObject({ month: '2027-01', over: false, next: { month: '2027-01' } });
    goalRow('2026-12', 2);
    expect(await month()).toMatchObject({ month: '2026-12', over: true });
    expect((await pick(a, 2)).status).toBe(200);
    expect(await month()).toMatchObject({ month: '2027-01', over: false, goal: 16, next: { month: '2027-02', pace: null, goal: null } });
  });
});

describe('crew goal', () => {
  it('any member picks it for next month and can pick again', async () => {
    await refused(await pick(a, 4), 400, 'invalid');
    expect((await pick(b, 1)).status).toBe(200);
    expect((await month()).next).toEqual({ month: '2027-01', pace: 1, goal: 8 });
    expect((await pick(a, 3)).status).toBe(200);
    expect(goals()).toEqual([{ month: '2027-01', pace: 3, goal: 24 }]);
  });

  it('refuses somebody alone, without a crew, or suspended', async () => {
    await refused(await pick(await player('Cy'), 1), 409, 'no_crew');
    run(`update players set suspended_until = ${Date.parse('2027-06-01')} where id = '${b.id}'`);
    await refused(await pick(b, 1), 403, 'suspended');
    await leave(b);
    await refused(await pick(a, 1), 409, 'alone');
    expect(goals()).toEqual([]);
  });

  it('in the first week it is for this month, once: the next pick is for the month after', async () => {
    clock('2027-01-07T18:00:00Z');
    await pick(a, 1);
    await refused(await pick(b, 3), 409, 'already_picked'); // Bo's page still showed January
    await pick(b, 2, '2027-02');
    expect(goals()).toEqual([{ month: '2027-01', pace: 1, goal: 8 }, { month: '2027-02', pace: 2, goal: 16 }]);
  });

  it('two first picks at once never change a goal that has started', async () => {
    clock('2027-01-03T18:00:00Z');
    const rs = await Promise.all([pick(a, 1), pick(b, 3)]);
    const mine = goals().filter((g) => g.month === '2027-01');
    expect(mine).toHaveLength(1);
    for (const [i, pace] of [1, 3].entries()) if (rs[i]!.status !== 200) expect(mine[0]!.pace).not.toBe(pace);
  });

  it('a join or a leave moves the goals ahead and never the month under way', async () => {
    goalRow('2026-12', 8);
    await pick(a, 2);
    const c = await player('Cy');
    await join(c);
    expect(goals()).toEqual([{ month: '2026-12', pace: 1, goal: 8 }, { month: '2027-01', pace: 2, goal: 24 }]);
    clock('2027-01-01T05:30:00Z'); // still December at the gym
    await leave(c);
    expect(goals()[1]).toEqual({ month: '2027-01', pace: 2, goal: 16 });
    clock('2027-01-01T06:30:00Z');
    await join(c);
    expect(goals()[1]).toEqual({ month: '2027-01', pace: 2, goal: 16 });
  });

  it('a full crew\'s refused join changes no goal', async () => {
    for (let i = 0; i < 6; i++) await join(await player(`P${i}`));
    await pick(a, 1);
    await refused(await join(await player('Late')), 409, 'crew_full');
    expect(goals()).toEqual([{ month: '2027-01', pace: 1, goal: 32 }]);
  });

  it('the last member leaving takes the goals and the crew', async () => {
    goalRow('2026-12', 8);
    await pick(a, 1);
    expect((await leave(a)).status).toBe(200);
    expect(goals()).toHaveLength(2);
    expect((await leave(b)).status).toBe(200);
    expect(goals()).toEqual([]);
    expect(h.f.db.prepare('select count(*) as n from crews').get()).toEqual({ n: 0 });
  });
});

describe('invite', () => {
  it('names the crew and counts its climbers, and nobody in it', async () => {
    const c = await player('Cy');
    const r = await look(c, code.toLowerCase());
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body).toEqual({ name: 'Crux Club', climbers: 2, full: false });
    CrewInviteSchema.parse(body);
    run(`insert into moderation_holds (target_type, target_id, held_at) values ('crew', '${crewId}', 1)`);
    expect(await (await look(c)).json()).toMatchObject({ name: 'A crew' });
    for (let i = 0; i < 6; i++) await join(await player(`P${i}`));
    expect(await (await look(c)).json()).toMatchObject({ climbers: 8, full: true });
  });

  it('refuses signed out, a bad code, somebody in a crew, an unknown code, and a block with a member the same way', async () => {
    expect((await call('GET', `/api/crews/invite/${code}`)).status).toBe(401);
    await refused(await look(a), 409, 'already_in_crew');
    const c = await player('Cy');
    await refused(await look(c, 'abc'), 400, 'invalid');
    const unknown = await look(c, 'ZZZZZZ');
    run(`insert into blocks (blocker_id, blocked_id, created_at) values ('${b.id}', '${c.id}', 1)`);
    const blocked = await look(c);
    expect([blocked.status, await blocked.json()]).toEqual([unknown.status, await unknown.json()]);
    expect(blocked.status).toBe(404);
    expect(h.f.db.prepare('select count(*) as n from crew_attempts where user_id = ?').get(c.id)).toEqual({ n: 2 }); // both cost one
  });

  it('wrong codes share the hour\'s ten with joins; a code that opens costs nothing to look at', async () => {
    const c = await player('Cy');
    for (let i = 0; i < 12; i++) expect((await look(c)).status).toBe(200);
    for (let i = 0; i < 9; i++) expect((await look(c, 'ZZZZZZ')).status).toBe(404);
    expect((await look(c)).status).toBe(200);
    expect((await join(c)).status).toBe(200); // the tenth
    await leave(c);
    await refused(await look(c), 429, 'rate_limited');
    await refused(await join(c), 429, 'rate_limited');
  });
});
