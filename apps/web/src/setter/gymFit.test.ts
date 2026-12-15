import { describe, expect, it } from 'vitest';
import type { SetterFloor } from '@vekt/shared';
import { wallLabel } from './api';
import { floorLayout } from './GymFloorMap';
import { FIT_MARGIN, fitBox, inset, labelBox, openingView, placeLabels, shortName, viewOfBox, type Box, type Label } from './gymFit';
import sstFloor from './sstFloor.fixture.json';

// Silver Street's real floor (walls, label spots, set dates; no climbs), as the local worker served it on 2026-12-08.
const floor = sstFloor as unknown as SetterFloor;
const { geom, labels } = floorLayout(floor, (name) => wallLabel('sst', name));

const overlap = (a: Box, b: Box) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3];
const inside = (b: Box, view: Box, pad: number) => b[0] >= view[0] + pad && b[1] >= view[1] + pad && b[0] + b[2] <= view[0] + view[2] - pad && b[1] + b[3] <= view[1] + view[3] - pad;
const byId = new Map(labels.map((l) => [l.id, l]));

// The map area on a 390 px phone, a 430 px phone, a small phone with a wall picked, and a laptop.
const SIZES = [
  { w: 390, h: 726 },
  { w: 430, h: 814 },
  { w: 320, h: 360 },
  { w: 1024, h: 680 },
];

describe('fitBox', () => {
  it.each(SIZES)('opens with the whole gym and every label inside a $w by $h map area', (size) => {
    const view = fitBox(geom, labels, size);
    const u = view[2] / size.w;
    // The view has the area's shape, so a plan unit is the same number of pixels both ways.
    expect(view[3] / size.h).toBeCloseTo(u, 6);
    const pad = (FIT_MARGIN - 0.01) * u;
    expect(inside(geom, view, pad)).toBe(true);
    for (const l of labels) expect(inside(labelBox(l.at, l.chars, l.most, u), view, pad), wallLabel('sst', floor.walls.find((w) => w.id === l.id)!.name)).toBe(true);
  });

  it('uses the room: the gym with its labels reaches the margin on one side', () => {
    const size = { w: 390, h: 726 };
    const view = fitBox(geom, labels, size);
    const u = view[2] / size.w;
    const boxes = [geom, ...labels.map((l) => labelBox(l.at, l.chars, l.most, u))];
    const left = Math.min(...boxes.map((b) => b[0]));
    const right = Math.max(...boxes.map((b) => b[0] + b[2]));
    expect((right - left) / u).toBeGreaterThan((size.w - 2 * FIT_MARGIN) * 0.97);
  });
});

describe('openingView', () => {
  const shownIn = (size: { w: number; h: number }) => {
    const view = openingView(geom, labels, size);
    const u = view[2] / size.w;
    const placed = placeLabels(labels, u, [], inset(view, size.w));
    // A label shown by its number alone is as wide as the number.
    return { view, u, placed, boxes: placed.map((p) => labelBox(p.at, p.short ? byId.get(p.id)!.short! : byId.get(p.id)!.chars, p.lines, u)) };
  };

  it.each(SIZES)('the gym and every label shown sit inside a $w by $h map area, and no label covers another', (size) => {
    const { view, u, boxes } = shownIn(size);
    expect(view[3] / size.h).toBeCloseTo(u, 6);
    const pad = (FIT_MARGIN - 0.01) * u;
    expect(inside(geom, view, pad)).toBe(true);
    for (const b of boxes) expect(inside(b, view, pad)).toBe(true);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(overlap(boxes[i]!, boxes[j]!), `${i} over ${j}`).toBe(false);
  });

  it('keeps no room at an edge for a label that isn’t shown', () => {
    const size = { w: 390, h: 726 };
    const { u, boxes } = shownIn(size);
    const all = [geom, ...boxes];
    const wide = (Math.max(...all.map((b) => b[0] + b[2])) - Math.min(...all.map((b) => b[0]))) / u;
    expect(wide).toBeGreaterThan((size.w - 2 * FIT_MARGIN) * 0.95);
  });

  it('names most walls on a 390 px phone, losing date and age lines before a name', () => {
    const { placed } = shownIn({ w: 390, h: 726 });
    const full = placed.filter((p) => !p.short);
    // 11 of the 25 were named before the names went first.
    expect(full.length).toBeGreaterThanOrEqual(16);
    // The walls at the left edge, whose labels the screen used to cut, keep their names.
    const named = new Set(full.map((p) => wallLabel('sst', floor.walls.find((w) => w.id === p.id)!.name)));
    expect(named.has('Comp Wall 17') && named.has('Comp Wall 18')).toBe(true);
    expect(placed.some((p) => p.lines < byId.get(p.id)!.most)).toBe(true);
  });
});

