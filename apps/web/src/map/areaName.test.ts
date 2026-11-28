import { describe, expect, it } from 'vitest';
import { areaName, sectionBase, sectionName } from './areaName';

describe('areaName', () => {
  it('keeps a name someone set', () => {
    expect(areaName('Middle island')).toBe('Middle island');
    expect(areaName('Back wall')).toBe('Back wall');
  });
  it('shows a single wall as it is', () => {
    expect(areaName('Arch')).toBe('Arch');
    expect(areaName('Zone 4')).toBe('Zone 4');
  });
  it('joins all-zone names into a range with an en dash', () => {
    expect(areaName('Zone 6 / Zone 7 / Zone 8')).toBe('Zones 6–8');
    expect(areaName('Zone 12 / Zone 6 / Zone 9')).toBe('Zones 6–12');
  });
  it('names the first wall and counts the rest in words', () => {
    expect(areaName('Arch / Zone 1 / Zone 2 / Zone 3')).toBe('Arch and three more');
    expect(areaName('Portside / Starboard')).toBe('Portside and one more');
  });
  it('switches to digits past twelve', () => {
    const many = ['Arch', ...Array.from({ length: 13 }, (_, i) => `Wall ${i}`)].join(' / ');
    expect(areaName(many)).toBe('Arch and 13 more');
  });
});

describe('sectionName', () => {
  it("areaName formats a region as 'Zones 6–12 section'", () => {
    expect(sectionName('Zone 12 / Zone 6 / Zone 9')).toBe('Zones 6–12 section');
    expect(sectionName('Portside')).toBe('Portside section');
  });
  it('a mixed group is named by its first wall', () => {
    expect(sectionBase('Arch / Zone 1 / Zone 2 / Zone 3')).toBe('Arch');
    expect(sectionName('Arch / Zone 1 / Zone 2 / Zone 3')).toBe('Arch section');
  });
});
