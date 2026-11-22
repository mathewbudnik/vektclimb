import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildIsoWall, isoProject, regionsFromGeometry, type Pt } from '../src/index';

const num = (s: string) => (s.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

describe('isoProject', () => {
  it('projects axes', () => {
    expect(isoProject([0, 0, 0])).toEqual([0, 0]);
    const [x, y] = isoProject([1, 0, 0]);
    expect(x).toBeCloseTo(0.866, 3);
    expect(y).toBeCloseTo(0.5, 3);
    const [zx, zy] = isoProject([0, 0, 1]);
    expect(zx).toBeCloseTo(0);
    expect(zy).toBeCloseTo(-1);
  });
});

describe('buildIsoWall', () => {
  it('extrudes a straight line', () => {
    const pins: Pt[] = [[20, 10], [50, 12], [80, -8]];
    const w = buildIsoWall([[0, 0], [100, 0]], pins, { height: 40 });
    expect(w.face.match(/[ML]/g)).toHaveLength(4);
    expect(w.face.endsWith('Z')).toBe(true);
    expect(w.pins).toHaveLength(3);
    expect(w.bbox.every(Number.isFinite)).toBe(true);
    expect(w.footprint.startsWith('M')).toBe(true);
  });
  it('simplifies collinear points', () => {
    const w = buildIsoWall([[0, 0], [50, 0.2], [100, 0]], [[50, 10]], { height: 40 });
    expect(w.footprint.match(/[ML]/g)).toHaveLength(2);
  });
  it('snaps pins to the line and projects at half height', () => {
    const w = buildIsoWall([[0, 0], [100, 0]], [[50, 10]], { height: 40 });
    const [sx, sy] = isoProject([50, 0, 20]);
    expect(w.pins[0][0]).toBeCloseTo(sx, 1);
    expect(w.pins[0][1]).toBeCloseTo(sy, 1);
  });
  it('extrudes toward the pin side with lean', () => {
    const up = buildIsoWall([[0, 0], [100, 0]], [[50, 10]], { height: 40, lean: 10 });
    const dn = buildIsoWall([[0, 0], [100, 0]], [[50, -10]], { height: 40, lean: 10 });
    expect(up.cap).not.toEqual(dn.cap);
    // lean toward +y: cap start at (0,10,40)
    const [cx, cy] = isoProject([0, 10, 40]);
    expect(num(up.cap).slice(0, 2)[0]).toBeCloseTo(cx, 1);
    expect(num(up.cap).slice(0, 2)[1]).toBeCloseTo(cy, 1);
    const [dx, dy] = isoProject([0, -10, 40]);
    expect(num(dn.cap)[0]).toBeCloseTo(dx, 1);
    expect(num(dn.cap)[1]).toBeCloseTo(dy, 1);
  });
  it('label anchor is cap arc-length midpoint', () => {
    const w = buildIsoWall([[0, 0], [100, 0]], [], { height: 40 });
    const [lx, ly] = isoProject([50, 0, 40]);
    expect(w.labelAnchor[0]).toBeCloseTo(lx, 1);
    expect(w.labelAnchor[1]).toBeCloseTo(ly, 1);
  });
  it('rejects degenerate polylines', () => {
    expect(() => buildIsoWall([[0, 0]], [], { height: 40 })).toThrow('buildIsoWall: polyline needs ≥2 points');
  });
  it('rounds to 1 decimal', () => {
    const w = buildIsoWall([[0, 0], [100, 0]], [[33.333, 7]], { height: 40 });
    for (const n of [...w.pins[0], ...w.bbox, ...num(w.footprint)]) {
      expect(Math.abs(n * 10 - Math.round(n * 10))).toBeLessThan(1e-9);
    }
  });
});

describe('real SST snapshot', () => {
  it('builds all walls and partitions regions', () => {
    const snap = JSON.parse(readFileSync(new URL('../../../data/snapshots/sst-2026-11-22.json', import.meta.url), 'utf8'));
    expect(snap.walls).toHaveLength(25);
    for (const wall of snap.walls) {
      const pins: Pt[] = snap.climbs.filter((c: any) => c.wallSourceId === wall.sourceId).map((c: any) => c.pin);
      const w = buildIsoWall(wall.polyline, pins, { height: 40 });
      expect(w.bbox.every(Number.isFinite)).toBe(true);
      expect(w.face.length).toBeGreaterThan(0);
      expect(w.pins).toHaveLength(pins.length);
    }
    const regions = regionsFromGeometry(snap.walls.map((w: any) => ({ id: w.sourceId, polyline: w.polyline })), 40);
    expect(regions).toHaveLength(6);
    expect(regions.flat().sort()).toEqual(snap.walls.map((w: any) => w.sourceId).sort());
  });
});
