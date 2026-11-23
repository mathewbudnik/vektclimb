import { describe, expect, it } from 'vitest';
import { openSeatsLine, wallCount } from './copy';

describe('wallCount', () => {
  it('counts with its unit', () => {
    expect(wallCount(3)).toBe('3 walls');
    expect(wallCount(1)).toBe('1 wall');
  });
  it('says so when there are none', () => {
    expect(wallCount(0)).toBe('No walls yet');
  });
});

describe('openSeatsLine', () => {
  it('is one line, singular when one is left', () => {
    expect(openSeatsLine(4)).toBe('4 open seats.');
    expect(openSeatsLine(1)).toBe('1 open seat.');
  });
  it('is null for a full crew', () => {
    expect(openSeatsLine(0)).toBeNull();
  });
});
