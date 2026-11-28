import { describe, expect, it } from 'vitest';
import { areaLabelWidth, placeAreaLabels } from './areaPlacement';
import { bountyBox } from './BountyMarkers';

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
