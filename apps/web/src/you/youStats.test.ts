import { describe, expect, it } from 'vitest';
import { sendsThisWeek, wallsClimbed, weekBars } from './youStats';

const wk = (n: number) => ({ weekStart: `2026-10-${String(n).padStart(2, '0')}`, sends: n });

describe('weekBars', () => {
  it('keeps the last 8 weeks, oldest first, and marks only the last as current', () => {
    const bars = weekBars(Array.from({ length: 12 }, (_, i) => wk(i + 1)));
    expect(bars).toHaveLength(8);
    expect(bars[0]!.weekStart).toBe('2026-10-05');
    expect(bars.filter((b) => b.current)).toHaveLength(1);
    expect(bars.at(-1)).toMatchObject({ weekStart: '2026-10-12', current: true, height: 1 });
  });
  it('scales against the busiest week', () => {
    const bars = weekBars([{ weekStart: 'a', sends: 2 }, { weekStart: 'b', sends: 8 }, { weekStart: 'c', sends: 0 }]);
    expect(bars.map((b) => b.height)).toEqual([0.25, 1, 0]);
  });
  it('an empty series stays empty; all-zero weeks are height 0 with no divide by zero', () => {
    expect(weekBars([])).toEqual([]);
    expect(weekBars([{ weekStart: 'a', sends: 0 }, { weekStart: 'b', sends: 0 }]).map((b) => b.height)).toEqual([0, 0]);
  });
});

describe('sendsThisWeek', () => {
  it('is the last week, or 0', () => {
    expect(sendsThisWeek([{ sends: 4 }, { sends: 9 }])).toBe(9);
    expect(sendsThisWeek([])).toBe(0);
  });
});

describe('wallsClimbed', () => {
  const sent = (gym: 'sst' | 'memorial', ...walls: string[]) => walls.map((wall) => ({ gym, wall }));
  it('counts named walls once each, however many pieces', () => {
    expect(wallsClimbed([...sent('sst', 'Comp Wall 13', 'Comp Wall 14', 'Hummingbird 6'), ...sent('sst', 'Comp Wall 15')], 'sst')).toBe(2);
  });
  it("reads Plastic's raw zone names too", () => {
    expect(wallsClimbed(sent('sst', 'Zone 13', 'Portside'), 'sst')).toBe(2);
  });
  it('ignores walls outside the table, such as spray walls, and other gyms', () => {
    expect(wallsClimbed(sent('sst', 'Spray wall · A', 'The Cave'), 'sst')).toBe(0);
    expect(wallsClimbed([...sent('memorial', 'Comp Wall 13'), ...sent('sst', 'Hummingbird 6')], 'sst')).toBe(1);
  });
  it('is 0 with nothing sent at a gym that has structures', () => {
    expect(wallsClimbed([], 'sst')).toBe(0);
  });
  it('is null (a dash) for a gym with no listed structures', () => {
    expect(wallsClimbed(sent('memorial', 'Comp Wall 13'), 'memorial')).toBeNull();
  });
});
