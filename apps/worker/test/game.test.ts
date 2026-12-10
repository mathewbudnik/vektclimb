import { describe, expect, it } from 'vitest';
import { gameOn } from '../src/game';

describe('gameOn', () => {
  it('is on when the variable is unset or empty', () => {
    expect(gameOn({}, 'sst')).toBe(true);
    expect(gameOn({ GAME_OFF_GYMS: '' }, 'sst')).toBe(true);
  });
  it('is off for a listed gym, ignoring spaces and case', () => {
    expect(gameOn({ GAME_OFF_GYMS: ' SST , memorial' }, 'sst')).toBe(false);
    expect(gameOn({ GAME_OFF_GYMS: ' SST , memorial' }, 'memorial')).toBe(false);
    expect(gameOn({ GAME_OFF_GYMS: ' SST , memorial' }, 'katy')).toBe(true);
  });
  it('is off for every gym when the list has a star', () => {
    for (const slug of ['sst', 'memorial', 'KATY']) expect(gameOn({ GAME_OFF_GYMS: '*' }, slug)).toBe(false);
    expect(gameOn({ GAME_OFF_GYMS: ' * ' }, 'sst')).toBe(false);
    expect(gameOn({ GAME_OFF_GYMS: 'sst,*' }, 'memorial')).toBe(false);
  });
});
