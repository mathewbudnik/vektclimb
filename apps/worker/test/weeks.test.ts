// weeksOf and goalRowWeek: 12 weeks of detail, the goal in force per week, and the streaks. Pure; no database.
import { describe, expect, it } from 'vitest';
import { progressOf, type ProgressRow } from '../src/progress';
import { goalRowWeek, weeksOf, type GoalRow, type WeekRow } from '../src/weeks';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 3, 18); // Thu 3 Dec 12:00 Chicago; this week's Monday is 2026-11-30
const TZ = 'America/Chicago';
const MONDAY = Date.UTC(2026, 10, 30, 18); // Mon 30 Nov 12:00 Chicago
let seq = 0;

const row = (at: number, o: Partial<WeekRow> = {}): WeekRow => {
  const n = ++seq;
  return { id: `a${String(n).padStart(3, '0')}`, at, flash: false, grade: 3, wall: 'Arch', slug: 'sst', tz: TZ, ...o };
};
/** One session in the week k weeks before this one, on day d (0 = Monday). */
const session = (k: number, d = 0, o: Partial<WeekRow> = {}) => row(MONDAY - k * 7 * DAY + d * DAY, o);
const goal = (weekStart: string, sessions: number | null): GoalRow => ({ weekStart, sessions });
const progressRow = (r: WeekRow): ProgressRow => ({ id: r.id, at: r.at, climbId: `c${r.id}`, flash: r.flash, repeat: false, grade: r.grade, slug: r.slug, tz: r.tz });

