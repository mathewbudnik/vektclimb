// GET /api/me/streak, pause, resume and GET /api/me/calendar.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CalendarSchema, StreakAnswerSchema, readStreak } from '@vekt/shared';
import { call, clock, h, hide, player, run, send, sendOn, setup, spray, tryOn, undo, type P } from './streak-helpers';

let me: P;
beforeEach(async () => {
  setup('2026-12-29T18:00:00Z'); // a Tuesday
  me = await player('Mat');
});
afterEach(() => vi.useRealTimers());

const answer = async (r: Response) => {
  expect(r.status).toBe(200);
  expect(r.headers.get('cache-control')).toBe('private, no-store');
  return StreakAnswerSchema.parse(await r.json());
};
const streak = async (p = me) => answer(await call('GET', '/api/me/streak', p.cookie));
const pause = (weeks: unknown, p = me) => call('POST', '/api/me/streak/pause', p.cookie, { weeks });
const refused = async (r: Response, status: number, error: string) => {
  expect(r.status).toBe(status);
  expect(await r.json()).toMatchObject({ error });
};

describe('streak', () => {
  it('needs a signed-in player, on all four', async () => {
    for (const [m, p] of [['GET', 'streak'], ['POST', 'streak/pause'], ['POST', 'streak/resume'], ['GET', 'calendar?month=2026-12']] as const) {
      expect((await call(m, `/api/me/${p}`, undefined, m === 'POST' ? {} : undefined)).status).toBe(401);
    }
  });

  it('is empty for a new player', async () => {
    expect(await streak()).toEqual({ today: '2026-12-29', days: [], paused: [] });
  });

  it('has each climbed day once, oldest first: sends, tries only, spray sends and attempts, private ones too', async () => {
    const other = await player('Zed');
    sendOn(other, '2026-12-01');
    sendOn(me, '2026-12-22', '2026-12-22', '2026-12-08');
    tryOn(me, '2026-12-15');
    tryOn(me, '2026-12-16', 0); // undone back to 0
    spray(me, '2026-12-17');
    spray(me, '2026-12-18', { result: 'attempt' });
    spray(me, '2026-12-19', { undone: true });
    undo(me, sendOn(me, '2026-12-20')[0]!);
    hide(me, '2026-12-08');
    expect((await streak()).days).toEqual(['2026-12-08', '2026-12-15', '2026-12-17', '2026-12-18', '2026-12-22']);
  });

  it('reads each gym on its own clock, and two gyms on one day are one day', async () => {
    send(me, '2026-12-09T05:30:00Z'); // 23:30 on the 8th in Chicago
    send(me, '2026-12-09T05:30:00Z', { gym: 'memorial' }); // 00:30 on the 9th in New York
    send(me, '2026-12-09T20:00:00Z');
    expect((await streak()).days).toEqual(['2026-12-08', '2026-12-09']);
  });

  it('keeps late evenings on their day either side of a clock change', async () => {
    send(me, '2026-11-01T04:30:00Z'); // Sat, Oct 31, 23:30 CDT
    send(me, '2026-11-02T05:30:00Z'); // Sun, Nov 1, 23:30 CST
    send(me, '2026-11-02T06:30:00Z'); // Mon, Nov 2, 00:30 CST
    expect((await streak()).days).toEqual(['2026-10-31', '2026-11-01', '2026-11-02']);
  });

  it('today is the default gym\'s day, and a day still ahead there is left out', async () => {
    clock('2026-12-30T05:30:00Z');
    send(me, '2026-12-30T05:20:00Z', { gym: 'memorial' });
    expect(await streak()).toEqual({ today: '2026-12-29', days: [], paused: [] });
  });
});

