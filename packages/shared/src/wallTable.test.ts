import { describe, expect, it } from 'vitest';
import { accentFor, familyOfStructure, familyOfZone, gymFamily, structureOfZone, WALL_ACCENTS } from './wallTable';
import { structureOf } from './wallNames';

// Silver Street's zones as the hard-coded table had them before the shared table (structure, then zones left to right).
const SST: Record<string, string[]> = {
  'Comp Wall': [13, 14, 15, 16, 17, 18].map((n) => `Zone ${n}`),
  Geo: [19, 20, 21, 22].map((n) => `Zone ${n}`),
  Hummingbird: [6, 7, 8, 9, 10, 11, 12].map((n) => `Zone ${n}`),
  Pearl: ['Portside', 'Starboard'],
  Arch: ['Arch', 'Zone 1', 'Zone 2', 'Zone 3'],
  'Wave Wall': ['Zone 4', 'Zone 5'],
};
const FAMILY = { 'Comp Wall': 'turquoise', Geo: 'turquoise', Arch: 'turquoise', Hummingbird: 'sky', 'Wave Wall': 'sky', Pearl: 'pearl' } as const;

describe('wall table', () => {
  it('puts every Silver Street zone in the same structure and place as before', () => {
    for (const [name, zones] of Object.entries(SST)) {
      zones.forEach((z, order) => {
        expect(structureOfZone('sst', z)).toEqual({ name, order });
        expect(structureOf('sst', z)).toEqual({ name, order });
        expect(structureOfZone('sst', ` ${z} `)).toEqual({ name, order });
      });
    }
  });

  it('gives each Silver Street structure and zone its colour family', () => {
    for (const [name, zones] of Object.entries(SST)) {
      expect(familyOfStructure('sst', name)).toBe(FAMILY[name as keyof typeof FAMILY]);
      for (const z of zones) expect(familyOfZone('sst', z)).toBe(FAMILY[name as keyof typeof FAMILY]);
    }
  });

  it('falls back for unknown zones, structures and gyms', () => {
    expect(structureOfZone('sst', 'Zone 99')).toBeNull();
    expect(structureOf('sst', 'Zone 99')).toEqual({ name: 'Zone 99', order: 0 });
    expect(familyOfStructure('sst', 'Cave')).toBeNull();
    expect(familyOfZone('sst', 'Zone 99')).toBeNull();
    expect(familyOfZone('memorial', 'Zone 4')).toBeNull();
    expect(familyOfStructure('memorial', 'Arch')).toBeNull();
    expect(structureOfZone('nowhere' as never, 'Zone 4')).toBeNull();
    expect(familyOfZone('nowhere' as never, 'Zone 4')).toBeNull();
  });

  it("holds Katy's families as data: walls maroon, no structures yet", () => {
    expect(familyOfZone('katy', 'Anything')).toBe('maroon');
    expect(familyOfStructure('katy', 'Anything')).toBeNull();
  });

  it("gives each gym one family: the one most of its walls share, else its default, else none", () => {
    expect(gymFamily('sst')).toBe('turquoise'); // Comp Wall, Geo, Arch over Hummingbird and Wave Wall
    expect(gymFamily('katy')).toBe('maroon');
    expect(gymFamily('memorial')).toBeNull();
    expect(gymFamily('nowhere' as never)).toBeNull();
  });

  it('gives accents by strength, medium by default', () => {
    expect(accentFor('turquoise')).toBe('#79C1B4');
    expect(accentFor('sky', 'medium')).toBe('#7FBAD9');
    expect(accentFor('pearl', 'medium')).toBe('#DBD7D2');
    expect(accentFor('turquoise', 'soft')).toBe('#80A8A0');
    expect(accentFor('sky', 'top')).toBe('#5D8DA7');
    for (const f of Object.values(WALL_ACCENTS)) for (const hex of Object.values(f)) expect(hex).toMatch(/^#[0-9A-F]{6}$/);
  });
});
