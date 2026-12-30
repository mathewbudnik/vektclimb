import { describe, expect, it } from 'vitest';
import { mondayOfDay, monthRows, nextMonth, pauseChoices, readStreak, resumed } from './streak';

const FOUR = ['2026-11-24', '2026-11-30', '2026-12-09', '2026-12-15'];
const FIVE = [...FOUR, '2026-12-22'];
const OFF = ['2026-12-28', '2027-01-04', '2027-01-11', '2027-01-18'];
const read = (today: string, days: string[], paused: string[] = []) => readStreak({ today, days, paused });

describe('a missed week', () => {
  it('stays open until the Sunday after, and is over on the Monday', () => {
    const r = read('2026-12-29', FOUR);
    expect([r.count, r.markOf('2026-12-21'), r.open]).toEqual([4, 'empty', { week: '2026-12-21', until: '2027-01-03' }]);
    expect(read('2027-01-03', FOUR).count).toBe(4);
    const over = read('2027-01-04', FOUR);
    expect([over.count, over.since]).toEqual([0, null]);
  });
  it('is saved by climbing the week after', () => {
    expect(read('2026-12-29', [...FOUR, '2026-12-29']).count).toBe(5);
  });
  it('then a pause moves the chance past the pause', () => {
    const r = read('2026-12-29', FOUR, ['2026-12-28']);
    expect([r.count, r.open?.until]).toEqual([4, '2027-01-10']);
    expect(read('2027-01-06', [...FOUR, '2027-01-05'], ['2026-12-28']).saves).toEqual([{ week: '2026-12-21', by: '2027-01-05' }]);
    expect(read('2027-01-11', FOUR, ['2026-12-28']).count).toBe(0);
  });
  it('is saved once every four weeks', () => {
    expect(read('2026-12-29', ['2026-11-24', '2026-12-01', '2026-12-15']).count).toBe(0);
    expect(read('2026-12-29', ['2026-11-17', '2026-12-01', '2026-12-08', '2026-12-15']).count).toBe(4);
  });
});

describe('a pause', () => {
  it('ended in week three keeps the weeks behind it, and can be taken again', () => {
    const mid = { today: '2027-01-12', days: FIVE, paused: OFF };
    const after = resumed(mid);
    const r = readStreak(after);
    expect([readStreak(mid).count, r.count, r.pause, after.paused, r.markOf('2026-12-28'), r.markOf('2027-01-11')]).toEqual([5, 5, null, OFF.slice(0, 2), 'paused', 'empty']);
    expect(read('2027-01-12', FIVE, [...after.paused, '2027-01-11']).count).toBe(5);
  });
  it('that ran out goes on where it stopped', () => {
    expect(read('2027-01-26', [...FIVE, '2027-01-25'], OFF).count).toBe(6);
  });
  it('starts next week once this week has a day', () => {
    const days = [...FIVE, '2026-12-28'];
    const r = read('2026-12-29', days, pauseChoices('2026-12-29', read('2026-12-29', days))[0]!.weeks);
    expect([r.count, r.pause]).toEqual([6, { from: '2027-01-04', back: '2027-01-11' }]);
  });
});

it('no session ever', () => {
  const r = read('2026-12-29', []);
  expect([r.count, r.since, r.best, r.open]).toEqual([0, null, 0, null]);
});

it('months and weeks', () => {
  expect(monthRows('2026-11')).toEqual(['2026-10-26', '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']);
  expect(mondayOfDay('2026-11-01')).toBe('2026-10-26'); // a Sunday belongs to the week before it
  expect([nextMonth('2026-12', 1), nextMonth('2027-01-31', -1)]).toEqual(['2027-01-01', '2026-12-01']);
});
