import { describe, expect, it } from 'vitest';
import { podiumLines } from './model';
import { goalLine, ordinal, reachLine, reachToNext, zoneOf } from './model';
import { board, rows, FLOORS } from '../../e2e/fixtures/league';

describe('zoneOf', () => {
  it('places a rank in the up, safe or down zone of its group', () => {
    expect(zoneOf(3, 30, 10, 7)).toBe('up');
    expect(zoneOf(10, 30, 10, 7)).toBe('up');
    expect(zoneOf(11, 30, 10, 7)).toBe('safe');
    expect(zoneOf(23, 30, 10, 7)).toBe('safe');
    expect(zoneOf(24, 30, 10, 7)).toBe('down');
    expect(zoneOf(1, 1, 0, 0)).toBe('safe');
  });
});

describe('podiumLines', () => {
  const p = (place: 1 | 2 | 3, area: string, xp: number) => ({ place, area, xp });
  it('says place, area and xp, with ordinals', () => {
    expect(podiumLines([p(1, 'Arch', 30), p(2, 'Portside', 20), p(3, 'Cave', 10)])).toEqual(['1st at Arch +30', '2nd at Portside +20', '3rd at Cave +10']);
  });
  it('keeps three lines and counts the rest', () => {
    expect(podiumLines([p(1, 'A', 30), p(1, 'B', 30), p(2, 'C', 20), p(3, 'D', 10)])).toEqual(['1st at A +30', '1st at B +30', '2nd at C +20', '+1 more']);
  });
  it('keeps two identical podiums as two lines', () => {
    expect(podiumLines([p(1, 'Arch', 30), p(1, 'Arch', 30)])).toEqual(['1st at Arch +30', '1st at Arch +30']);
  });
  it('is empty with none', () => expect(podiumLines([])).toEqual([]));
});

describe('reachToNext', () => {
  // Fixture rows: rank r has 300 - 20r XP (the viewer, id 'me', 5 less); 4 go up from Gold (floor 2).
  it('says the XP to pass the last climber in the up zone', () => {
    const r = reachToNext(board({ rows: rows(12, 6) }), 'me', 2, FLOORS);
    // 4th place has 220, you have 175: 46 XP takes 4th (ties go to whoever got there first).
    expect(r).toEqual({ kind: 'xp', next: 'Platinum', xp: 46 });
    expect(reachLine(r)).toBe('46 XP to Platinum');
  });
  it('holds a promotion spot inside the up zone', () => {
    expect(reachLine(reachToNext(board({ rows: rows(12, 2) }), 'me', 2, FLOORS))).toBe('In the top 4: hold it to reach Platinum');
  });
  it('counts from zero when you are not on the board yet', () => {
    expect(reachToNext(board({ rows: rows(12, null) }), 'me', 2, FLOORS)).toEqual({ kind: 'xp', next: 'Platinum', xp: 221 });
  });
  it('needs one XP when there are fewer climbers than up spots', () => {
    expect(reachToNext(board({ rows: rows(2, null) }), 'me', 2, FLOORS)).toEqual({ kind: 'xp', next: 'Platinum', xp: 1 });
    expect(reachToNext(board({ rows: rows(3, 3) }), 'me', 2, FLOORS)).toEqual({ kind: 'in', next: 'Platinum', up: 4 });
  });
  it('gives the rule, not a number, when alone or without a board', () => {
    expect(reachToNext(board({ rows: rows(1, 1) }), 'me', 2, FLOORS)).toEqual({ kind: 'rule', next: 'Platinum', up: 4 });
    expect(reachLine(reachToNext(undefined, 'me', 2, FLOORS))).toBe('Platinum is next');
    expect(reachToNext(board({ floor: 3 }), 'me', 2, FLOORS).kind).toBe('rule');
    expect(reachToNext(board({ week: 'last' }), 'me', 2, FLOORS).kind).toBe('rule');
  });
  it('stops at the top division', () => {
    expect(reachLine(reachToNext(board({ floor: 8, up: 0 }), 'me', 8, FLOORS))).toBe('Top division reached');
  });
});

describe('goalLine', () => {
  it('turns a reach into a lead, an aside and a bar', () => {
    expect(goalLine({ kind: 'xp', next: 'Silver', xp: 40 }, 5, 50)).toEqual({ lead: '40 XP to Silver', aside: 'Top 5 move up', bar: 50 / 90 });
    expect(goalLine({ kind: 'xp', next: 'Silver', xp: 1 }, 5, 0).bar).toBe(0);
    expect(goalLine({ kind: 'in', next: 'Silver', up: 5 }, 5, 120)).toEqual({ lead: 'In the top 5 · hold it to reach Silver', aside: null, bar: 1 });
    expect(goalLine({ kind: 'rule', next: 'Silver', up: 5 }, 5, 0)).toEqual({ lead: 'Top 5 move up to Silver', aside: null, bar: null });
    const none = goalLine({ kind: 'rule', next: 'Silver', up: 0 }, 0, 0);
    expect(none.lead).toBe('Silver is next');
    expect(none.bar).toBeNull();
    expect(goalLine({ kind: 'top' }, 0, 0)).toEqual({ lead: 'Top division', aside: null, bar: null });
  });
});

describe('ordinal', () => {
  it('suffixes ranks', () => {
    const got = [1, 2, 3, 4, 11, 12, 13, 21, 22, 102].map(ordinal);
    expect(got).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '102nd']);
  });
});
