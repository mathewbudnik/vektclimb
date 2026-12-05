import { describe, expect, it } from 'vitest';
import { OPEN_MASTERY, POWER_CLIMBER, SLAB_SPECIALIST } from './fixtures';
import { rungY, yawToFaceNode } from './geometry';
import { helixMetrics, PILLAR_IDS } from './model';
import { flatCamera, projectFrame, strandRuns, type FlatView } from './projection2d';

const baseView: FlatView = { yaw: 0, pitch: 0, panY: 0, depth: 'orbit', width: 390, height: 390, wireHeight: 1 };

describe('projection2d', () => {
  it('faces a node to the front', () => {
    const view: FlatView = {
      ...baseView,
      yaw: yawToFaceNode('terrain', 5),
      depth: 'inspect',
      height: 700,
      panY: rungY(5),
    };
    const frame = projectFrame(POWER_CLIMBER, view, flatCamera(view));
    const n = frame.nodes['terrain-overhang']!;
    expect(n.frontness).toBeGreaterThan(0.8);
    expect(Math.abs(n.x - 390 * 0.41)).toBeLessThan(2);
    // Just above the middle: the camera eases toward the ends of the grades instead of centring on them.
    expect(Math.abs(n.y - 350)).toBeLessThan(40);
  });

  it('orbit fits the whole helix', () => {
    const frame = projectFrame(POWER_CLIMBER, baseView, flatCamera(baseView));
    for (const n of Object.values(frame.nodes)) {
      expect(n.y).toBeGreaterThanOrEqual(20);
      expect(n.y).toBeLessThanOrEqual(322);
      expect(n.x).toBeGreaterThanOrEqual(195 - 110);
      expect(n.x).toBeLessThanOrEqual(195 + 110);
    }
  });

  it('day one shows the whole helix', () => {
    const view: FlatView = { ...baseView, wireHeight: helixMetrics(OPEN_MASTERY).wireHeight };
    const frame = projectFrame(OPEN_MASTERY, view, flatCamera(view));
    for (const n of OPEN_MASTERY.nodes) {
      const y = frame.nodes[n.id]!.y;
      if (n.rung === 0) expect(y).toBeGreaterThan(230);
      if (n.rung === 9) expect(y).toBeLessThan(100);
    }
  });

  it('strand runs cover the strand without gaps', () => {
    const steps = 140;
    const cam = flatCamera(baseView);
    const all = strandRuns(baseView, cam, 0, steps);
    expect(all.some((r) => r.solid)).toBe(false);
    for (const pillar of PILLAR_IDS) {
      const runs = all.filter((r) => r.pillar === pillar);
      const points = runs.reduce((sum, r) => sum + r.d.split('L').length, 0);
      expect(points).toBe(steps + 1 + (runs.length - 1));
      expect(runs.some((r) => r.front)).toBe(true);
      expect(runs.some((r) => !r.front)).toBe(true);
    }
  });

  it('reuses the out frame', () => {
    const cam = flatCamera(baseView);
    const f = projectFrame(POWER_CLIMBER, baseView, cam);
    expect(projectFrame(POWER_CLIMBER, baseView, cam, f)).toBe(f);
  });

  it('node depth lifts the picked style above the sheet', () => {
    const inspect: FlatView = { ...baseView, depth: 'inspect', height: 700, panY: 2 };
    const node: FlatView = { ...inspect, depth: 'node' };
    const a = flatCamera(inspect);
    const b = flatCamera(node);
    expect(b.cy - (2 - b.worldCy) * b.sy).toBeCloseTo(700 * 0.14);
    expect(b.sy).toBe(a.sy);
    expect(b.cy).toBe(350);
  });

  it('marks only the strand below solidHeight as solid', () => {
    const cam = flatCamera(baseView);
    const runs = strandRuns(baseView, cam, 0.5).filter((r) => r.pillar === 'terrain');
    expect(runs.some((r) => r.solid)).toBe(true);
    expect(runs.some((r) => !r.solid)).toBe(true);
    expect(runs[0]!.solid).toBe(true);
  });

  it('drops stale nodes when a frame is reused', () => {
    const cam = flatCamera(baseView);
    const f = projectFrame(POWER_CLIMBER, baseView, cam);
    projectFrame({ ...SLAB_SPECIALIST, nodes: SLAB_SPECIALIST.nodes.slice(0, 3) }, baseView, cam, f);
    expect(Object.keys(f.nodes)).toHaveLength(3);
  });

  it('fills rung ys that match each rung\'s nodes, reusing the array', () => {
    const view: FlatView = { ...baseView, depth: 'inspect', height: 700, panY: rungY(4) };
    const cam = flatCamera(view);
    const f = projectFrame(POWER_CLIMBER, view, cam);
    const ys = f.rungYs!;
    expect(ys).toHaveLength(10);
    for (const n of POWER_CLIMBER.nodes) expect(Math.abs(f.nodes[n.id]!.y - ys[n.rung]!)).toBeLessThan(1);
    expect(ys[5]!).toBeLessThan(ys[4]!);
    expect(projectFrame(POWER_CLIMBER, { ...view, panY: rungY(5) }, cam, f).rungYs).toBe(ys);
  });

  it('with pitch, rung ys follow the spotlit pillar, else the nearest style', () => {
    const view: FlatView = { ...baseView, yaw: yawToFaceNode('terrain', 5), pitch: 0.085, depth: 'inspect', height: 700, panY: rungY(5) };
    const cam = flatCamera(view);
    const spot = projectFrame(POWER_CLIMBER, { ...view, focusPillar: 'holds' }, cam);
    for (const n of POWER_CLIMBER.nodes.filter((x) => x.pillar === 'holds')) {
      expect(Math.abs(spot.nodes[n.id]!.y - spot.rungYs![n.rung]!)).toBeLessThan(0.01);
    }
    const all = projectFrame(POWER_CLIMBER, view, cam);
    expect(Math.abs(all.nodes['terrain-overhang']!.y - all.rungYs![5]!)).toBeLessThan(0.01);
  });
});
