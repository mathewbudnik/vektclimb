import { describe, expect, it } from 'vitest';
import { theIfNamed, displayName, namedWall, pieceName, plasticName, regionName, withThe } from './wallNames';

const SST_REGIONS: Record<string, string[]> = {
  'Comp Wall': [13, 14, 15, 16, 17, 18].map((n) => `Zone ${n}`),
  Geo: [19, 20, 21, 22].map((n) => `Zone ${n}`),
  Hummingbird: [6, 7, 8, 9, 10, 11, 12].map((n) => `Zone ${n}`),
  Pearl: ['Portside', 'Starboard'],
  Arch: ['Arch', 'Zone 1', 'Zone 2', 'Zone 3'],
  'Wave Wall': ['Zone 4', 'Zone 5'],
};

describe('wall names', () => {
  it('names every Silver Street piece once', () => {
    const raw = Object.values(SST_REGIONS).flat();
    expect(raw).toHaveLength(25);
    const shown = raw.map((r) => pieceName('sst', r));
    expect(new Set(shown).size).toBe(25);
    expect(shown.filter((s) => /^Zone /.test(s))).toEqual([]);
    expect(pieceName('sst', 'Zone 15')).toBe('Comp Wall 15');
    expect(pieceName('sst', 'Zone 2')).toBe('Arch 2');
    expect(pieceName('sst', 'Portside ')).toBe('Pearl Portside');
  });

  it('names each stored region as its wall', () => {
    for (const [wall, raw] of Object.entries(SST_REGIONS)) expect(regionName('sst', raw.join(' / '))).toBe(wall);
    expect(namedWall('sst', 'Zone 4 / Zone 6')).toBeNull();
    expect(displayName('sst', 'Zone 4 / Zone 5')).toBe('Wave Wall');
    expect(displayName('sst', 'Zone 4')).toBe('Wave Wall 4');
  });

  it('leaves other gyms and already shown names alone', () => {
    expect(pieceName('memorial', 'Zone 4')).toBe('Zone 4');
    expect(regionName('memorial', 'Left 10 / Right 10')).toBe('Left 10 / Right 10');
    expect(pieceName('sst', 'Comp Wall 15')).toBe('Comp Wall 15');
    expect(regionName('sst', 'Hummingbird')).toBe('Hummingbird');
    expect(pieceName('sst', 'Cave')).toBe('Cave');
  });

  it('says "the" where climbers do', () => {
    expect(withThe('Hummingbird')).toBe('the Hummingbird');
    expect(withThe('Arch', true)).toBe('The Arch');
    expect(withThe('Geo')).toBe('Geo');
    expect(withThe('Comp Wall 15')).toBe('Comp Wall 15');
    expect(withThe('Pearl Portside')).toBe('Pearl Portside');
    expect(withThe('Cave')).toBe('the Cave');
    expect(withThe('Zone 5')).toBe('Zone 5');
    expect(withThe('The Arch')).toBe('The Arch');
    expect(theIfNamed('Hummingbird')).toBe('the Hummingbird');
    expect(theIfNamed('Cave')).toBe('Cave');
    expect(theIfNamed('Comp Wall 15')).toBe('Comp Wall 15');
  });

  it('gives Plastic’s name back for map tags', () => {
    expect(plasticName('Pearl Portside')).toBe('Portside');
    expect(plasticName('Comp Wall 15')).toBe('Zone 15');
    expect(plasticName('Entryway')).toBe('Entryway');
  });
});
