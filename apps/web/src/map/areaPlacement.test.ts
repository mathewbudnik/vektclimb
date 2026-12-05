import { readFileSync } from 'node:fs';
import type { GymPayload } from '@vekt/shared';
import { describe, expect, it } from 'vitest';
import { areaLabelWidth, inPolygon, placeAreaLabels } from './areaPlacement';
import { bountyBox } from './BountyMarkers';
import { openingAngle } from './camera';
import { labelBounds, project, viewsFor, worldAt } from './geometry';
import { toScreen, type Box, type Pt } from './model';
import { placeWall } from './viewWalls';

const bounds: [number, number, number, number] = [0, 0, 400, 400];
const cluster = (x0: number, y0: number, x1: number, y1: number) => [x0, y0, x1, y1] as [number, number, number, number];

describe('placeAreaLabels', () => {
  it('sits centred just above its cluster', () => {
    const [p] = placeAreaLabels([{ id: 'a', text: 'Middle island', cluster: cluster(100, 200, 300, 300) }], { bounds, taken: [] });
    expect(p!.box[3]).toBeLessThanOrEqual(200);
    expect(p!.box[3]).toBeGreaterThan(190);
    expect((p!.box[0] + p!.box[2]) / 2).toBeCloseTo(200);
  });
  it('steps aside for a wall tag, and never touches it', () => {
    const tag: [number, number, number, number] = [150, 180, 250, 200];
    const [p] = placeAreaLabels([{ id: 'a', text: 'Middle island', cluster: cluster(100, 200, 300, 300) }], { bounds, taken: [tag] });
    expect(p).toBeDefined();
    const b = p!.box;
    expect(b[0] < tag[2] && tag[0] < b[2] && b[1] < tag[3] && tag[1] < b[3]).toBe(false);
  });
  it('steps aside for a bounty badge on its spot', () => {
    const [free] = placeAreaLabels([{ id: 'a', text: 'Arch', cluster: cluster(100, 200, 200, 260), size: [60, 50] }], { bounds, taken: [] });
    const [cx, cy] = [(free!.box[0] + free!.box[2]) / 2, (free!.box[1] + free!.box[3]) / 2];
    const badge = bountyBox({ wallId: 'w', at: [cx, cy], hold: false, climb: true, sealed: false });
    const [p] = placeAreaLabels([{ id: 'a', text: 'Arch', cluster: cluster(100, 200, 200, 260), size: [60, 50] }], { bounds, taken: [badge] });
    expect(p).toBeDefined();
    const b = p!.box;
    expect(b[0] < badge[2] && badge[0] < b[2] && b[1] < badge[3] && badge[1] < b[3]).toBe(false);
  });
  it('is dropped when nothing is free, before it would sit on a tag', () => {
    const wall: [number, number, number, number] = [0, 120, 400, 200];
    expect(placeAreaLabels([{ id: 'a', text: 'Middle island', cluster: cluster(100, 200, 300, 300) }], { bounds, taken: [wall] })).toEqual([]);
  });
  it('is dropped at the edge of the map', () => {
    expect(placeAreaLabels([{ id: 'a', text: 'Middle island', cluster: cluster(100, 4, 300, 100) }], { bounds, taken: [] })).toEqual([]);
  });
  it('keeps two labels apart', () => {
    const ps = placeAreaLabels(
      [
        { id: 'a', text: 'Left side', cluster: cluster(100, 200, 200, 300) },
        { id: 'b', text: 'Right side', cluster: cluster(110, 200, 210, 300) },
      ],
      { bounds, taken: [] },
    );
    expect(ps.length).toBe(2);
    const [a, b] = ps.map((p) => p.box);
    expect(a![0] < b![2] && b![0] < a![2] && a![1] < b![3] && b![1] < a![3]).toBe(false);
  });
  it('measures text', () => {
    expect(areaLabelWidth('abcd', 10)).toBeCloseTo(24);
  });
  it('places a sized marker as one box above its cluster, or on the cluster when there is no air above', () => {
    const [m] = placeAreaLabels([{ id: 'a', text: 'Arch', cluster: [100, 200, 200, 260], size: [60, 50] }], { bounds: [0, 0, 400, 400], taken: [] });
    expect(m!.box).toEqual([120, 147, 180, 197]);
    const [low] = placeAreaLabels([{ id: 'a', text: 'Arch', cluster: [100, 20, 200, 120], size: [60, 50] }], { bounds: [0, 0, 400, 400], taken: [] });
    expect(low!.box).toEqual([120, 45, 180, 95]);
  });
  it('avoids neighbor wall faces above a cluster when sides/below are open', () => {
    const neighbor: [number, number, number, number] = [90, 130, 210, 198];
    const [m] = placeAreaLabels(
      [{ id: 'arch', text: 'Arch', cluster: [100, 200, 200, 260], size: [60, 50] }],
      { bounds: [0, 0, 400, 400], taken: [], avoidWalls: [neighbor], allowSidesAndBelow: true },
    );
    expect(m).toBeDefined();
    const b = m!.box;
    expect(b[0] < neighbor[2] && neighbor[0] < b[2] && b[1] < neighbor[3] && neighbor[1] < b[3]).toBe(false);
  });
});

