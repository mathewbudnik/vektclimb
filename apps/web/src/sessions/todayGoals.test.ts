import type { Sessions } from '@vekt/shared';
type Session = Sessions['sessions'][number];
import { describe, expect, it } from 'vitest';
import { newlyMet, pillLine, todayGoals } from './todayGoals';

const climb = (grade: string, scored = true, spray = false) => ({
  ascentId: `${grade}-${Math.random()}`, at: 1, grade, hold: 'Red', wall: 'Arch', flash: false, scored, reason: null,
  ...(spray && { spray: { problemId: 'p', problemAvailable: true } }),
});
const session = (day: string, climbs: ReturnType<typeof climb>[], gym = 'sst'): Session =>
  ({ gym, day, start: 1, end: 2, sends: climbs.length, flashes: 0, scored: 0, xp: 0, walls: [], climbs }) as Session;
const met = (s: Session[], grade: number | null = 5) => todayGoals(s, 'sst', '2026-12-12', grade).filter((g) => g.met).map((g) => g.id);

describe("today's goals", () => {
  it('labels say the numbers', () => {
    expect(todayGoals([], 'sst', '2026-12-12', 5).map((g) => g.label)).toEqual(['3 sends', 'A V5 or harder', 'A send that counts on a wall']);
    expect(todayGoals([], 'sst', '2026-12-12', null)[1]?.label).toBe('A graded send');
  });
  it('none met with no session today', () => {
    expect(met([session('2026-12-10', [climb('V5')])])).toEqual([]);
  });
  it('3 sends, one at your grade, one that counts on a wall', () => {
    const before = session('2026-12-10', [climb('V5')]);
    expect(met([session('2026-12-12', [climb('V2', false)]), before])).toEqual([]);
    expect(met([session('2026-12-12', [climb('V2'), climb('V6', false)]), before])).toEqual(['grade', 'wall']);
    expect(met([session('2026-12-12', [climb('V2', false), climb('V3', false), climb('V1', false)]), before])).toEqual(['sends']);
  });
  it('your grade is the one You shows, not a held outlier: a V5 held for a day still meets a V2 goal, and a V1 does not', () => {
    expect(met([session('2026-12-12', [climb('V5', false)])], 2)).toEqual(['grade']);
    expect(met([session('2026-12-12', [climb('V1', false)])], 2)).toEqual([]);
    expect(met([session('2026-12-12', [climb('V1', false)])], null)).toEqual(['grade']);
  });
  it('newlyMet: only goals met since Done', () => {
    const goals = todayGoals([session('2026-12-12', [climb('V2')])], 'sst', '2026-12-12', 2);
    expect(newlyMet(goals, new Set(['wall'])).map((g) => g.id)).toEqual(['grade']);
  });
});

describe('the session pill line', () => {
  const goals = todayGoals([session('2026-12-12', [climb('V2')])], 'sst', '2026-12-12', 2);
  it('game off: sends and tries, as before', () => {
    expect(pillLine(1, 0, null)).toBe('1 send · 0 tries');
    expect(pillLine(3, 1, null)).toBe('3 sends · 1 try');
  });
  it('game on: goals, with tries only when there are some', () => {
    expect(pillLine(1, 0, goals)).toBe('1 send · 2 of 3 goals');
    expect(pillLine(1, 2, goals)).toBe('1 send · 2 tries · 2 of 3 goals');
    expect(pillLine(0, 2, todayGoals([], 'sst', '2026-12-12', 2))).toBe('0 sends · 2 tries · 0 of 3 goals');
  });
});
