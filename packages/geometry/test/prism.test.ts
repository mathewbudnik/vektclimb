import { describe, expect, it } from 'vitest';
import { buildIsoPrism, isoProject, type Pt } from '../src/index';

const num = (s: string) => (s.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
const square: Pt[] = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];

describe('buildIsoPrism', () => {
  it('keeps only the side faces that face the viewer (+x, +y), lit side first', () => {
    for (const ring of [square, [...square].reverse()]) {
      const p = buildIsoPrism(ring, 5);
      expect(p.faces).toHaveLength(2);
      // The +y face (normal 0,1) is on screen-left and lit; the +x face is in shade.
      expect(p.faces.map((f) => f.shade).sort()).toEqual([0, 1]);
      const lit = p.faces.find((f) => f.shade === 0)!;
      const [ax, ay] = isoProject([0, 10, 0]);
      const pts = num(lit.d);
      expect(pts).toContain(Math.round(ax * 10) / 10);
      expect(pts).toContain(Math.round(ay * 10) / 10);
    }
  });

  it('caps at the height and floors at z = 0', () => {
    const p = buildIsoPrism(square, 5);
    const [cx, cy] = isoProject([0, 0, 5]);
    expect(num(p.cap).slice(0, 2)).toEqual([Math.round(cx * 10) / 10, Math.round(cy * 10) / 10]);
    expect(p.cap.endsWith('Z')).toBe(true);
    expect(num(p.footprint).slice(0, 2)).toEqual([0, 0]);
    expect(p.height).toBe(5);
    expect(p.depth).toBe(10);
  });

  it('extrudes an open polyline as a zero-thickness fin with one visible side per segment', () => {
    const p = buildIsoPrism([[0, 0], [10, 0], [20, 5]], 5);
    expect(p.faces).toHaveLength(2);
  });

  it('rejects degenerate input', () => {
    expect(() => buildIsoPrism([[0, 0]], 5)).toThrow('buildIsoPrism');
  });
});
