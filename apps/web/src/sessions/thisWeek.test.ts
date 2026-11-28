import { describe, expect, it } from 'vitest';
import type { PlayerSession, Sessions } from '@vekt/shared';
import { thisWeek } from './thisWeek';

const session = (day: string, gym: 'sst' | 'memorial', sends: number, flashes = 0): PlayerSession => ({
  gym, day, start: 0, end: 0, sends, flashes, scored: sends, xp: 0, walls: [], climbs: [],
});

describe('thisWeek', () => {
  it("adds up this week's gym-days and matches the weekly line's last point", () => {
    const data: Sessions = {
      weeks: [{ weekStart: '2026-11-16', sends: 3 }, { weekStart: '2026-11-23', sends: 9 }],
      sessions: [session('2026-11-27', 'sst', 2, 1), session('2026-11-27', 'memorial', 1), session('2026-11-23', 'sst', 6, 2), session('2026-11-20', 'sst', 3)],
    };
    const got = thisWeek(data);
    expect(got).toEqual({ sends: 9, flashes: 3, sessions: 3 });
    expect(got.sends).toBe(data.weeks.at(-1)!.sends);
  });
  it('is all zeros with no sessions this week', () => {
    expect(thisWeek({ weeks: [{ weekStart: '2026-11-23', sends: 0 }], sessions: [session('2026-11-20', 'sst', 3)] })).toEqual({ sends: 0, flashes: 0, sessions: 0 });
  });
});
