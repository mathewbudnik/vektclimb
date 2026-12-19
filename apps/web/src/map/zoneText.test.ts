import { describe, expect, it } from 'vitest';
import { RESET, climbsText, zoneDetail } from './zoneText';

describe('zone label text', () => {
  it('gives a count its unit, so it never reads as a zone number', () => {
    expect(climbsText(12)).toBe('12 climbs');
    expect(climbsText(1)).toBe('1 climb');
  });

  it('close in, says how many climbs a zone has, or that it is being reset', () => {
    expect(zoneDetail(8, false)).toBe('8 climbs');
    expect(zoneDetail(0, true)).toBe('Being reset');
    expect(RESET).toBe('Being reset');
  });

  it('a zone planned for today keeps its climbs beside "Being set"; a bare one only says it is being reset', () => {
    expect(zoneDetail(8, false, true)).toBe('8 climbs · Being set');
    expect(zoneDetail(0, true, true)).toBe('Being reset');
  });
});
