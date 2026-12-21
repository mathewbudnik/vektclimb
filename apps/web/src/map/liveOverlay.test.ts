import { buildFaces } from '@vekt/geometry';
import type { GymPayload } from '@vekt/shared';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GLIDE_MS, GLIDE_STEP_MS, counterStage, coversScreen, facing, floorMatrix, glideAdvance, planAt3, screenOf, shiftOf, type Cam, glideFrom, markScale } from './liveOverlay';
import { openingAngle, viewOf } from './camera';
import { layoutRows, rowRuns } from './rowLayout';
import { climbsByWall, type Pt } from './model';
import { paintOrder } from './paintOrder';
import { stageTransform } from './useCamera';
import { placeWall } from './viewWalls';

const near = (a: Pt, b: Pt, eps = 1e-6) => Math.hypot(a[0] - b[0], a[1] - b[1]) < eps;
const A: Cam = { view: { x: 40, y: -120, k: 1.7 }, angle: 0.6 };
const B: Cam = { view: { x: -15, y: 60, k: 2.4 }, angle: 1.45 };

describe('planAt3', () => {
  it('finds the plan point at a height that projects to a screen point', () => {
    for (const z of [0, 12, 40]) {
      const p = planAt3(A, [123, 456], z);
      expect(p[2]).toBe(z);
      expect(near(screenOf(A, p), [123, 456])).toBe(true);
    }
  });
});

describe('shiftOf', () => {
  it('is how far an anchor moves on screen between two cameras', () => {
    const p: [number, number, number] = [520, 310, 18];
    const [dx, dy] = shiftOf(A, B, p);
    const [a, b] = [screenOf(A, p), screenOf(B, p)];
    expect(near([a[0] + dx, a[1] + dy], b)).toBe(true);
  });
  it('is nothing when the camera has not moved', () => {
    expect(near(shiftOf(A, A, [1, 2, 3]), [0, 0])).toBe(true);
  });
});

describe('floorMatrix', () => {
  it('carries any floor point drawn at one camera to where another draws it', () => {
    const [a, b, c, d, e, f] = floorMatrix(A, B);
    for (const p of [[0, 0], [500, 300], [812, -40]] as Pt[]) {
      const [x, y] = screenOf(A, [p[0], p[1], 0]);
      expect(near([a * x + c * y + e, b * x + d * y + f], screenOf(B, [p[0], p[1], 0]), 1e-6)).toBe(true);
    }
  });
});

describe('counterStage', () => {
  it('undoes the stage transform, so whatever sits inside is in screen pixels', () => {
    const parse = (s: string) => s.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g)!.map(Number) as [number, number, number];
    const [tx, ty, s] = parse(stageTransform(B.view, A.view));
    const [ux, uy, r] = parse(counterStage(B.view, A.view));
    // Stage then counter: q -> s * (r * q + u) + t must be q.
    expect(s * r).toBeCloseTo(1, 9);
    expect(s * ux + tx).toBeCloseTo(0, 9);
    expect(s * uy + ty).toBeCloseTo(0, 9);
  });
});

describe('facing', () => {
  // A block's side shows exactly when buildFaces leaves it unhidden: the facing of its edge's normal, oriented once at one
  // angle, must agree at every other angle.
  it('agrees with which block sides buildFaces hides as the map turns', () => {
    const poly: Pt[] = [[400, 250], [560, 230], [620, 330], [470, 380], [420, 330]];
    const n = poly.map((a, i) => {
      const b = poly[(i + 1) % poly.length]!;
      return [b[1] - a[1], -(b[0] - a[0])] as Pt;
    });
    const at0 = buildFaces([{ kind: 'block', poly }], 20, { angle: 0.3 }, { all: true });
    const oriented = n.map((v, i) => {
      const seen = !at0.find((f) => f.key === `0.${i}`)!.hidden;
      return (facing(0.3, v) > 0) === seen ? v : ([-v[0], -v[1]] as Pt);
    });
    for (let a = 0; a < Math.PI * 2; a += 0.17) {
      const faces = buildFaces([{ kind: 'block', poly }], 20, { angle: a }, { all: true });
      oriented.forEach((v, i) => {
        const f = facing(a, v);
        if (Math.abs(f) > 0.02) expect(f > 0).toBe(!faces.find((x) => x.key === `0.${i}`)!.hidden);
      });
    }
  });
});

