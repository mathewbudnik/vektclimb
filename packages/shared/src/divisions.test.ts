import { describe, expect, it } from 'vitest';
// Relative import: config.ts holds only data and a type import, so it loads without making shared depend on the engine package.
import { DEFAULT_LEAGUE } from '../../engine/src/config';
import { DIVISION_META, divisionMeta } from './divisions';

describe('DIVISION_META', () => {
  it('has the same names, in the same order, as the engine default league floors', () => {
    expect(DIVISION_META.map((d) => d.name)).toEqual(DEFAULT_LEAGUE.floors);
  });

  it('numbers its floors from 0 in order', () => {
    expect(DIVISION_META.map((d) => d.floor)).toEqual(DIVISION_META.map((_, i) => i));
  });

  it('gives every floor its own accent, none of them the "yours" indigo', () => {
    const accents = DIVISION_META.map((d) => d.accent.toUpperCase());
    expect(new Set(accents).size).toBe(accents.length);
    expect(accents).not.toContain('#6F00FF');
    expect(divisionMeta(8).gradient).toEqual(['#00E5FF', '#FF2BD6', '#FFC700']);
    expect(DIVISION_META.filter((d) => d.gradient).map((d) => d.id)).toEqual(['alphane']);
  });
});
