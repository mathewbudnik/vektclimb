import { describe, expect, it } from 'vitest';
import { GymPayloadSchema, GymWallSchema } from './api';

const wall = {
  id: 'w1',
  name: 'Zone 1',
  regionId: null,
  polyline: [[0, 0], [1, 1]],
  labelAt: null,
  iso: { footprint: '', face: '', cap: '', pins: [], labelAnchor: [0, 0], bbox: [0, 0, 0, 0] },
  prism: { height: 40, faces: [], cap: '', footprint: '', depth: 0 },
  setId: null,
  setStatus: 'stripped',
  setStartedAt: null,
  freshProgress: 0,
  freshTarget: null,
};

describe('GymWallSchema.zone', () => {
  it('defaults to null when absent', () => {
    expect(GymWallSchema.parse(wall).zone).toBeNull();
  });
  it('passes a polygon through unchanged', () => {
    const zone = [[0, 0], [10, 0], [10, 10]];
    expect(GymWallSchema.parse({ ...wall, zone }).zone).toEqual(zone);
  });
});

describe('old payloads', () => {
  it('an old payload without floorLines/parts parses with defaults', () => {
    const old = {
      gym: { slug: 'sst', name: 'SST', config: { tierBands: [], atTierPoints: 100 } },
      walls: [wall],
      climbs: [],
    };
    const p = GymPayloadSchema.parse(old);
    expect(p.gym.floorLines).toEqual([]);
    expect(p.walls[0]!.parts).toBeNull();
  });
  it('a config without atTierPoints parses to 100', () => {
    const p = GymPayloadSchema.parse({ gym: { slug: 'sst', name: 'SST', config: { tierBands: [] } }, walls: [], climbs: [] });
    expect(p.gym.config.atTierPoints).toBe(100);
  });
  it('passes floorLines and parts through', () => {
    const parts = [
      { kind: 'block', poly: [[0, 0], [1, 0], [1, 1]] },
      { kind: 'rib', line: [[0, 0], [2, 2]] },
    ];
    const floorLines = [[[0, 0], [5, 5]]];
    const p = GymPayloadSchema.parse({
      gym: { slug: 'sst', name: 'SST', floorLines, config: { tierBands: [], atTierPoints: 100 } },
      walls: [{ ...wall, parts }],
      climbs: [],
    });
    expect(p.gym.floorLines).toEqual(floorLines);
    expect(p.walls[0]!.parts).toEqual(parts);
  });
});
