import type { Week } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { clampToWeek, delta, heroLine, nextMondayLabel, pendingLabel, rangeLabel, sheetHint, streakRun, weekOfLabel } from './weekCopy';

const wk = (over: Partial<Week> = {}): Week => ({
  weekStart: '2025-12-01',
  goal: 3,
  sessions: 2,
  met: false,
  sessionDays: [],
  sends: 0,
  flashes: 0,
  hardest: null,
  ...over,
});

/** 12 weeks with these session counts; met = sessions >= (goal ?? 1). */
const twelve = (counts: number[], goal: number | null = 3): Week[] =>
  counts.map((sessions) => wk({ goal, sessions, met: sessions > 0 && sessions >= (goal ?? 1) }));

describe('rangeLabel', () => {
  it('names one month once', () => expect(rangeLabel('2025-12-01')).toBe('Mon 1 – Sun 7 Dec'));
  it('names both months across a month end', () => expect(rangeLabel('2025-10-27')).toBe('Mon 27 Oct – Sun 2 Nov'));
});

describe('weekOfLabel', () => {
  it('is the Monday', () => expect(weekOfLabel('2025-10-13')).toBe('Week of 13 Oct'));
});

describe('heroLine', () => {
  it('goal in progress', () => expect(heroLine(wk(), 6, false)).toEqual({ title: '2 of 3 sessions', sub: '6-week streak' }));
  it('goal met', () => expect(heroLine(wk({ sessions: 3, met: true }), 7, false)).toEqual({ title: '3 of 3 sessions', sub: 'Goal met · 7-week streak' }));
  it('no goal', () => expect(heroLine(wk({ goal: null, met: true }), 8, false)).toEqual({ title: '2 sessions', sub: 'Climbed 8 weeks in a row' }));
  it('no goal, one session, one week', () => expect(heroLine(wk({ goal: null, sessions: 1, met: true }), 1, false)).toEqual({ title: '1 session', sub: 'Climbed 1 week in a row' }));
  it('streak 0 leaves the streak out', () => {
    expect(heroLine(wk(), 0, false)).toEqual({ title: '2 of 3 sessions', sub: '' });
    expect(heroLine(wk({ sessions: 3, met: true }), 0, false)).toEqual({ title: '3 of 3 sessions', sub: 'Goal met' });
    expect(heroLine(wk({ goal: null, sessions: 0 }), 0, false)).toEqual({ title: '0 sessions', sub: '' });
  });
  it('a picked past week has no streak part', () => {
    expect(heroLine(wk({ sessions: 3, met: true }), 7, true)).toEqual({ title: '3 of 3 sessions', sub: 'Goal met' });
    expect(heroLine(wk(), 7, true)).toEqual({ title: '2 of 3 sessions', sub: '' });
    expect(heroLine(wk({ goal: null, met: true }), 7, true)).toEqual({ title: '2 sessions', sub: '' });
  });
});

describe('delta', () => {
  it('up', () => expect(delta(14, 11, false)).toBe('+3 vs last week'));
  it('down uses a minus sign', () => expect(delta(1, 3, false)).toBe('−2 vs last week'));
  it('same', () => expect(delta(3, 3, false)).toBe('same as last week'));
  it('picked compares with the week before', () => {
    expect(delta(20, 9, true)).toBe('+11 vs week before');
    expect(delta(5, 5, true)).toBe('same as week before');
  });
});

describe('sheetHint', () => {
  const weeks = twelve([1, 3, 2, 0, 3, 3, 4, 3, 3, 4, 3, 2]);
  it('counts weeks at or above n', () => expect(sheetHint(weeks, 3)).toBe('You climbed 3 or more times in 8 of the last 12 weeks.'));
  it('says "at least once" for n = 1', () => expect(sheetHint(weeks, 1)).toBe('You climbed at least once in 11 of the last 12 weeks.'));
});

describe('streakRun', () => {
  it('ends at this week when it is met', () => {
    const weeks = twelve([1, 3, 2, 0, 3, 3, 4, 3, 3, 4, 3, 3]);
    expect(streakRun(weeks, 8)).toEqual([4, 11]);
  });
  it('ends at last week while this week is unmet', () => {
    const weeks = twelve([1, 3, 2, 0, 3, 3, 4, 3, 3, 4, 3, 2]);
    expect(streakRun(weeks, 7)).toEqual([4, 10]);
  });
  it('is null with no streak', () => expect(streakRun(twelve(Array(12).fill(0)), 0)).toBeNull());
  it('clamps a streak longer than the chart', () => expect(streakRun(twelve(Array(12).fill(3)), 30)).toEqual([0, 11]));
});

describe('nextMondayLabel', () => {
  it('names the Monday after the week', () => expect(nextMondayLabel('2026-12-01')).toBe('Monday 8 Dec'));
});

describe('pendingLabel', () => {
  it('names a waiting goal and its Monday', () => expect(pendingLabel({ sessions: 4, from: '2026-12-07' })).toBe('Goal 4 from Mon 7 Dec'));
  it('says no goal when the change removes it', () => expect(pendingLabel({ sessions: null, from: '2026-12-07' })).toBe('No goal from Mon 7 Dec'));
});

describe('clampToWeek', () => {
  it('keeps a day inside the week', () => expect(clampToWeek('2026-12-03', '2026-11-30')).toBe('2026-12-03'));
  it('moves a day before the week to Monday', () => expect(clampToWeek('2026-11-29', '2026-11-30')).toBe('2026-11-30'));
  it('moves a day after the week to Sunday', () => expect(clampToWeek('2026-12-07', '2026-11-30')).toBe('2026-12-06'));
});
