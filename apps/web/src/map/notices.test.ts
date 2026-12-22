import { describe, expect, it } from 'vitest';
import { notices, type LogResult } from './WallSheet';

describe('notices', () => {
  it('adds none when every send was at a game-off gym', () => {
    const result = {
      sends: 2,
      xp: 0,
      state: 'saved',
      outcome: {
        status: 'synced',
        accepted: [
          { climbId: 'a', counts: false, reason: 'game_off' },
          { climbId: 'b', counts: false, reason: 'game_off' },
        ],
        rejected: [],
      },
    } as unknown as LogResult;
    expect(notices(result)).toEqual([]);
  });

  it('gives each reason a send took no territory a short form for the dock', () => {
    const result = (reason: string) =>
      ({ sends: 1, xp: 0, state: 'saved', outcome: { status: 'synced', accepted: [{ clientId: 'x', reason }], rejected: [] } }) as unknown as LogResult;
    expect(notices(result('unverified'))[0]?.short).toBe('No territory · location not confirmed');
    expect(notices(result('stale'))[0]?.short).toBe('No territory · earlier day');
    expect(notices(result('outside_hours'))[0]?.short).toBe('No territory · gym closed');
    expect(notices(result('held'))[0]?.short).toBe('Territory in 24 h');
    expect(notices(result('unverified'))[0]?.text).toContain('Unverified location. Saved, but no territory');
  });
});
