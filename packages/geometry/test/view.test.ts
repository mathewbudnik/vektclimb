import { describe, expect, it } from 'vitest';
import { buildFaces, depthAt, projector, wallParts, type Part } from '../src/view';

const square: Part = {
  kind: 'block',
  poly: [
    [450, 250],
    [550, 250],
    [550, 350],
    [450, 350],
  ],
};

describe('view', () => {
  it('a square block shows one or two side faces and exactly one cap at every 45° view', () => {
    for (let k = 0; k < 8; k++) {
      const faces = buildFaces([square], 40, { angle: (k * Math.PI) / 4 });
      const sides = faces.filter((f) => !f.cap).length;
      const caps = faces.filter((f) => f.cap).length;
      expect(sides).toBeGreaterThanOrEqual(1);
      expect(sides).toBeLessThanOrEqual(2);
      expect(caps).toBe(1);
    }
  });

  it('faces are sorted back to front', () => {
    const rib: Part = {
      kind: 'rib',
      line: [
        [300, 300],
        [420, 300],
      ],
    };
    const faces = buildFaces([square, rib], 40, { angle: Math.PI / 4 }).filter((f) => !f.buried);
    for (let i = 1; i < faces.length; i++) expect(faces[i]!.depth).toBeGreaterThanOrEqual(faces[i - 1]!.depth);
  });

  it('a rib peaks at height+16 in the middle and meets the wall height at its ends', () => {
    const view = { angle: 0 };
    const p = projector(view);
    const rib: Part = {
      kind: 'rib',
      line: [
        [400, 300],
        [500, 300],
      ],
    };
    const caps = buildFaces([rib], 40, view).filter((f) => f.cap);
    const has = (pt: [number, number]) => caps.some((f) => f.pts.some((q) => Math.hypot(q[0] - pt[0], q[1] - pt[1]) < 1e-6));
    // left edge of the run is y = 302.4 (direction +x, left normal +y)
    expect(has(p(400, 302.4, 40))).toBe(true); // end: wall height
    expect(has(p(500, 302.4, 40))).toBe(true);
    expect(has(p(440, 302.4, 56))).toBe(true); // middle: height + 16
  });

  it('rib stubs shorter than 7 units are buried and sort first', () => {
    const rib: Part = {
      kind: 'rib',
      line: [
        [400, 300],
        [405, 300],
        [500, 300],
      ],
    };
    const faces = buildFaces([rib], 40, { angle: Math.PI / 4 });
    const buried = faces.filter((f) => f.buried);
    expect(buried.length).toBeGreaterThan(0);
    for (const f of buried) expect(f.depth).toBe(-Infinity);
    const n = buried.length;
    expect(faces.slice(0, n).every((f) => f.buried)).toBe(true);
    expect(faces.slice(n).some((f) => f.buried)).toBe(false);
  });

  it('projector at angle π/4 matches the sketch formula about [500,300]', () => {
    const p = projector({ angle: Math.PI / 4 });
    const a = p(600, 350, 0);
    expect(a[0]).toBeCloseTo(-61.237, 3);
    expect(a[1]).toBeCloseTo(87.681, 3);
    const b = p(600, 350, 10);
    expect(b[0]).toBeCloseTo(-61.237, 3);
    expect(b[1]).toBeCloseTo(77.681, 3);
    expect(p(500, 300, 0)).toEqual([0, 0]);
    expect(depthAt({ angle: Math.PI / 4 }, 600, 350)).toBeCloseTo(87.681, 3);
  });

  it('wallParts returns parts when present, else a block of the polyline', () => {
    const polyline: [number, number][] = [
      [0, 0],
      [1, 0],
      [1, 1],
    ];
    expect(wallParts({ polyline })).toEqual([{ kind: 'block', poly: polyline }]);
    const parts: Part[] = [{ kind: 'rib', line: polyline }];
    expect(wallParts({ polyline, parts })).toBe(parts);
    expect(wallParts({ polyline, parts: null })).toEqual([{ kind: 'block', poly: polyline }]);
  });
});

describe('face keys', () => {
  it('a face keeps its key at every angle, and `all` adds the culled sides as hidden', () => {
    const keys = (a: number, all: boolean) => buildFaces([square], 40, { angle: a }, { all }).map((f) => f.key + (f.hidden ? '!' : ''));
    for (let k = 0; k < 8; k++) {
      const a = (k * Math.PI) / 4 + 0.1;
      const all = buildFaces([square], 40, { angle: a }, { all: true });
      expect(all.map((f) => f.key).sort()).toEqual(['0.0', '0.1', '0.2', '0.3', '0.c']);
      const shown = buildFaces([square], 40, { angle: a });
      expect(shown.every((f) => !f.hidden)).toBe(true);
      expect(shown.map((f) => f.key).sort()).toEqual(all.filter((f) => !f.hidden).map((f) => f.key).sort());
      expect(all.filter((f) => f.hidden).length).toBe(4 - (shown.length - 1));
    }
    expect(keys(0.1, true).length).toBe(5);
  });
});
