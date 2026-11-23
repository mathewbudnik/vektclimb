import { describe, expect, it } from 'vitest';
import { GymWallSchema } from './api';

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
