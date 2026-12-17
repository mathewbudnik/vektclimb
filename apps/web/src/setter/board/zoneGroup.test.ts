import { describe, expect, it } from 'vitest';
import type { SetterClimb, SetterDay } from '@vekt/shared';
import { dropsOn, groupOf, stripZones, zoneLabel, zoneProgress } from './zoneGroup';

type DayWall = SetterDay['walls'][number];
const climb = (id: string, over: Partial<SetterClimb> = {}): SetterClimb => ({
  id, setId: 's', wallId: 'a', colorId: 'g', grade: 2, status: 1, setterIds: [], tags: [], risk: 0, intensity: 0, complexity: 0, notes: null, name: null,
  gem: false, benchmark: false, points: null, pin: null, dateSet: null, live: false, stripped: false, version: 1, claimedBy: null, stretch: null, pos: null, ...over,
});
const wall = (id: string, name: string, structure: string, wallOrder: number, climbs: SetterClimb[] | null, status: 'pending' | 'current' = 'pending'): DayWall => ({
  id, name, structure, wallOrder, stretchSize: 4, targets: null, stretches: [], set: climbs ? { id: `set-${id}`, status, climbs } : null, otherPending: null,
  live: [], ageDays: null, rotationWeeks: 6,
});
const placed = (n: number, of: number, over: Partial<SetterClimb> = {}) =>
  Array.from({ length: of }, (_, i) => climb(`c${i}`, i < n ? { stretch: Math.floor(i / 4), pos: i % 4, colorId: 'r', grade: 3, ...over } : {}));

// The owner's day (2026-12-16): Comp Wall 13, 14 and 15 together, and Hummingbird 7 elsewhere.
const DAY = [
  wall('h7', 'Hummingbird 7', 'Hummingbird', 1, placed(2, 8)),
  wall('c15', 'Comp Wall 15', 'Comp Wall', 2, placed(0, 12)),
  wall('c13', 'Comp Wall 13', 'Comp Wall', 0, placed(12, 12, { status: 5 })),
  wall('c14', 'Comp Wall 14', 'Comp Wall', 1, placed(9, 12)),
  wall('c16', 'Comp Wall 16', 'Comp Wall', 3, null), // not being set today
];

describe('a zone’s group', () => {
  it('is every zone of the day in the same structure, in wall order', () => {
    expect(groupOf(DAY, 'c14')).toEqual(['c13', 'c14', 'c15']);
    expect(groupOf(DAY, 'h7')).toEqual(['h7']);
  });

  it('leaves out a wall of the structure with nothing planned that day', () => {
    expect(groupOf(DAY, 'c13')).not.toContain('c16');
  });

  it('keeps a zone already published today in its group, so its neighbours still read beside it', () => {
    const day = [wall('a', 'Comp Wall 13', 'Comp Wall', 0, placed(4, 4, { status: 5 }), 'current'), wall('b', 'Comp Wall 14', 'Comp Wall', 1, placed(1, 4))];
    expect(groupOf(day, 'b')).toEqual(['a', 'b']);
  });

  it('is nothing for a wall that is not on the day', () => {
    expect(groupOf(DAY, 'c16')).toEqual([]);
    expect(groupOf(DAY, 'gone')).toEqual([]);
  });
});

describe('a zone’s progress', () => {
  it('counts the boulders placed on the wall of those planned', () => {
    expect(zoneProgress(DAY[3]!)).toEqual({ placed: 9, total: 12, ready: false, up: false });
  });

  it('is ready once every boulder is placed, graded, coloured and finished; up once published', () => {
    expect(zoneProgress(DAY[2]!).ready).toBe(true);
    expect(zoneProgress(wall('a', 'Comp Wall 13', 'Comp Wall', 0, placed(4, 4, { status: 5 }), 'current')).up).toBe(true);
  });

  it('leaves stripped boulders out', () => {
    expect(zoneProgress(wall('a', 'Comp Wall 13', 'Comp Wall', 0, [...placed(1, 2), climb('x', { stripped: true })])).total).toBe(2);
  });
});

describe('the zone switcher', () => {
  it('names a zone short: "Comp 14", "Hummingbird 7"', () => {
    expect(zoneLabel('Comp Wall 14')).toBe('Comp 14');
    expect(zoneLabel('Wave Wall 4')).toBe('Wave 4');
    expect(zoneLabel('Hummingbird 7')).toBe('Hummingbird 7');
    expect(zoneLabel('Pearl Portside')).toBe('Pearl Portside');
  });

  it('lists the day’s zones in the board’s order, each with how it stands', () => {
    const zones = stripZones(DAY, 'c14');
    expect(zones.map((z) => z.id)).toEqual(['h7', 'c15', 'c13', 'c14']);
    expect(zones.find((z) => z.id === 'c14')).toMatchObject({ label: 'Comp 14', detail: '9 of 12 placed', active: true });
    expect(zones.find((z) => z.id === 'c15')).toMatchObject({ label: 'Comp 15', active: false });
    // Every zone says how it stands, for its row in the wall chip's menu.
    expect(zones.every((z) => z.detail !== null)).toBe(true);
  });

  it('marks a zone ready to publish and a zone that is up', () => {
    expect(stripZones(DAY, null).find((z) => z.id === 'c13')?.state).toBe('ready');
    expect(stripZones([wall('a', 'Comp Wall 13', 'Comp Wall', 0, placed(4, 4, { status: 5 }), 'current')], 'a')[0]).toMatchObject({ state: 'up', detail: 'Up' });
    expect(stripZones(DAY, null).find((z) => z.id === 'c13')?.detail).toBe('Ready to publish');
  });
});

describe('a swap', () => {
  it('drops only on a boulder of the same zone: a set never spans two walls', () => {
    expect(dropsOn('c14|0|1', 'c14')).toBe(true);
    expect(dropsOn('c14|0|1', 'c13')).toBe(false);
    expect(dropsOn(null, 'c13')).toBe(false);
  });
});