describe('weeksOf', () => {
  it('returns 12 weeks oldest first, last weekStart 2026-11-30', () => {
    const w = weeksOf([], [], NOW, TZ);
    expect(w.weeks).toHaveLength(12);
    expect(w.weeks[0]!.weekStart).toBe('2026-09-14');
    expect(w.weeks[11]!.weekStart).toBe('2026-11-30');
    expect(w).toMatchObject({ goal: null, nextGoal: null, streak: 0, bestStreak: 0 });
  });

  it('two ascents same gym same day are one session; same day two gyms are two', () => {
    const w = weeksOf([session(0, 0), session(0, 0), session(1, 1), session(1, 1, { slug: 'memorial' })], [], NOW, TZ);
    expect(w.weeks[11]!.sessions).toBe(1);
    expect(w.weeks[11]!.sessionDays).toHaveLength(1);
    expect(w.weeks[11]!.sessionDays[0]!.ascentIds).toHaveLength(2);
    expect(w.weeks[10]!.sessions).toBe(2);
    expect(w.weeks[10]!.sessionDays.map((s) => s.gym).sort()).toEqual(['memorial', 'sst']);
  });

  it('goal 3 from 2026-11-02: weeks with 3+ sessions met, 2 not; streak counts back from last week while this week is short', () => {
    const rows = [
      ...[0, 1, 2].map((d) => session(4, d)), // wk of 11-02: 3
      ...[0, 1, 2].map((d) => session(3, d)), // 11-09: 3
      ...[0, 1].map((d) => session(2, d)), // 11-16: 2 (not met)
      ...[0, 1, 2, 3].map((d) => session(1, d)), // 11-23: 4
      session(0, 0), // this week: 1 so far
    ];
    const w = weeksOf(rows, [goal('2026-11-02', 3)], NOW, TZ);
    expect(w.weeks.slice(7).map((x) => [x.weekStart, x.met])).toEqual([
      ['2026-11-02', true], ['2026-11-09', true], ['2026-11-16', false], ['2026-11-23', true], ['2026-11-30', false],
    ]);
    expect(w.goal).toBe(3);
    expect(w.streak).toBe(1);
    expect(w.bestStreak).toBe(2);
  });

  it('this week met includes it in the streak', () => {
    const rows = [...[0, 1, 2].map((d) => session(1, d)), ...[0, 1, 2].map((d) => session(0, d))];
    const w = weeksOf(rows, [goal('2026-11-02', 3)], NOW, TZ);
    expect(w.weeks[11]!.met).toBe(true);
    expect(w.streak).toBe(2);
  });

  it('no goal rows: met = sessions >= 1, and streak equals progressOf(sameRows).currentRun', () => {
    const rows = [session(5), session(4), session(3), session(1), session(1, 2)];
    const w = weeksOf(rows, [], NOW, TZ);
    expect(w.weeks[11]!.met).toBe(false);
    expect(w.weeks[10]!.met).toBe(true);
    expect(w.streak).toBe(progressOf(rows.map(progressRow), NOW, TZ).currentRun);
    expect(w.streak).toBe(1);
    const withThisWeek = [...rows, session(0)];
    expect(weeksOf(withThisWeek, [], NOW, TZ).streak).toBe(progressOf(withThisWeek.map(progressRow), NOW, TZ).currentRun);
  });

  it('a zero-session week mid-history breaks the run; bestStreak keeps the longer earlier run', () => {
    const rows = [session(6), session(5), session(4), session(3), /* 2 empty */ session(1), session(0)];
    const w = weeksOf(rows, [], NOW, TZ);
    expect(w.weeks[9]!.sessions).toBe(0);
    expect(w.weeks[9]!.met).toBe(false);
    expect(w.streak).toBe(2);
    expect(w.bestStreak).toBe(4);
  });

  it('a run starting 20 weeks ago still counts fully (streak 20 > 12 weeks returned)', () => {
    const rows = Array.from({ length: 21 }, (_, i) => session(20 - i));
    const w = weeksOf(rows, [], NOW, TZ);
    expect(w.weeks).toHaveLength(12);
    expect(w.streak).toBe(21);
    expect(w.bestStreak).toBe(21);
  });

  it('goal row for next Monday: this week keeps the old goal, nextGoal = { sessions, from: 2026-12-07 }', () => {
    const w = weeksOf([session(0)], [goal('2026-11-02', 3), goal('2026-12-07', 5)], NOW, TZ);
    expect(w.goal).toBe(3);
    expect(w.weeks[11]!.goal).toBe(3);
    expect(w.nextGoal).toEqual({ sessions: 5, from: '2026-12-07' });
    const removed = weeksOf([], [goal('2026-11-02', 3), goal('2026-12-07', null)], NOW, TZ);
    expect(removed.nextGoal).toEqual({ sessions: null, from: '2026-12-07' });
  });

  it('a null goal row removes the goal from that Monday on', () => {
    const w = weeksOf([session(1), session(0)], [goal('2026-11-02', 3), goal('2026-11-30', null)], NOW, TZ);
    expect(w.weeks[10]!.goal).toBe(3);
    expect(w.weeks[11]!.goal).toBeNull();
    expect(w.weeks[11]!.met).toBe(true);
    expect(w.goal).toBeNull();
  });

  it('sends/flashes/hardest per week: hardest { grade: 6, wall: Arch, day: 2026-12-02 }', () => {
    const rows = [
      session(0, 0, { grade: 4, wall: 'Slab' }),
      session(0, 0, { grade: 4, flash: true }),
      session(0, 2, { grade: 6, wall: 'Arch', flash: true }),
      session(0, 2, { grade: 6, wall: 'Cave' }),
      session(0, 3, { grade: null }),
    ];
    const w = weeksOf(rows, [], NOW, TZ).weeks[11]!;
    expect(w.sends).toBe(5);
    expect(w.flashes).toBe(2);
    expect(w.hardest).toEqual({ grade: 6, wall: 'Arch', day: '2026-12-02' });
    expect(w.sessionDays.map((s) => s.day)).toEqual(['2026-11-30', '2026-12-02', '2026-12-03']);
    expect(weeksOf([session(0, 0, { grade: null })], [], NOW, TZ).weeks[11]!.hardest).toBeNull();
  });
});

describe('goalRowWeek', () => {
  it('is this Monday when no goal is in force and no change is pending', () => {
    expect(goalRowWeek(null, false, NOW, TZ)).toBe('2026-11-30');
  });
  it('is next Monday when a goal is in force or a change is pending', () => {
    expect(goalRowWeek(3, false, NOW, TZ)).toBe('2026-12-07');
    expect(goalRowWeek(null, true, NOW, TZ)).toBe('2026-12-07');
    expect(goalRowWeek(3, true, NOW, TZ)).toBe('2026-12-07');
  });
});
