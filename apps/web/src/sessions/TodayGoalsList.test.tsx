import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const climb = (grade: string, scored: boolean) => ({ ascentId: grade, at: 1, grade, hold: 'Red', wall: 'Arch', flash: false, scored, reason: null });
vi.mock('../session', () => ({ useMe: () => ({ data: { id: 'me', grade: { consistent: 4, hardest: 5 } } }) }));
vi.mock('./useSessions', () => ({
  useSessions: () => ({ data: { weeks: [], sessions: [{ gym: 'sst', day: '2026-12-12', start: 1, end: 2, sends: 1, flashes: 0, scored: 1, xp: 0, walls: [], climbs: [climb('V2', true)] }] } }),
}));
const { TodayGoalsList } = await import('./TodayGoalsList');

describe("today's goals on the session page", () => {
  it('lists the three with what is met, and the count', () => {
    const html = renderToStaticMarkup(<TodayGoalsList gym="sst" day="2026-12-12" />);
    expect(html).toContain('Today&#x27;s goals');
    expect(html).toContain('1 of 3');
    expect([...html.matchAll(/data-goal="(\w+)"( data-met="")?/g)].map((m) => [m[1], Boolean(m[2])])).toEqual([
      ['sends', false],
      ['grade', false],
      ['wall', true],
    ]);
    expect(html).toContain('A V4 or harder');
  });
});
