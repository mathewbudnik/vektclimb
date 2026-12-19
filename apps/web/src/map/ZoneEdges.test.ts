import { describe, expect, it } from 'vitest';
import { OUT, alongLines, halfSize, placeCounts, polyHitsBox } from './countPlacement';
import { labelText, labelled, withClimbs } from './ZoneEdges';
import type { Box, Pt } from './model';

const z = (wallId: string, count: number) => ({ e: { wallId, count } });

describe('zone counts', () => {
  it('drops zones with no climbs and keeps the payload order', () => {
    const order = withClimbs([z('b', 3), z('a', 3), z('c', 9), z('d', 0)]).map((x) => x.e.wallId);
    expect(order).toEqual(['b', 'a', 'c']);
  });

  it('labels a zone being reset from the opening view, first, and the counts only once they are on', () => {
    const zones = [z('b', 3), z('r', 0), z('c', 9)];
    expect(labelled(zones, new Set(['r']), false).map((x) => x.e.wallId)).toEqual(['r']);
    expect(labelled(zones, new Set(['r']), true).map((x) => x.e.wallId)).toEqual(['r', 'b', 'c']);
  });

  it('a zone being set says so from the opening view, with its climbs once the counts are on', () => {
    const e = { count: 12, wallId: 's' };
    const [reset, set] = [new Set<string>(['r']), new Set<string>(['s'])];
    expect(labelText(e, reset, set, false)).toEqual(['Being set']);
    expect(labelText(e, reset, set, true)).toEqual(['12 climbs', 'Being set']);
    expect(labelText({ ...e, wallId: 'b' }, reset, set, true)).toEqual(['12 climbs']);
    expect(labelText({ count: 0, wallId: 'r' }, reset, set, true)).toEqual(['Being reset']);
  });
});

const zone = (id: string, line: Pt[], text = '12') => ({ id, text, lines: [line] });
const boxAt = (c: Pt, text: string): Box => {
  const [hw, hh] = halfSize(text);
  return [c[0] - hw, c[1] - hh, c[0] + hw, c[1] + hh];
};
/** A wall top: a strip 5 px thick under the edge from (x0, y) to (x1, y). */
const strip = (x0: number, x1: number, y: number): Pt[] => [[x0, y], [x1, y], [x1, y + 5], [x0, y + 5]];

