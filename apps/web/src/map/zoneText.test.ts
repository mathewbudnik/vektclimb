import { describe, expect, it } from 'vitest';
import { climbsText, pieceName } from './zoneText';

describe('zone label text', () => {
  it('gives a count its unit, so it never reads as a zone number', () => {
    expect(climbsText(12)).toBe('12 climbs');
    expect(climbsText(1)).toBe('1 climb');
  });

  it('names a zone close in with its climbs', () => {
    expect(pieceName('Comp Wall 13', 8)).toBe('Comp Wall 13 · 8 climbs');
    expect(pieceName('Arch 1', 1)).toBe('Arch 1 · 1 climb');
  });
});
