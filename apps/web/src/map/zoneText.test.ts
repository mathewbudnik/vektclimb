import { describe, expect, it } from 'vitest';
import { RESET, climbsText, zoneName } from './zoneText';

describe('zone label text', () => {
  it('gives a count its unit, so it never reads as a zone number', () => {
    expect(climbsText(12)).toBe('12 climbs');
    expect(climbsText(1)).toBe('1 climb');
  });

  it('names a zone close in with its climbs, or says it is being reset', () => {
    expect(zoneName('Comp Wall 13', 8, false)).toBe('Comp Wall 13 · 8 climbs');
    expect(zoneName('Arch 1', 1, false)).toBe('Arch 1 · 1 climb');
    expect(zoneName('Hummingbird 11', 0, true)).toBe('Hummingbird 11 · Being reset');
    expect(RESET).toBe('Being reset');
  });

  it('a zone planned for today keeps its climbs beside "Being set"; a bare one only says it is being reset', () => {
    expect(zoneName('Hummingbird 7', 8, false, true)).toBe('Hummingbird 7 · 8 climbs · Being set');
    expect(zoneName('Hummingbird 7', 0, true, true)).toBe('Hummingbird 7 · Being reset');
  });
});