describe('marks carry their place on the wall', () => {
  const payload = JSON.parse(readFileSync(new URL('../../e2e/fixtures/sst-gym.json', import.meta.url), 'utf8')) as GymPayload;
  const angle = openingAngle('sst');
  const all = payload.walls.map((w) => placeWall(w, { angle }, { all: true }));
  const painted = paintOrder(all.map((p) => p.wall), { angle }).map((w) => all.find((p) => p.wall.id === w.id)!);
  const runs = rowRuns(payload.walls, climbsByWall(payload.climbs), painted, angle);
  const w = payload.walls.find((x) => x.name === 'Portside')!;
  const c = w.polyline.reduce<Pt>((s, p) => [s[0] + p[0] / w.polyline.length, s[1] + p[1] / w.polyline.length], [0, 0]);
  const view = viewOf({ cx: c[0], cy: c[1], k: 3, angle }, [390, 844]);
  const rows = layoutRows(runs, painted, angle, view, [390, 844]);

  it('each mark is drawn exactly where its plan point and height project', () => {
    expect(rows.placed.length).toBeGreaterThan(10);
    for (const m of rows.placed) expect(near(screenOf({ view, angle }, m.p), m.at, 1e-6)).toBe(true);
  });
  it('a mark on a block side faces the camera at the angle it was laid out at', () => {
    const faced = rows.placed.filter((m) => m.n);
    expect(faced.length).toBeGreaterThan(5);
    for (const m of faced) expect(facing(angle, m.n!)).toBeGreaterThan(0);
    // Half a turn later every one of them is round the back.
    for (const m of faced) expect(facing(angle + Math.PI, m.n!)).toBeLessThan(0);
  });
});

describe('glideAdvance', () => {
  it('does not move on the first frame, then advances by the time between frames', () => {
    expect(glideAdvance(0, null, 1000)).toBe(0);
    expect(glideAdvance(0, 1000, 1016)).toBe(16);
  });

  it('never jumps more than one step across a long frame, so a stall cannot skip the glide', () => {
    expect(glideAdvance(16, 1016, 1400)).toBe(16 + GLIDE_STEP_MS);
    // A whole glide takes several frames however slow they are.
    let ms = 0;
    let last: number | null = null;
    let frames = 0;
    for (let t = 0; ms < GLIDE_MS; t += 300, frames++) [ms, last] = [glideAdvance(ms, last, t), t];
    expect(frames).toBeGreaterThanOrEqual(Math.ceil(GLIDE_MS / GLIDE_STEP_MS));
  });
});

describe('coversScreen', () => {
  const size: [number, number] = [390, 844];
  it('holds while a drawing carried by a transform still reaches every corner of the screen', () => {
    expect(coversScreen([1, 0, 0, 1, 0, 0], size, 72)).toBe(true);
    expect(coversScreen([1, 0, 0, 1, 70, -70], size, 72)).toBe(true);
    // Panned past its margin: the edge would show.
    expect(coversScreen([1, 0, 0, 1, 80, 0], size, 72)).toBe(false);
    // Zoomed out to half: the drawing no longer fills the screen.
    expect(coversScreen([0.5, 0, 0, 0.5, 0, 0], size, 72)).toBe(false);
    // Zoomed in: always covers.
    expect(coversScreen([2, 0, 0, 2, -195, -422], size, 72)).toBe(true);
  });
});

describe('glideFrom', () => {
  it('starts a mark at the size the zoom left it, about its middle', () => {
    expect(glideFrom({ left: 100, top: 100, width: 10, height: 5 }, { left: 90, top: 95, width: 40, height: 20 })).toEqual({ dx: -5, dy: -2.5, s: 0.25 });
  });
  it('never blows up a name that lost its date lines: it keeps its size and its top line glides', () => {
    expect(glideFrom({ left: 100, top: 200, width: 80, height: 41 }, { left: 104, top: 215, width: 80, height: 15 })).toEqual({ dx: -4, dy: -15, s: 1 });
  });
  it('keeps the size of a name that was shortened, and of an element with no size', () => {
    expect(glideFrom({ left: 0, top: 0, width: 84, height: 15 }, { left: 30, top: 0, width: 24, height: 15 }).s).toBe(1);
    expect(glideFrom({ left: 0, top: 0, width: 0, height: 0 }, { left: 30, top: 0, width: 24, height: 15 }).s).toBe(1);
  });
});

describe('markScale', () => {
  const at = (k: number) => ({ k, x: 0, y: 0 });
  it('shrinks marks with the walls on the way out and holds their size on the way in', () => {
    expect(markScale(at(4), at(1))).toBe(0.25);
    expect(markScale(at(4), at(9))).toBe(1);
  });
});
