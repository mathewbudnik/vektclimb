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

import { heldSummary, wallsHeldBy } from './copy';

describe('held list counts', () => {
  const held = [
    { wall: 'Arch', tier: 'BASE', by: 'Mat' },
    { wall: 'Arch', tier: 'CORE', by: 'Mat' },
    { wall: 'Zone 4', tier: 'CORE', by: 'Ada' },
  ];
  it('counts a wall held in two tiers once', () => {
    expect(heldSummary(held)).toEqual({ walls: 2, tiers: 2 });
    expect(heldSummary([])).toEqual({ walls: 0, tiers: 0 });
  });
  it('counts each member\'s distinct walls', () => {
    expect(wallsHeldBy(held, 'Mat')).toBe(1);
    expect(wallsHeldBy(held, 'Ada')).toBe(1);
    expect(wallsHeldBy(held, 'Cy')).toBe(0);
  });
});