describe('a section badge on its floor', () => {
  const gym = JSON.parse(readFileSync(new URL('../../e2e/fixtures/sst-gym.json', import.meta.url), 'utf8')) as GymPayload;
  const angle = openingAngle('sst');
  const at = project({ angle });
  const regions = [...new Set(gym.walls.map((w) => w.regionId).filter((r): r is string => r !== null))];
  const placed = gym.walls.map((w) => placeWall(w, { angle }));
  const faceBoxes = (regionId: string, own: boolean): Box[] =>
    placed
      .filter((p) => (p.wall.regionId === regionId) === own)
      .flatMap((p) => p.faces.filter((f) => !f.hidden && f.pts.length > 0).map((f) => [Math.min(...f.pts.map((q) => q[0])), Math.min(...f.pts.map((q) => q[1])), Math.max(...f.pts.map((q) => q[0])), Math.max(...f.pts.map((q) => q[1]))] as Box));
  const floorOf = (regionId: string): Pt[][] => gym.walls.filter((w) => w.regionId === regionId && w.zone).map((w) => w.zone!.map(([x, y]) => at(x, y)));
  const size: [number, number] = [70, 56];
  const ANCHOR_Y = 20;
  const items = regions.map((id) => {
    const floor = floorOf(id);
    const all = floor.flat();
    const cluster: Box = [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))];
    return { id, text: id, cluster, size, floor, anchorY: ANCHOR_Y, own: faceBoxes(id, true) };
  });
  const out = placeAreaLabels(items, { bounds: [-5000, -5000, 5000, 5000], taken: [], avoidWalls: regions.flatMap((r) => faceBoxes(r, true)), allowSidesAndBelow: true });
  const hits = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

  it('places every section of the SST floor', () => expect(out.map((p) => p.id).sort()).toEqual([...regions].sort()));
  it("puts the badge centre inside the section's own floor polygon", () => {
    for (const p of out) {
      const centre: Pt = [(p.box[0] + p.box[2]) / 2, p.box[1] + ANCHOR_Y];
      expect(floorOf(p.id).some((poly) => inPolygon(centre, poly)), p.id).toBe(true);
    }
  });
  it("never covers another section's walls", () => {
    for (const p of out) for (const other of faceBoxes(p.id, false)) expect(hits(p.box, other), p.id).toBe(false);
  });

  it('gives every section its badge on a 390 x 844 phone, never dropping one', () => {
    const size: [number, number] = [390, 736];
    const view = viewsFor(worldAt(gym.walls, { angle }), size, false, 0).open;
    const at2 = (x: number, y: number) => toScreen(view, at(x, y));
    const pw = gym.walls.map((w) => placeWall(w, { angle }));
    const boxOf = (f: { pts: Pt[] }): Box => {
      const q = f.pts.map((p) => toScreen(view, p));
      return [Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])), Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1]))];
    };
    const faces = (regionId: string, own: boolean): Box[] => pw.filter((p) => (p.wall.regionId === regionId) === own).flatMap((p) => p.faces.filter((f) => !f.hidden && f.pts.length > 0).map(boxOf));
    // The words under each badge, as the Crew Map prints them: the widest of name and line sets the box.
    const words: Record<string, [string, string]> = { 'sst-r4488': ['Arch', 'Low Tide holds, contested'], 'sst-r4503': ['Portside', 'Granite holds'], 'sst-r4490': ['Zones 4–5', 'Open'], 'sst-r4487': ['Zones 6–12', 'Granite holds'], 'sst-r4500': ['Zones 13–18', 'Low Tide holds'], 'sst-r4507': ['Zones 19–22', 'Dyno Club holds'] };
    const phone = regions.map((id) => {
      const [name, line] = words[id]!;
      const floor = gym.walls.filter((w) => w.regionId === id && w.zone).map((w) => w.zone!.map(([x, y]) => at2(x, y)));
      const all = floor.flat();
      const cluster: Box = [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))];
      return { id, text: id, cluster, size: [Math.ceil(Math.max(30, name.length * 7.2, line.length * 6.6) + 6), 68] as [number, number], floor, anchorY: 20, own: faces(id, true) };
    });
    const placedPhone = placeAreaLabels(phone, { bounds: labelBounds(size, false), taken: [], avoidWalls: regions.flatMap((r) => faces(r, true)), allowSidesAndBelow: true });
    expect(placedPhone.map((p) => p.id).sort()).toEqual([...regions].sort());
    // By shape, as the map places them: every section still gets a badge, each centred on its own floor.
    const shapes = (regionId: string, own: boolean): Pt[][] =>
      pw.filter((p) => (p.wall.regionId === regionId) === own).flatMap((p) => p.faces.filter((f) => !f.hidden && f.pts.length > 0).map((f) => f.pts.map((q) => toScreen(view, q))));
    const byShape = placeAreaLabels(
      phone.map((it) => ({ ...it, ownShapes: shapes(it.id, true) })),
      { bounds: labelBounds(size, false), taken: [], avoidWalls: regions.flatMap((r) => faces(r, true)), wallShapes: regions.flatMap((r) => shapes(r, true)), allowSidesAndBelow: true },
    );
    expect(byShape.map((p) => p.id).sort()).toEqual([...regions].sort());
    for (const p of byShape) {
      const centre: Pt = [(p.box[0] + p.box[2]) / 2, p.box[1] + 20 * p.scale];
      expect(phone.find((it) => it.id === p.id)!.floor.some((poly) => inPolygon(centre, poly)), p.id).toBe(true);
    }
  });
});

