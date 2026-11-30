import { describe, expect, it } from 'vitest';
import { buildFaces, depthAt, pinOnParts, projector, snapToParts, wallParts, type Part } from '../src/view';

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
    // left edge of the run is y = 301.8 (direction +x, left normal +y)
    expect(has(p(400, 301.8, 40))).toBe(true); // end: wall height
    expect(has(p(500, 301.8, 40))).toBe(true);
    expect(has(p(440, 301.8, 56))).toBe(true); // middle: height + 16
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

const ANGLES = [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4, Math.PI, 0.3];
const small = (x: number, y: number): Part => ({
  kind: 'block',
  poly: [
    [x - 20, y - 20],
    [x + 20, y - 20],
    [x + 20, y + 20],
    [x - 20, y + 20],
  ],
});

describe('view at any angle', () => {
  it('painter order: the nearer of a known pair draws after the farther, at every angle', () => {
    // Screen y is (X+Y)*0.62 after turning. Along x the east block is nearer when cos+sin > 0;
    // along y the south block is nearer when cos-sin > 0. A zero is a tie, so that pair is skipped.
    const cases: { angle: number; xPair: 'E' | 'W' | null; yPair: 'S' | 'N' | null }[] = [
      { angle: 0, xPair: 'E', yPair: 'S' },
      { angle: Math.PI / 4, xPair: 'E', yPair: null },
      { angle: Math.PI / 2, xPair: 'E', yPair: 'N' },
      { angle: (3 * Math.PI) / 4, xPair: null, yPair: 'N' },
      { angle: Math.PI, xPair: 'W', yPair: 'N' },
      { angle: 0.3, xPair: 'E', yPair: 'S' },
    ];
    const order = (parts: Part[], angle: number) => buildFaces(parts, 40, { angle }).map((f) => Number(f.key.split('.')[0]));
    for (const { angle, xPair, yPair } of cases) {
      if (xPair) {
        const o = order([small(300, 300), small(700, 300)], angle); // part 0 west, part 1 east
        const [back, front] = xPair === 'E' ? [0, 1] : [1, 0];
        expect(o.lastIndexOf(back)).toBeLessThan(o.indexOf(front));
      }
      if (yPair) {
        const o = order([small(500, 100), small(500, 500)], angle); // part 0 north, part 1 south
        const [back, front] = yPair === 'S' ? [0, 1] : [1, 0];
        expect(o.lastIndexOf(back)).toBeLessThan(o.indexOf(front));
      }
    }
  });

  it('ribs are sorted, and peak at height+16 mid-run, at every angle', () => {
    const rib: Part = { kind: 'rib', line: [[400, 300], [500, 300]] };
    for (const angle of [...ANGLES, 1.1]) {
      const faces = buildFaces([small(300, 380), rib], 40, { angle }).filter((f) => !f.buried);
      for (let i = 1; i < faces.length; i++) expect(faces[i]!.depth).toBeGreaterThanOrEqual(faces[i - 1]!.depth);
      const p = projector({ angle });
      const caps = buildFaces([rib], 40, { angle }).filter((f) => f.cap);
      const has = (pt: [number, number]) => caps.some((f) => f.pts.some((q) => Math.hypot(q[0] - pt[0], q[1] - pt[1]) < 1e-6));
      expect(has(p(400, 301.8, 40))).toBe(true);
      expect(has(p(440, 301.8, 56))).toBe(true);
    }
  });

  it('only the first short piece is buried: the stub, by key, at every angle', () => {
    const rib: Part = { kind: 'rib', line: [[400, 300], [405, 300], [500, 300]] };
    for (const angle of ANGLES) {
      const faces = buildFaces([rib], 40, { angle });
      expect(faces.filter((f) => f.buried).map((f) => f.key).sort()).toEqual(['0.0c', '0.0l', '0.0r']);
      expect(faces.slice(0, 3).map((f) => f.key).sort()).toEqual(['0.0c', '0.0l', '0.0r']);
    }
  });

  it('a rib that starts inside a block starts at its face: no stub pokes out, nothing buried', () => {
    const block: Part = { kind: 'block', poly: [[395, 290], [402, 290], [402, 310], [395, 310]] };
    const rib: Part = { kind: 'rib', line: [[400, 300], [405, 300], [500, 300]] };
    for (const angle of ANGLES) {
      const p = projector({ angle });
      const faces = buildFaces([block, rib], 40, { angle });
      expect(faces.some((f) => f.buried)).toBe(false);
      // the rib's first cross-section sits on the block's face at x = 402
      const first = faces.find((f) => f.key === '1.0c')!;
      expect(first.pts[0]![0]).toBeCloseTo(p(402, 301.8, 40)[0], 1);
    }
  });

  it('a repeated point in a rib makes no NaN faces', () => {
    const rib: Part = { kind: 'rib', line: [[400, 300], [400, 300], [500, 300]] };
    for (const angle of ANGLES) {
      const faces = buildFaces([rib], 40, { angle });
      expect(faces.length).toBeGreaterThan(0);
      expect(faces.every((f) => Number.isFinite(f.depth) || f.depth === -Infinity)).toBe(true);
      expect(faces.every((f) => f.pts.every((q) => Number.isFinite(q[0]) && Number.isFinite(q[1])))).toBe(true);
    }
    expect(buildFaces([{ kind: 'rib', line: [[400, 300], [400, 300]] }], 40, { angle: 0 })).toEqual([]);
  });

  it('a counter-clockwise polygon shows the same sides as the clockwise one, and the L shape too', () => {
    const rect: [number, number][] = [[450, 250], [550, 250], [550, 350], [450, 350]];
    const ell: [number, number][] = [[400, 200], [600, 200], [600, 300], [500, 300], [500, 400], [400, 400]];
    for (const poly of [rect, ell]) {
      for (const angle of ANGLES) {
        const cw = buildFaces([{ kind: 'block', poly }], 40, { angle });
        const ccw = buildFaces([{ kind: 'block', poly: [...poly].reverse() }], 40, { angle });
        expect(ccw.filter((f) => f.cap)).toHaveLength(1);
        expect(ccw.filter((f) => !f.cap).length).toBe(cw.filter((f) => !f.cap).length);
        expect(cw.filter((f) => !f.cap).length).toBeGreaterThanOrEqual(1);
      }
    }
    // the L at angle 0: its +x and +y facing edges (four of them) show, the rest are turned away
    const l0 = buildFaces([{ kind: 'block', poly: ell }], 40, { angle: 0 }).filter((f) => !f.cap);
    expect(l0.map((f) => f.key).sort()).toEqual(['0.1', '0.2', '0.3', '0.4']);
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

describe('snapToParts', () => {
  // Two ribs with a block at the west end, like the Arch.
  const parts: Part[] = [
    { kind: 'block', poly: [[0, 0], [10, 0], [10, 40], [0, 40]] },
    { kind: 'rib', line: [[10, 5], [100, 5]] },
    { kind: 'rib', line: [[10, 35], [100, 35]] },
  ];

  it('puts a pin north of the north rib on the north rib', () => {
    expect(snapToParts([50, -12], parts)).toEqual([50, 5]);
  });

  it('puts a pin south of the south rib on the south rib, even when far out', () => {
    expect(snapToParts([60, 60], parts)).toEqual([60, 35]);
  });

  it('puts a pin by the end block on the block edge', () => {
    expect(snapToParts([-3, 20], parts)).toEqual([0, 20]);
  });

  it('raises a mark with the rib: mid-face of the beam in the middle, half the wall at a block', () => {
    // the middle of a rib is a beam from height - 0.8 up to height + 16 (it hangs 20% deeper than the plain 14)
    expect(pinOnParts([55, -12], parts, 40)[2]).toBeCloseTo((39.2 + 56) / 2, 5);
    expect(pinOnParts([-3, 20], parts, 40)[2]).toBe(20);
  });
});

describe('arch deck', () => {
  const view = { angle: Math.PI / 4 };
  const ribs: Part[] = [
    { kind: 'rib', line: [[0, 0], [100, 0]] },
    { kind: 'rib', line: [[100, 30], [0, 30]] }, // runs the other way
  ];

  it('joins the bottoms of two ribs with a floor, drawn before the ribs', () => {
    const faces = buildFaces(ribs, 40, view);
    const deck = faces.filter((f) => f.floor);
    expect(deck).toHaveLength(1);
    expect(deck[0]!.cap).toBe(true);
    expect(deck[0]!.pts.length).toBeGreaterThan(8);
    const lastDeck = Math.max(...deck.map((f) => faces.indexOf(f)));
    const firstRib = Math.min(...faces.filter((f) => !f.floor && !f.buried).map((f) => faces.indexOf(f)));
    expect(lastDeck).toBeLessThan(firstRib);
  });

  it('spans rib to rib, not crossed, when the ribs run opposite ways', () => {
    const p = projector(view);
    const [deck] = buildFaces(ribs, 40, view).filter((f) => f.floor);
    // the outline's first point is rib A's start; its last is rib B's point nearest it (0, 30), not (100, 30)
    const last = deck!.pts[deck!.pts.length - 1]!;
    expect(last[0]).toBeCloseTo(p(0, 30)[0], 5);
    expect(last[1]).toBeCloseTo(p(0, 30)[1], 5);
  });

  it('adds no deck to a wall with one rib', () => {
    expect(buildFaces([ribs[0]!], 40, view).some((f) => f.floor)).toBe(false);
  });
});
