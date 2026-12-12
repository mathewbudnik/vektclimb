import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

let mockGame = true;
const today = '2026-12-12';
const climb = (grade: string, scored: boolean) => ({ ascentId: grade, at: 1, grade, hold: 'Red', wall: 'Arch', flash: false, scored, reason: null });
let mockSessions = [
  { gym: 'sst', day: today, start: 1, end: 2, sends: 3, flashes: 0, scored: 1, xp: 0, walls: [], climbs: [climb('V2', true), climb('V1', false), climb('V1', false)] },
  { gym: 'sst', day: '2026-12-10', start: 1, end: 2, sends: 1, flashes: 0, scored: 1, xp: 0, walls: [], climbs: [climb('V5', true)] },
];
vi.mock('../gym/useGameOn', () => ({ useGameOn: () => mockGame }));
vi.mock('../session', () => ({ useMe: () => ({ data: { id: 'me', grade: { consistent: 5, hardest: 5 } } }) }));
vi.mock('../log/checkIn', () => ({ gymToday: () => today }));
vi.mock('../sessions/useSessions', () => ({ useSessions: () => ({ data: { sessions: mockSessions, weeks: [] } }) }));

const { ClimbGoalLine } = await import('./ClimbGoalLine');
const render = (before: string[]) => renderToStaticMarkup(<ClimbGoalLine gym="sst" before={new Set(before)} />);

describe('the goal-met line after Done', () => {
  it('names only the goals this send met, and the day so far', () => {
    expect(render(['wall'])).toContain('Goal met: 3 sends · 2 of 3 today');
    expect(render([])).toContain('Goals met: 3 sends, A send that counts on a wall · 2 of 3 today');
  });
  it('nothing when no goal is new, or with the game off', () => {
    expect(render(['wall', 'sends'])).toBe('');
    mockGame = false;
    expect(render([])).toBe('');
    mockGame = true;
    mockSessions = [];
  });
});
