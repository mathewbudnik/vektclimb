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
});
