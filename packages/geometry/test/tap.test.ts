import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { distToSeg, type Pt } from '../src/iso';
import { TAP_OUT, buildFaces, projector, tapOnParts, unproject, wallParts, type Face, type Part } from '../src/view';

const H = 40;
const sst = JSON.parse(readFileSync(new URL('../../../apps/web/e2e/fixtures/sst-gym.json', import.meta.url), 'utf8')) as {
  walls: { name: string; polyline: Pt[]; parts: Part[] | null }[];
};

const inside = (p: Pt, poly: Pt[]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((p[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) c = !c;
  }
  return c;
};
const toEdge = (s: Pt, faces: Face[]) =>
  Math.min(...faces.map((f) => {
    const r = [...f.pts, f.pts[0]!];
    return Math.min(...r.slice(1).map((b, i) => distToSeg(s, r[i]!, b).d));
  }));

describe('tapOnParts', () => {
  it('unproject undoes projector at any height and angle', () => {
    for (let k = 0; k < 8; k++) {
      const view = { angle: (k * Math.PI) / 4 };
      const s = projector(view)(612.5, 287.25, 23);
      const [x, y] = unproject(view, s, 23);
      expect(x).toBeCloseTo(612.5, 6);
      expect(y).toBeCloseTo(287.25, 6);
    }
  });

  it('a tap on a block face gives the foot of that face, TAP_OUT out on the tapped side', () => {
    const square: Part = { kind: 'block', poly: [[450, 250], [550, 250], [550, 350], [450, 350]] };
    const view = { angle: 0 };
    const p = projector(view);
    // the face along y = 350 faces the viewer at angle 0; tap halfway up its middle
    const tap = tapOnParts([square], H, view, p(500, 350, 20));
    expect(tap.on).toBe('face');
    expect(tap.pin[0]).toBeCloseTo(500, 6);
    expect(tap.pin[1]).toBeCloseTo(350 + TAP_OUT, 6);
  });

  it('a tap off the wall gives the floor point under it', () => {
    const square: Part = { kind: 'block', poly: [[450, 250], [550, 250], [550, 350], [450, 350]] };
    const view = { angle: Math.PI / 4 };
    const tap = tapOnParts([square], H, view, projector(view)(300, 600, 0));
    expect(tap.on).toBe('floor');
    expect(tap.pin[0]).toBeCloseTo(300, 6);
    expect(tap.pin[1]).toBeCloseTo(600, 6);
  });

  // Every Silver Street wall at every 45° turn: sample a grid over the drawing and compare with what the painter's
  // order puts on top. They may only disagree at a drawn edge (the ribs are tested as their centre line, 1.8 wide).
  it('agrees with the drawn faces on every Silver Street wall at every turn', () => {
    for (const w of sst.walls) {
      const parts = wallParts(w);
      const blocks = parts.flatMap((x) => (x.kind === 'block' ? [x.poly] : []));
      const slack = parts.some((x) => x.kind === 'rib') ? 2 : 0.6;
      for (let k = 0; k < 8; k++) {
        const view = { angle: (k * Math.PI) / 4 };
        const faces = buildFaces(parts, H, view);
        const all = faces.flatMap((f) => f.pts);
        const [x0, x1] = [Math.min(...all.map((q) => q[0])), Math.max(...all.map((q) => q[0]))];
        const [y0, y1] = [Math.min(...all.map((q) => q[1])), Math.max(...all.map((q) => q[1]))];
        for (let i = 0; i <= 30; i++) {
          for (let j = 0; j <= 30; j++) {
            const s: Pt = [x0 + ((x1 - x0) * i) / 30, y0 + ((y1 - y0) * j) / 30];
            let top: Face | null = null;
            for (const f of faces) if (inside(s, f.pts)) top = f;
            const rib = top && parts[Number(top.key.split('.')[0])]?.kind === 'rib';
            const drawn = !top ? 'floor' : top.floor ? 'deck' : top.cap && !rib ? 'cap' : 'face';
            const tap = tapOnParts(parts, H, view, s);
            const at = `${w.name} at turn ${k}, ${top?.key ?? 'floor'}`;
            if (tap.on !== drawn) {
              expect(toEdge(s, faces), at).toBeLessThanOrEqual(slack);
              continue;
            }
            // the same face as the one drawn on top, with the spot on its visible side
            if (top && !top.cap && toEdge(s, faces) > slack) {
              const part = parts[Number(top.key.split('.')[0])]!;
              const edge = top.key.split('.')[1]!;
              if (part.kind === 'block') {
                const ring = [...part.poly, part.poly[0]!];
                const i = Number(edge);
                const [a, b] = [ring[i]!, ring[i + 1]!];
                expect(distToSeg(tap.pin, a, b).d, at).toBeLessThanOrEqual(TAP_OUT + 1e-6);
                // on the viewer's side of that face (the line of sight comes from above it), unless kept on the line
                const eye = unproject(view, s, 200);
                const side = (q: Pt) => (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]);
                if (Math.abs(side(tap.pin)) > 1e-6) expect(Math.sign(side(tap.pin)), at).toBe(Math.sign(side(eye)));
              } else if (/[lr]$/.test(edge)) {
                // a rib's left or right side: the spot is on that side of the rib, within TAP_OUT of it
                const line = part.line;
                let near = { d: Infinity, cross: 0 };
                for (let n = 0; n < line.length - 1; n++) {
                  const [a, b] = [line[n]!, line[n + 1]!];
                  const e = distToSeg(tap.pin, a, b);
                  if (e.d < near.d) near = { d: e.d, cross: (b[0] - a[0]) * (tap.pin[1] - a[1]) - (b[1] - a[1]) * (tap.pin[0] - a[0]) };
                }
                expect(near.d, at).toBeLessThanOrEqual(TAP_OUT + 0.5);
                if (near.d > 1) expect(Math.sign(near.cross), at).toBe(edge.endsWith('l') ? 1 : -1);
              }
            }
            // a face or cap spot sits on the floor outside the wall or, in a tight corner, on its line; never inside a block
            if (tap.on === 'face' || tap.on === 'cap') {
              for (const b of blocks.filter((b) => inside(tap.pin, b))) {
                const ring = [...b, b[0]!];
                expect(Math.min(...ring.slice(1).map((q, n) => distToSeg(tap.pin, ring[n]!, q).d)), `${w.name} at turn ${k}`).toBeLessThan(1e-6);
              }
            }
          }
        }
      }
    }
  });
});