describe('pause and resume', () => {
  it('refuses a bad body and a player with no streak', async () => {
    for (const w of [0, 5, 1.5, '2', undefined]) await refused(await pause(w), 400, 'invalid');
    await refused(await pause(1), 409, 'no_streak');
  });

  it('pauses from this week while nothing is logged in it, and all the weeks are stored', async () => {
    sendOn(me, '2026-12-22');
    const a = await answer(await pause(4));
    expect(a.paused).toEqual(['2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18']);
    expect(await streak()).toEqual(a);
    expect(readStreak(a)).toMatchObject({ count: 1, pause: { from: '2026-12-28', back: '2027-01-25' } });
  });

  it('pauses from next week once this week has a day', async () => {
    sendOn(me, '2026-12-28');
    expect((await answer(await pause(1))).paused).toEqual(['2027-01-04']);
    await refused(await pause(1), 409, 'already_paused'); // coming, not on yet
  });

  it('two pauses at once store one of them', async () => {
    sendOn(me, '2026-12-22');
    const [a, b] = await Promise.all([pause(1), pause(3)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const won = await answer(a.status === 200 ? a : b);
    expect((await streak()).paused).toEqual(won.paused);
  });

  it('resume ends it from this Monday on, keeps the weeks behind, and is fine with no pause', async () => {
    sendOn(me, '2026-12-22');
    const other = await player('Zed');
    sendOn(other, '2026-12-22');
    await pause(4);
    await pause(4, other);
    clock('2027-01-12T18:00:00Z');
    const resume = async () => answer(await call('POST', '/api/me/streak/resume', me.cookie));
    const a = await resume();
    expect(a.paused).toEqual(['2026-12-28', '2027-01-04']);
    expect(await streak()).toEqual(a);
    expect(readStreak(a).count).toBe(1);
    expect(await resume()).toEqual(a);
    expect((await streak(other)).paused).toHaveLength(4);
    expect((await answer(await pause(1))).paused).toEqual(['2026-12-28', '2027-01-04', '2027-01-11']); // and again later
  });
});

describe('calendar', () => {
  const calendar = async (month: string) => {
    const r = await call('GET', `/api/me/calendar?month=${month}`, me.cookie);
    expect(r.status).toBe(200);
    return CalendarSchema.parse(await r.json());
  };

  it('refuses a month that is not one', async () => {
    for (const m of ['', '2026-13', '2026-1', '2026-12-01', '9999-12']) await refused(await call('GET', `/api/me/calendar?month=${m}`, me.cookie), 400, 'invalid');
    await refused(await call('GET', '/api/me/calendar', me.cookie), 400, 'invalid');
  });

  it('covers the whole weeks of the grid by gym-local day, and no more', async () => {
    // November 2026 runs from Mon, Oct 26 to Sun, Dec 6.
    send(me, '2026-10-26T04:30:00Z'); // Sun, Oct 25, 23:30
    send(me, '2026-10-26T05:30:00Z'); // Mon, Oct 26, 00:30
    send(me, '2026-12-07T05:30:00Z'); // Sun, Dec 6, 23:30
    send(me, '2026-12-07T06:30:00Z'); // Mon, Dec 7, 00:30
    expect((await calendar('2026-11')).days.map((d) => d.day)).toEqual(['2026-10-26', '2026-12-06']);
  });

  it('stops at today, and a month ahead is empty', async () => {
    clock('2026-12-30T05:30:00Z');
    sendOn(me, '2026-12-29');
    send(me, '2026-12-30T05:20:00Z', { gym: 'memorial' }); // already the 30th there
    expect((await calendar('2026-12')).days.map((d) => d.day)).toEqual(['2026-12-29']);
    expect((await calendar('2027-01')).days.map((d) => d.day)).toEqual(['2026-12-29']); // the grid's first week
    expect(await calendar('2027-03')).toEqual({ month: '2027-03', days: [] });
  });

  it('lists a day\'s sends hardest first, no grade last, ties in the order climbed; a day of tries has none', async () => {
    run(`insert into walls (id, gym_id, name, polyline_json, iso_geometry_json, display_order) values ('wz', 'sst', 'Zone 15', '[]', '{}', 9)`);
    const none = send(me, '2026-12-22T17:00:00Z', { grade: null });
    const late = send(me, '2026-12-22T19:00:00Z', { grade: 3 });
    const early = send(me, '2026-12-22T18:00:00Z', { grade: 3, color: '#112233' });
    const top = send(me, '2026-12-22T20:00:00Z', { grade: 10, gym: 'memorial' });
    const zero = send(me, '2026-12-22T21:00:00Z', { grade: 0 });
    const s5 = spray(me, '2026-12-22');
    const sn = spray(me, '2026-12-22', { problem: 'pn' });
    undo(me, send(me, '2026-12-22T18:30:00Z', { grade: 9 }));
    run(`update ascents set wall_id = 'wz' where id = '${early}'`);
    tryOn(me, '2026-12-23');
    hide(me, '2026-12-22'); // their own calendar still has it
    const { days } = await calendar('2026-12');
    expect(days.map((d) => d.day)).toEqual(['2026-12-22', '2026-12-23']);
    expect(days[0]!.sends.map((s) => s.id)).toEqual([top, s5, early, late, zero, none, sn]);
    expect(days[0]!.sends[1]).toEqual({ id: s5, grade: 'V5', hold: null, wall: 'Spray wall · Steep' });
    expect(days[0]!.sends[2]).toEqual({ id: early, grade: 'V3', hold: '#112233', wall: 'Comp Wall 15' });
    expect(days[1]!.sends).toEqual([]);
  });

  it('shows a grade the gym hides to the climber who sent it, as You\'s sessions do', async () => {
    run(`insert into setter_gyms (gym_id, hide_grades_days) values ('sst', 30)`);
    run(`update sets set started_at = ${Date.parse('2026-12-20T18:00:00Z')} where id = 's1'`);
    sendOn(me, '2026-12-22');
    const mine = (await (await call('GET', '/api/me/sessions', me.cookie)).json()) as { sessions: { climbs: { grade: string }[] }[] };
    expect((await calendar('2026-12')).days[0]!.sends[0]!.grade).toBe(mine.sessions[0]!.climbs[0]!.grade);
  });
});

it('reads sends by climber and time, not a whole table', () => {
  const sql = `EXPLAIN QUERY PLAN SELECT a.user_id FROM ascents a JOIN gyms g ON g.id = a.gym_id WHERE a.user_id IN ('x', 'y') AND a.effective_at > 1 AND a.effective_at <= 9
    AND NOT EXISTS (SELECT 1 FROM ascent_voids v WHERE v.ascent_id = a.id)`;
  expect((h.f.db.prepare(sql).all() as { detail: string }[])[0]!.detail).toMatch(/SEARCH a USING INDEX ascents_user_idx \(user_id=\? AND effective_at>\? AND effective_at<\?\)/);
});
