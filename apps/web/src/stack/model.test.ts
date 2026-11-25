import { describe, expect, it } from 'vitest';
import { zoneOf } from './model';

describe('zoneOf', () => {
  it('places a rank in the up, safe or down zone of its group', () => {
    expect(zoneOf(3, 30, 10, 7)).toBe('up');
    expect(zoneOf(10, 30, 10, 7)).toBe('up');
    expect(zoneOf(11, 30, 10, 7)).toBe('safe');
    expect(zoneOf(23, 30, 10, 7)).toBe('safe');
    expect(zoneOf(24, 30, 10, 7)).toBe('down');
    expect(zoneOf(1, 1, 0, 0)).toBe('safe');
  });
});