describe('shortName', () => {
  it('is the number of a numbered wall, else the last word, and nothing for a one-word name', () => {
    expect(shortName('Hummingbird 11')).toBe('11');
    expect(shortName('Comp Wall 17')).toBe('17');
    expect(shortName('Pearl Portside')).toBe('Portside');
    expect(shortName('Wave')).toBe('');
  });
});

describe('placeLabels', () => {
  it('names every wall with all its lines when there is room', () => {
    const placed = placeLabels(labels, 0.2);
    expect(placed).toHaveLength(labels.length);
    for (const p of placed) expect(p.lines).toBe(byId.get(p.id)!.most);
  });

  const at = (id: string, x: number, y: number, extra: Partial<Label> = {}): Label => ({ id, at: [x, y], chars: 10, most: 3, ...extra });

  it('drops the age line, then the date, of the later label', () => {
    // 76 px wide name; three lines are 39 px tall, two 28, one 17.
    expect(placeLabels([at('a', 0, 0), at('b', 0, 35)], 1).map((p) => p.lines)).toEqual([3, 2]);
    expect(placeLabels([at('a', 0, 0), at('b', 0, 22)], 1).map((p) => p.lines)).toEqual([3, 1]);
  });

  it('moves a name that still doesn’t fit, and leaves it off only when nowhere near is free', () => {
    const moved = placeLabels([at('a', 0, 0), at('b', 0, 5)], 1);
    expect(moved[1]).toMatchObject({ id: 'b', lines: 1 });
    expect(moved[1]!.at).not.toEqual([0, 5]);
    const wall: Box = [-200, -200, 400, 400];
    expect(placeLabels([at('b', 0, 5)], 1, [wall])).toEqual([]);
  });

  it('shows a wall’s number alone, at its spot, where its name has no room anywhere near', () => {
    // Two blocks leave a 26 px gap at the wall's spot: room for "11" (20 px), none for a 10-letter name (76 px).
    const sides: Box[] = [
      [-100, -100, 85, 200],
      [15, -100, 85, 200],
    ];
    expect(placeLabels([at('b', 0, 0, { short: 2 })], 1, sides)).toEqual([{ id: 'b', at: [0, 0], lines: 1, short: true }]);
    // Without a short name it is left off, as before.
    expect(placeLabels([at('b', 0, 0)], 1, sides)).toEqual([]);
    // A name that fits is never cut short.
    expect(placeLabels([at('b', 0, 0, { short: 2 })], 1)).toEqual([{ id: 'b', at: [0, 0], lines: 3 }]);
  });

  it('leaves off a label the view would cut', () => {
    expect(placeLabels([at('edge', 0, 0)], 1, [], [0, -100, 200, 200])).toEqual([]);
    expect(placeLabels([at('edge', 50, 0)], 1, [], [0, -100, 200, 200])).toHaveLength(1);
  });

  it('keeps a fixed label whole where it is, whatever it covers', () => {
    const taken: Box = [-50, -50, 100, 100];
    expect(placeLabels([at('picked', 0, 0, { fixed: true })], 1, [taken])).toEqual([{ id: 'picked', at: [0, 0], lines: 3 }]);
  });
});

describe('viewOfBox', () => {
  it('fills the short side and centres the box on the other', () => {
    const v = viewOfBox([10, 20, 100, 50], { w: 400, h: 400 });
    expect(v.k).toBe(4);
    // The box's centre (60, 45) lands on the middle of the area.
    expect(v.x + 60 * v.k).toBe(200);
    expect(v.y + 45 * v.k).toBe(200);
  });

  it('keeps the whole box inside a tall area', () => {
    const v = viewOfBox([-30, 0, 200, 100], { w: 390, h: 700 });
    expect(v.x + -30 * v.k).toBeCloseTo(0);
    expect(v.x + 170 * v.k).toBeCloseTo(390);
    expect(v.y).toBeGreaterThan(0);
  });
});