describe('Memorial City badges on a phone', () => {
  const gym = JSON.parse(readFileSync(new URL('../../e2e/fixtures/memorial-gym.json', import.meta.url), 'utf8')) as GymPayload;
  const angle = openingAngle('memorial');
  const at = project({ angle });
  const regions = [...new Set(gym.walls.map((w) => w.regionId).filter((r): r is string => r !== null))];
  const pads = gym.gym.pads!;

  // The map's own sizes at phone width: the pane seen on 2026-12-05 (305 x 830) and a 390 x 844 phone.
  for (const size of [[305, 830], [390, 736]] as [number, number][]) {
    it(`puts every badge on its own pad at ${size[0]} x ${size[1]}`, () => {
      const view = viewsFor(worldAt(gym.walls, { angle }), size, false, 0).open;
      const scr = (x: number, y: number) => toScreen(view, at(x, y));
      const pw = gym.walls.map((w) => placeWall(w, { angle }));
      const faces = (regionId: string, own: boolean): Pt[][] =>
        pw.filter((p) => (p.wall.regionId === regionId) === own).flatMap((p) => p.faces.filter((f) => !f.hidden && f.pts.length > 0).map((f) => f.pts.map((q) => toScreen(view, q))));
      const boxOf = (q: Pt[]): Box => [Math.min(...q.map((p) => p[0])), Math.min(...q.map((p) => p[1])), Math.max(...q.map((p) => p[0])), Math.max(...q.map((p) => p[1]))];
      const floorOf = (id: string): Pt[][] => [pads[id]!.outline.map(([x, y]) => scr(x, y))];
      const items = regions.map((id) => {
        const cluster = boxOf(faces(id, true).flat());
        return { id, text: id, cluster, size: [64, 68] as [number, number], floor: floorOf(id), anchorY: 20, own: faces(id, true).map(boxOf), ownShapes: faces(id, true) };
      });
      const out = placeAreaLabels(items, {
        bounds: labelBounds(size, false),
        taken: [],
        avoidWalls: regions.flatMap((r) => faces(r, true).map(boxOf)),
        wallShapes: regions.flatMap((r) => faces(r, true)),
        allowSidesAndBelow: true,
      });
      expect(out.map((p) => p.id).sort()).toEqual([...regions].sort());
      for (const p of out) {
        const centre: Pt = [(p.box[0] + p.box[2]) / 2, p.box[1] + 20 * p.scale];
        expect(inPolygon(centre, floorOf(p.id)[0]!), p.id).toBe(true);
      }
    });
  }
});
