import { describe, expect, it } from 'vitest';
import { GymPayloadSchema, GymWallSchema, LeagueBoardSchema, MeSchema } from './api';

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

describe('league', () => {
  const grade = { consistent: 6, hardest: 7 };
  const me = { id: 'u1', displayName: 'Mat', birthYear: 1990, profileComplete: true, tier: { tier: 'PRIME', provisional: false }, kaya: { linked: false }, crewId: null };
  it('parses a league board and a me with grade', () => {
    const board = {
      gym: 'sst', week: 'this', floor: 2, floors: ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Spectre', 'Jade', 'Terranova', 'Alphane'], up: 10, down: 7, endsAt: 1,
      rows: [
        { rank: 1, userId: 'u2', displayName: 'Sam', grade, sends: 4, veks: 40, result: null },
        { rank: 2, userId: 'u1', displayName: 'Mat', grade: { consistent: null, hardest: null }, sends: 1, veks: 10, result: null },
      ],
      me: { floor: 2, maxFloor: 2, rank: 2 }, lastResult: null,
    };
    expect(LeagueBoardSchema.safeParse(board).success).toBe(true);
    expect(MeSchema.safeParse({ ...me, grade }).success).toBe(true);
    expect(MeSchema.safeParse(me).success).toBe(false);
  });

  it('a me without push gets the default switches and no devices', () => {
    expect(MeSchema.parse({ ...me, grade }).push).toEqual({ wallTaken: true, newSet: true, league: true, crewSend: false, quiet: true, devices: 0 });
  });
});
