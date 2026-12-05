import { describe, expect, it } from 'vitest';
import { isoProject } from '@vekt/geometry';
import type { GymWall } from '@vekt/shared';
import { project } from './geometry';
import type { Pt } from './model';
import { placeWall } from './viewWalls';

// Two climbs' Plastic spots, both well off the wall's outline and off its rib (as on Silver Street's Zone 2 and Arch).
const spots: Pt[] = [
  [140, 160],
  [60, 120],
];
const H = 40;
const wall: GymWall = {
  id: 'w',
  name: 'Zone 2',
  regionId: null,
  polyline: [[100, 100], [120, 100], [120, 110], [100, 110]],
  labelAt: null,
  // The server encodes each pin at half height (routes/gym.ts).
  iso: { footprint: '', face: '', cap: '', pins: spots.map(([x, y]) => isoProject([x, y, H / 2])), labelAnchor: isoProject([110, 105, H]), bbox: [0, 0, 0, 0] },
  prism: { height: H, faces: [], cap: '', footprint: '', depth: 0 },
  zone: null,
  parts: [{ kind: 'rib', line: [[100, 100], [120, 110]] }],
  setId: 's',
  setStatus: 'turf',
  setStartedAt: 0,
  freshProgress: 0,
  freshTarget: null,
};

describe('placeWall pins', () => {
  for (const angle of [Math.PI / 4, Math.PI / 4 + 1.1, -2]) {
    it(`keeps every climb at its Plastic spot, unsnapped, on the floor (angle ${angle.toFixed(2)})`, () => {
      const view = { angle };
      const at = project(view);
      const pins = placeWall(wall, view).wall.iso.pins;
      spots.forEach(([x, y], i) => {
        const [sx, sy] = at(x, y, 0);
        expect(pins[i]![0]).toBeCloseTo(sx, 1);
        expect(pins[i]![1]).toBeCloseTo(sy, 1);
      });
    });
  }
});
