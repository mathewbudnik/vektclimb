import { describe, expect, it } from 'vitest';
import type { GymClimb } from '@vekt/shared';
import { holdGroups, placeTile, tileRoom, tileSize } from './tilePlacement';

const climb = (holdColor: string): GymClimb => ({ holdColor } as GymClimb);

describe('holdGroups', () => {
  it('groups by hold colour name, most first, ties by name', () => {
    const g = holdGroups([climb('#7f0f7e'), climb('#000000'), climb('#7f0f7e'), climb('#fd9827'), climb('#000000'), climb('#7f0f7e')]);
    expect(g.map((x) => [x.name, x.count])).toEqual([['Purple', 3], ['Black', 2], ['Orange', 1]]);
  });
  it('is empty for no climbs', () => {
    expect(holdGroups([])).toEqual([]);
  });
});

describe('placeTile', () => {
  const free: [number, number, number, number] = [0, 64, 800, 600];
  const size = tileSize(6);

  it('sits above the wall, centred, with the stem down to it', () => {
    const p = placeTile([300, 300, 400, 380], null, size, free);
    expect(p!.below).toBe(false);
    expect(p!.box[3]).toBeLessThan(300);
    expect((p!.box[0] + p!.box[2]) / 2).toBeCloseTo(350);
    expect(p!.stem[1]).toEqual([350, 300]);
  });

  it('clears the wall label when the label sits over the wall', () => {
    const p = placeTile([300, 300, 400, 380], [320, 270, 380, 290], size, free);
    expect(p!.box[3]).toBeLessThan(270);
  });

  it('goes below the wall when there is no room above', () => {
    const p = placeTile([300, 90, 400, 160], null, size, free);
    expect(p!.below).toBe(true);
    expect(p!.box[1]).toBeGreaterThan(160);
  });

  it('gives up when neither above nor below fits', () => {
    expect(placeTile([100, 80, 200, 130], null, size, [0, 64, 390, 200])).toBeNull();
  });

  it('stays inside the free area at the edges', () => {
    const p = placeTile([0, 400, 40, 450], null, size, free);
    expect(p!.box[0]).toBeGreaterThanOrEqual(8);
  });
});

describe('tileRoom', () => {
  it('keeps room on a tall free area and none on a short one', () => {
    expect(tileRoom(6, [0, 64, 800, 600])).toBeGreaterThan(0);
    expect(tileRoom(6, [0, 220, 390, 330])).toBe(0);
  });
  it('keeps room on a 390×844 phone once the map controls step aside, none on an SE-size one', () => {
    // The map between the gym name and the tab bar, with the sheet over its lower 62%.
    const phone = (mapH: number, w: number): [number, number, number, number] => [0, 64, w, mapH * 0.38];
    expect(tileRoom(2, phone(740, 390))).toBeGreaterThan(0);
    expect(tileRoom(6, phone(740, 390))).toBeGreaterThan(0);
    expect(tileRoom(2, phone(563, 375))).toBe(0);
  });
});
