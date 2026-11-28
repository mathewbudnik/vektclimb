import { describe, expect, it } from 'vitest';
import { initials, markerName } from './areaMarker';

describe('markerName', () => {
  it('keeps the first wall of a mixed area, with no "and N more"', () => {
    expect(markerName('Arch / Zone 1 / Zone 2 / Zone 3')).toBe('Arch');
    expect(markerName('Portside / Starboard')).toBe('Portside');
  });
  it('keeps zone ranges and set names', () => {
    expect(markerName('Zone 6 / Zone 7 / Zone 8')).toBe('Zones 6–8');
    expect(markerName('Middle island')).toBe('Middle island');
  });
});

describe('initials', () => {
  it('one letter for one word, two for a longer name', () => {
    expect(initials('Lou')).toBe('L');
    expect(initials('Low Tide')).toBe('LT');
    expect(initials('ada climber')).toBe('AC');
    expect(initials('  ')).toBe('?');
  });
});
