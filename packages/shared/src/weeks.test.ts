import { describe, expect, it } from 'vitest';
import { GoalBodySchema, WeeksSchema, type Week, type Weeks } from './api';
import { goalMetBy } from './weeks';

const week = (goal: number | null, sessions: Record<string, string[]>, extra: Partial<Week> = {}): Weeks => ({
  goal,
  nextGoal: null,
  streak: 0,
  bestStreak: 0,
  weeks: [
    {
      weekStart: '2026-12-07',
      goal,
      sessions: Object.keys(sessions).length,
      met: false,
      sessionDays: Object.entries(sessions).map(([day, ascentIds]) => ({ day, gym: 'sst', ascentIds })),
      sends: 0,
      flashes: 0,
      hardest: null,
      ...extra,
    },
  ],
});

describe('goalMetBy', () => {
  it('is true when the new session reaches the goal', () => {
    expect(goalMetBy(week(3, { '2026-12-07': ['a'], '2026-12-08': ['b'], '2026-12-09': ['c'] }), ['c'])).toBe(true);
  });
  it('is true when two new sessions jump past the goal', () => {
    const w = week(3, { '2026-12-07': ['a'], '2026-12-08': ['b'], '2026-12-09': ['c'], '2026-12-10': ['d'] });
    expect(goalMetBy(w, ['c', 'd'])).toBe(true);
  });
  it('is false when the ascents only add to an existing session', () => {
    const w = week(3, { '2026-12-07': ['a'], '2026-12-08': ['b'], '2026-12-09': ['c', 'd'] });
    expect(goalMetBy(w, ['d'])).toBe(false);
  });
  it('is false when a late earlier ascent joins a session that has other ids', () => {
    const w = week(3, { '2026-12-07': ['a'], '2026-12-08': ['b', 'x'], '2026-12-09': ['c'] });
    expect(goalMetBy(w, ['x'])).toBe(false);
  });
  it('is false with no goal', () => {
    expect(goalMetBy(week(null, { '2026-12-07': ['a'] }), ['a'])).toBe(false);
  });
  it('is false when sessions are short of the goal', () => {
    expect(goalMetBy(week(3, { '2026-12-07': ['a'], '2026-12-08': ['b'] }), ['b'])).toBe(false);
  });
});

describe('schemas', () => {
  it('WeeksSchema accepts a full sample', () => {
    const sample = week(3, { '2026-12-07': ['a'] }, { met: true, sends: 4, flashes: 1, hardest: { grade: 5, wall: 'Wall 4', day: '2026-12-07' } });
    const parsed = WeeksSchema.parse({ ...sample, nextGoal: { sessions: 4, from: '2026-12-14' }, streak: 2, bestStreak: 5 });
    expect(parsed.weeks[0]?.hardest?.grade).toBe(5);
  });
  it('GoalBodySchema takes 1..7 or null only', () => {
    expect(GoalBodySchema.safeParse({ sessions: 0 }).success).toBe(false);
    expect(GoalBodySchema.safeParse({ sessions: 8 }).success).toBe(false);
    expect(GoalBodySchema.safeParse({ sessions: null }).success).toBe(true);
    expect(GoalBodySchema.safeParse({ sessions: 3 }).success).toBe(true);
  });
});
