import type { Sessions } from '@vekt/shared';
type Session = Sessions['sessions'][number];
import { describe, expect, it } from 'vitest';
import { newlyMet, todayGoals, yourGrade } from './todayGoals';

const climb = (grade: string, scored = true, spray = false) => ({
  ascentId: `${grade}-${Math.random()}`, at: 1, grade, hold: 'Red', wall: 'Arch', flash: false, scored, reason: null,
  ...(spray && { spray: { problemId: 'p', problemAvailable: true } }),
});
const session = (day: string, climbs: ReturnType<typeof climb>[], gym = 'sst'): Session =>
  ({ gym, day, start: 1, end: 2, sends: climbs.length, flashes: 0, scored: 0, xp: 0, walls: [], climbs }) as Session;
const met = (s: Session[]) => todayGoals(s, 'sst', '2026-12-12').filter((g) => g.met).map((g) => g.id);

describe("today's goals", () => {
  it('your grade is the hardest V grade sent here on an earlier day; today, spray and other gyms are left out', () => {
    const s = [
      session('2026-12-12', [climb('V9')]),
      session('2026-12-10', [climb('V4'), climb('V5'), climb('V8', true, true)]),
      session('2026-12-09', [climb('V7')], 'memorial'),
    ];
    expect(yourGrade(s, 'sst', '2026-12-12')).toBe(5);
    expect(yourGrade([], 'sst', '2026-12-12')).toBeNull();
  });
  it('labels say the numbers', () => {
    const s = [session('2026-12-10', [climb('V5')])];
    expect(todayGoals(s, 'sst', '2026-12-12').map((g) => g.label)).toEqual(['3 sends', 'A V5 or harder', 'A send that counts on a wall']);
    expect(todayGoals([], 'sst', '2026-12-12')[1]?.label).toBe('A graded send');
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
  it('newlyMet: only goals met since Done', () => {
    const goals = todayGoals([session('2026-12-12', [climb('V2')])], 'sst', '2026-12-12');
    expect(newlyMet(goals, new Set(['wall'])).map((g) => g.id)).toEqual(['grade']);
  });
});
