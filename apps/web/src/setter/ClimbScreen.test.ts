import { describe, expect, it } from 'vitest';
import { leaveAsks } from './ClimbScreen';

describe('leaving the setter climb page with changes not saved (D16)', () => {
  const page = '/setter/sst/climb/c1';
  it('asks before going to another page', () => {
    expect(leaveAsks(true, false, page, '/setter/sst/wall/w1')).toBe(true);
  });
  it('never asks with nothing changed, after a save, or for a move within the page', () => {
    expect(leaveAsks(false, false, page, '/setter/sst/wall/w1')).toBe(false);
    expect(leaveAsks(true, true, page, '/setter/sst/wall/w1')).toBe(false);
    expect(leaveAsks(true, false, page, page)).toBe(false);
  });
});