describe('count placement', () => {
  it('a label of two lines takes their height; one that has to be seen looks further out', () => {
    expect(halfSize('12 climbs', 2)).toEqual([halfSize('12 climbs')[0], 15]);
    const line: Pt[] = [[0, 100], [100, 100]];
    // Names fill everything near the edge, above and below.
    const near: Box[] = [[-50, 70, 150, 99], [-50, 101, 150, 103]];
    expect(placeCounts([zone('a', line, 'Being set')], [], near).size).toBe(0);
    expect(placeCounts([{ ...zone('a', line, 'Being set'), seek: true }], [], near).get('a')![1]).toBeGreaterThan(103);
  });

  it('sets a count OUT px from the edge, outward, on a flat wall and on a steep one', () => {
    // A flat edge with its band below it: the count goes above, OUT px clear of the edge.
    const flat = placeCounts([zone('a', [[0, 100], [100, 100]])], [strip(0, 100, 100)], []);
    const b = boxAt(flat.get('a')!, '12');
    expect(100 - b[3]).toBeCloseTo(OUT, 5);
    // A vertical edge with its band to the right of it: the count goes to the left, OUT px clear.
    const steep = placeCounts([zone('a', [[100, 0], [100, 100]])], [[[100, 0], [105, 0], [105, 100], [100, 100]]], []);
    const s = boxAt(steep.get('a')!, '12');
    expect(100 - s[2]).toBeCloseTo(OUT, 5);
  });

  it('keeps clear of other walls tops, other counts and names, or is left out', () => {
    const line: Pt[] = [[0, 100], [100, 100]];
    const above = placeCounts([zone('a', line)], [strip(0, 100, 100)], []).get('a')!;
    // Something already where the count would go: it moves along the edge or out, and never touches it.
    const name: Box = [above[0] - 20, above[1] - 12, above[0] + 20, above[1] + 12];
    const moved = placeCounts([zone('a', line)], [strip(0, 100, 100)], [name]).get('a')!;
    const mb = boxAt(moved, '12');
    expect(mb[2] < name[0] || mb[0] > name[2] || mb[3] < name[1] || mb[1] > name[3]).toBe(true);
    // A second zone on the same edge cannot sit on the first.
    const two = placeCounts([zone('a', line), zone('b', line)], [strip(0, 100, 100)], []);
    const [a, b] = [boxAt(two.get('a')!, '12'), boxAt(two.get('b')!, '12')];
    expect(a[2] < b[0] || b[2] < a[0] || a[3] < b[1] || b[3] < a[1]).toBe(true);
    // Walled in on every side: no count.
    const wall: Box = [-50, 0, 150, 200];
    expect(placeCounts([zone('a', line)], [], [wall]).size).toBe(0);
  });

  it("never sits on another section's wall: it moves along its own edge, or is left out; its own wall is fine", () => {
    const line: Pt[] = [[0, 100], [100, 100]];
    const top = [strip(0, 100, 100)];
    const free = placeCounts([zone('a', line)], top, []).get('a')!;
    // Another wall's side face standing over the whole edge (Pearl's count under Arch's front, glass-all all/01-rest.jpg):
    // the count goes to the other side of its top, clear of that wall; with other walls on both sides it is left out.
    const face: Pt[] = [[-50, 40], [150, 40], [150, 99], [-50, 99]];
    const other = placeCounts([zone('a', line)], top, [], undefined, [{ id: 'b', pts: face }]).get('a')!;
    expect(polyHitsBox(face, boxAt(other, '12'), 0)).toBe(false);
    expect(other[1]).toBeGreaterThan(105);
    const below: Pt[] = [[-50, 106], [150, 106], [150, 160], [-50, 160]];
    expect(placeCounts([zone('a', line)], top, [], undefined, [{ id: 'b', pts: face }, { id: 'c', pts: below }]).size).toBe(0);
    // The same face as the zone's own wall: the count stays where it was.
    expect(placeCounts([zone('a', line)], top, [], undefined, [{ id: 'a', pts: face }]).get('a')).toEqual(free);
    // Another wall over the middle only: the count moves along the edge, clear of it.
    const middle: Pt[] = [[30, 40], [70, 40], [70, 99], [30, 99]];
    const moved = placeCounts([zone('a', line)], top, [], undefined, [{ id: 'b', pts: middle }]).get('a')!;
    expect(polyHitsBox(middle, boxAt(moved, '12'), 0)).toBe(false);
    expect(100 - boxAt(moved, '12')[3]).toBeCloseTo(OUT, 5);
  });

  it("sits on the side of its Plastic floor zone, where a climber stands, or is left out (owner 2026-12-15: Comp Wall's counts behind the wall)", () => {
    const line: Pt[] = [[0, 100], [100, 100]];
    // The floor zone below the edge: the count goes below, though it would rather go up the screen.
    const fill: Pt[] = [[0, 100], [100, 100], [100, 130], [0, 130]];
    const under = placeCounts([{ ...zone('a', line), fill }], [], []).get('a')!;
    expect(boxAt(under, '12')[1] - 100).toBeCloseTo(OUT, 5);
    // The floor side blocked by another wall: no count, rather than one on the wrong side.
    const face: Pt[] = [[-50, 101], [150, 101], [150, 160], [-50, 160]];
    expect(placeCounts([{ ...zone('a', line), fill }], [], [], undefined, [{ id: 'b', pts: face }]).size).toBe(0);
    // No floor zone (Plastic draws none for the wall): either side, as before.
    expect(placeCounts([zone('a', line)], [], []).get('a')![1]).toBeLessThan(100);
    // A floor zone under the wall's own top (Pearl): that says nothing about the side, so the count still finds a place.
    const top: Pt[] = [[0, 100], [100, 100], [100, 140], [0, 140]];
    expect(placeCounts([{ ...zone('a', line), fill: top }], [top], []).get('a')![1]).toBeLessThan(100);
    // A floor zone along part of the edge: the count moves toward it.
    const part: Pt[] = [[70, 100], [100, 100], [100, 130], [70, 130]];
    expect(placeCounts([{ ...zone('a', line), fill: part }], [], []).get('a')![0]).toBeGreaterThan(60);
  });

  it('keeps well clear of a wall name, so the two do not read as one', () => {
    const line: Pt[] = [[0, 100], [100, 100]];
    const free = placeCounts([zone('a', line)], [], []).get('a')!;
    const name: Box = [free[0] + 20, free[1] - 8, free[0] + 60, free[1] + 8];
    const b = boxAt(placeCounts([zone('a', line)], [], [name]).get('a')!, '12');
    expect(Math.max(name[0] - b[2], b[0] - name[2], name[1] - b[3], b[1] - name[3])).toBeGreaterThanOrEqual(12);
  });

  it('walks along a polyline and reports its direction', () => {
    const p = alongLines([[[0, 0], [10, 0], [10, 10]]], 18)!;
    expect(p.at).toEqual([10, 8]);
    expect(p.dir[1]).toBeCloseTo(1, 5);
    expect(alongLines([[[0, 0], [10, 0]]], 99)).toBeNull();
  });

  it('knows when a polygon touches a box', () => {
    const tri: Pt[] = [[0, 0], [10, 0], [0, 10]];
    expect(polyHitsBox(tri, [2, 2, 4, 4], 0)).toBe(true);
    expect(polyHitsBox(tri, [20, 20, 30, 30], 0)).toBe(false);
    expect(polyHitsBox(tri, [11, 0, 15, 4], 0)).toBe(false);
    expect(polyHitsBox(tri, [11, 0, 15, 4], 2)).toBe(true);
    // A polygon that crosses a box without a vertex inside it.
    expect(polyHitsBox([[-10, 4], [20, 4], [20, 6], [-10, 6]], [0, 0, 10, 10], 0)).toBe(true);
  });
});
