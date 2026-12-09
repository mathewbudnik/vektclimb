import { describe, expect, it } from 'vitest';
import type { SetterTask } from '@vekt/shared';
import { dayLabel, dayOfMs, monthGrid, monthOf, shiftMonth, taskDayText, taskOrder } from './calendar';

const task = (id: string, over: Partial<SetterTask> = {}): SetterTask => ({
  id,
  kind: 'other',
  title: id,
  wallId: null,
  wallName: null,
  dueDay: null,
  assignee: null,
  doneAt: null,
  doneBy: null,
  createdBy: 's1',
  ...over,
});

describe('monthGrid', () => {
  it('starts December 2026 (a Tuesday) on Monday 2026-11-30', () => {
    const weeks = monthGrid('2026-12');
    expect(weeks[0]).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(weeks.at(-1)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });
  it('has no padding week when the month starts on a Monday and ends on a Sunday', () => {
    // February 2027 starts on a Monday and has 28 days.
    const weeks = monthGrid('2027-02');
    expect(weeks).toHaveLength(4);
    expect(weeks[0]?.[0]).toBe('2027-02-01');
    expect(weeks[3]?.[6]).toBe('2027-02-28');
  });
  it('pads a Sunday start with the six days before it', () => {
    // 2026-11-01 is a Sunday.
    expect(monthGrid('2026-11')[0]).toEqual(['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01']);
  });
});

describe('month helpers', () => {
  it('moves a month across a year end', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
  });
  it('takes the month of a day', () => expect(monthOf('2026-12-07')).toBe('2026-12'));
});

describe('taskOrder', () => {
  const today = '2026-12-07';
  it('lists open tasks by day, earliest first, then no date, then done last', () => {
    const list = [
      task('done', { doneAt: 5, dueDay: '2026-12-01' }),
      task('nodate'),
      task('later', { dueDay: '2026-12-20' }),
      task('late1', { dueDay: '2026-12-06' }),
      task('late5', { dueDay: '2026-12-02' }),
      task('todayTask', { dueDay: today }),
    ];
    expect(taskOrder(list).map((t) => t.id)).toEqual(['late5', 'late1', 'todayTask', 'later', 'nodate', 'done']);
  });
  it('lists the most recently ticked done task first and does not change its input', () => {
    const list = [task('a', { doneAt: 1 }), task('b', { doneAt: 9 })];
    expect(taskOrder(list).map((t) => t.id)).toEqual(['b', 'a']);
    expect(list.map((t) => t.id)).toEqual(['a', 'b']);
  });
});

describe('taskDayText', () => {
  it('gives the date plainly, past or not, Today, or no date', () => {
    expect(taskDayText('2026-12-04', '2026-12-07')).toBe('4 Dec');
    expect(taskDayText('2026-12-07', '2026-12-07')).toBe('Today');
    expect(taskDayText('2026-12-12', '2026-12-07')).toBe('12 Dec');
    expect(taskDayText(null, '2026-12-07')).toBe('No date');
  });
  it('writes a day short, with its weekday, or in full', () => {
    expect(dayLabel('2026-12-07')).toBe('7 Dec');
    expect(dayLabel('2026-12-07', 'weekday')).toBe('Mon 7 Dec');
    expect(dayLabel('2026-12-07', 'long')).toBe('Mon 7 Dec 2026');
  });
});

describe('dayOfMs', () => {
  it('gives the day a set date stamped at noon UTC falls on', () => {
    expect(dayOfMs(Date.parse('2026-12-10T12:00:00Z'))).toBe('2026-12-10');
    expect(dayOfMs(Date.parse('2027-01-01T12:00:00Z'))).toBe('2027-01-01');
  });
});

describe('taskOrder against the server rule', () => {
  const today = '2026-12-07';
  // The worker's order: open first; earliest due day first with no date last, ties by creation; done after, newest first.
  const serverOrder = (list: (SetterTask & { createdAt: number })[]) =>
    [...list].sort((a, b) => {
      if ((a.doneAt == null) !== (b.doneAt == null)) return a.doneAt == null ? -1 : 1;
      if (a.doneAt != null) return b.doneAt! - a.doneAt;
      if ((a.dueDay == null) !== (b.dueDay == null)) return a.dueDay == null ? 1 : -1;
      return (a.dueDay ?? '').localeCompare(b.dueDay ?? '') || a.createdAt - b.createdAt;
    });
  const list = [
    task('d1', { doneAt: 10, dueDay: '2026-12-01' }),
    task('u1'),
    task('f1', { dueDay: '2026-12-20' }),
    task('o1', { dueDay: '2026-12-06' }),
    task('o2', { dueDay: '2026-12-06' }),
    task('o5', { dueDay: '2026-12-02' }),
    task('t1', { dueDay: today }),
    task('d2', { doneAt: 30 }),
    task('u2'),
    task('d3', { doneAt: 20, dueDay: '2026-12-30' }),
  ].map((t, i) => ({ ...t, createdAt: i }));
  it('gives the server order, ties included, from the server order or a shuffled list', () => {
    const expected = serverOrder(list).map((t) => t.id);
    expect(taskOrder(serverOrder(list)).map((t) => t.id)).toEqual(expected);
    expect(expected).toEqual(['o5', 'o1', 'o2', 't1', 'f1', 'u1', 'u2', 'd2', 'd3', 'd1']);
    const noTies = list.filter((t) => t.id !== 'o2' && t.id !== 'u2');
    expect(taskOrder([...noTies].reverse()).map((t) => t.id)).toEqual(serverOrder(noTies).map((t) => t.id));
  });
});
