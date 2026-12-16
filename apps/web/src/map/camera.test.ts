import { projector } from '@vekt/geometry';
import { describe, expect, it } from 'vitest';
import { DEFAULT_ANGLE, TWIST_GATE, clampCamera, fitTo, flingVelocity, glideEase, glidePath, hold, nearestTurn, openingAngle, pinchOf, pinchStep, planUnder, snapAngle, twistPast, viewOf, zoomLevel, type Camera } from './camera';
import type { Box, Pt } from './model';

const SCREEN: [number, number] = [390, 760];
const WORLD: Box = [-400, -200, 400, 300];
const cam = (o: Partial<Camera> = {}): Camera => ({ cx: 500, cy: 300, k: 1, angle: Math.PI / 4, ...o });

/** The world box on screen under a camera. */
const onScreen = (c: Camera, w: Box): Box => {
  const v = viewOf(c, SCREEN);
  return [w[0] * v.k + v.x, w[1] * v.k + v.y, w[2] * v.k + v.x, w[3] * v.k + v.y];
};

describe('snapAngle', () => {
  it('rounds to the nearest 45°', () => {
    expect(snapAngle(0.4)).toBe(Math.PI / 4);
    expect(snapAngle(-0.1)).toBe(0);
    expect(snapAngle(Math.PI / 4 + 0.3)).toBe(Math.PI / 4);
    expect(snapAngle(Math.PI / 4 + 0.5)).toBe(Math.PI / 2);
  });
});

describe('wrap-around', () => {
  const TAU = 2 * Math.PI;
  it('snapAngle holds across the seam', () => {
    expect(snapAngle(-TAU + 0.1)).toBeCloseTo(-TAU);
    expect(snapAngle(TAU - 0.1)).toBeCloseTo(TAU);
    expect(snapAngle(TAU + 0.1)).toBeCloseTo(TAU);
  });
  it('nearestTurn picks the short way round', () => {
    expect(nearestTurn(TAU - 0.1, 0.1)).toBeCloseTo(-0.1);
    expect(nearestTurn(-TAU + 0.1, 0)).toBeCloseTo(0.1);
    expect(nearestTurn(Math.PI / 4, Math.PI / 4)).toBeCloseTo(Math.PI / 4);
  });
  it('a tween across the seam travels less than half a turn', () => {
    const from = (7 * Math.PI) / 4; // 315 degrees
    const to = nearestTurn(Math.PI / 4, from); // the compass target
    expect(Math.abs(to - from)).toBeCloseTo(Math.PI / 2);
  });
});

describe('clampCamera', () => {
  it('never lets k exceed the max or fall under the min', () => {
    expect(clampCamera(cam({ k: 99 }), WORLD, SCREEN).k).toBeCloseTo(Math.min(...SCREEN) / 60);
    expect(clampCamera(cam({ k: 0.0001 }), WORLD, SCREEN).k).toBeCloseTo(Math.min(SCREEN[0] / 800, SCREEN[1] / 500));
    expect(clampCamera(cam({ k: 0.0001 }), WORLD, SCREEN, { min: 0.2 }).k).toBe(0.2);
  });

  it('never lets the gym leave the screen', () => {
    for (const [cx, cy] of [[1e5, 0], [-1e5, 1e5], [0, -1e5], [500, 300]]) {
      const c = clampCamera(cam({ cx: cx!, cy: cy!, k: 1.2 }), WORLD, SCREEN);
      const b = onScreen(c, WORLD);
      expect(b[0], 'left edge before screen right').toBeLessThan(SCREEN[0]);
      expect(b[2], 'right edge after screen left').toBeGreaterThan(0);
      expect(b[1]).toBeLessThan(SCREEN[1]);
      expect(b[3]).toBeGreaterThan(0);
    }
  });

  it('leaves a camera that is already fine alone', () => {
    const c = cam({ k: 0.9 });
    expect(clampCamera(c, WORLD, SCREEN)).toEqual(c);
  });
});

describe('hold', () => {
  it('keeps the plan point under the pointer through a zoom and a turn', () => {
    const c = cam();
    const at: Pt = [120, 300];
    const v0 = viewOf(c, SCREEN);
    const plan: Pt = [610, 340];
    const [px, py] = projector({ angle: c.angle })(plan[0], plan[1]);
    const held = hold(SCREEN, plan, at, 1.7, c.angle + 0.5);
    const v1 = viewOf(held, SCREEN);
    const [qx, qy] = projector({ angle: held.angle })(plan[0], plan[1]);
    expect(qx * v1.k + v1.x).toBeCloseTo(at[0], 6);
    expect(qy * v1.k + v1.y).toBeCloseTo(at[1], 6);
    expect(v0.k).toBe(1);
    expect(px).toBeTypeOf('number');
    expect(py).toBeTypeOf('number');
  });
});

describe('fitTo', () => {
  it('puts a wall\'s projected box inside the screen with padding', () => {
    const wall: Pt[] = [[300, 200], [380, 200], [380, 232], [300, 232]];
    const pad = 24;
    for (const angle of [0, Math.PI / 4, Math.PI / 2, (5 * Math.PI) / 4]) {
      const c = fitTo(wall, { angle }, SCREEN, pad);
      expect(c.angle).toBe(angle);
      const v = viewOf(c, SCREEN);
      const proj = projector({ angle });
      for (const [x, y] of wall) {
        const [sx, sy] = proj(x, y);
        expect(sx * v.k + v.x).toBeGreaterThanOrEqual(pad - 1e-6);
        expect(sx * v.k + v.x).toBeLessThanOrEqual(SCREEN[0] - pad + 1e-6);
        expect(sy * v.k + v.y).toBeGreaterThanOrEqual(pad - 1e-6);
        expect(sy * v.k + v.y).toBeLessThanOrEqual(SCREEN[1] - pad + 1e-6);
      }
    }
  });
});

describe('openingAngle', () => {
  it('opens Silver Street one step clockwise of the default and Memorial on the diagonal next to the Plastic plan', () => {
    expect(openingAngle('sst')).toBeCloseTo(DEFAULT_ANGLE + Math.PI / 4);
    expect(openingAngle('memorial')).toBeCloseTo(DEFAULT_ANGLE - Math.PI / 4);
  });
  it('opens an unknown gym at the default', () => {
    expect(openingAngle('nowhere')).toBe(DEFAULT_ANGLE);
  });
});

describe('twistPast', () => {
  it('ignores a pinch that twists less than the gate', () => {
    expect(twistPast(TWIST_GATE / 2)).toBe(0);
    expect(twistPast(-TWIST_GATE)).toBe(0);
  });
  it('turns by what is past the gate, so the map does not jump when it engages', () => {
    expect(twistPast(TWIST_GATE + 0.1)).toBeCloseTo(0.1);
    expect(twistPast(-TWIST_GATE - 0.3)).toBeCloseTo(-0.3);
  });
  it('engages within about 6° of twist', () => {
    expect(TWIST_GATE).toBeLessThanOrEqual((6 * Math.PI) / 180);
  });
});

describe('pinchStep', () => {
  const screen: [number, number] = [390, 700];
  const start: Camera = { cx: 480, cy: 310, k: 1.2, angle: DEFAULT_ANGLE };
  /** Two fingers `r` px either side of `mid`, on a line at angle `a`. */
  const fingers = (mid: Pt, r: number, a: number): [Pt, Pt] => [
    [mid[0] - r * Math.cos(a), mid[1] - r * Math.sin(a)],
    [mid[0] + r * Math.cos(a), mid[1] + r * Math.sin(a)],
  ];
  /** Runs a pinch through `steps` finger positions and returns the camera it leaves. */
  const run = (path: (t: number) => [Pt, Pt], steps: number) => {
    let c = start;
    let p = pinchOf(...path(0));
    for (let i = 1; i <= steps; i++) ({ camera: c, pinch: p } = pinchStep(c, screen, p, ...path(i / steps)));
    return c;
  };

  it('zooms by how far the fingers spread, toward the point between them', () => {
    const mid: Pt = [120, 500];
    const under = planUnder(start, screen, mid);
    const c = run((t) => fingers(mid, 40 + 80 * t, 0.3), 20);
    expect(c.k).toBeCloseTo(start.k * 3);
    expect(c.angle).toBe(start.angle);
    const now = planUnder(c, screen, mid);
    expect(now[0]).toBeCloseTo(under[0], 6);
    expect(now[1]).toBeCloseTo(under[1], 6);
  });

  it('pans with the fingers: the plan point between them stays between them', () => {
    const under = planUnder(start, screen, [100, 200]);
    const c = run((t) => fingers([100 + 150 * t, 200 + 90 * t], 60, 0), 15);
    const now = planUnder(c, screen, [250, 290]);
    expect(now[0]).toBeCloseTo(under[0], 6);
    expect(now[1]).toBeCloseTo(under[1], 6);
    expect(c.k).toBeCloseTo(start.k);
  });

  it('turns degree for degree with the twist once past the gate', () => {
    const quarter = run((t) => fingers([195, 350], 70, (Math.PI / 2) * t), 30);
    expect(quarter.angle - start.angle).toBeCloseTo(Math.PI / 2 - TWIST_GATE);
    // Past the gate every further degree of twist is a degree of turn.
    const more = run((t) => fingers([195, 350], 70, (Math.PI / 2 + 0.4) * t), 30);
    expect(more.angle - quarter.angle).toBeCloseTo(0.4);
  });

  it('turns all the way round and on, in either direction', () => {
    const round = run((t) => fingers([195, 350], 70, 2 * Math.PI * t), 120);
    expect(round.angle - start.angle).toBeCloseTo(2 * Math.PI - TWIST_GATE);
    const back = run((t) => fingers([195, 350], 70, -3 * Math.PI * t), 180);
    expect(back.angle - start.angle).toBeCloseTo(-3 * Math.PI + TWIST_GATE);
  });

  it('keeps the point between the fingers still while the map turns under them', () => {
    const mid: Pt = [300, 420];
    const under = planUnder(start, screen, mid);
    const c = run((t) => fingers(mid, 70, 1.3 * t), 40);
    const now = planUnder(c, screen, mid);
    expect(now[0]).toBeCloseTo(under[0], 6);
    expect(now[1]).toBeCloseTo(under[1], 6);
  });

  it('a pinch that barely twists only zooms', () => {
    const c = run((t) => fingers([195, 350], 50 + 60 * t, 0.08 * t), 20);
    expect(c.angle).toBe(start.angle);
  });

  it('leaves the zoom alone when the fingers meet', () => {
    const p = pinchOf([100, 100], [100, 100]);
    expect(pinchStep(start, screen, p, [90, 100], [110, 100]).camera.k).toBe(start.k);
  });
});

describe('flingVelocity', () => {
  it('is the finger speed over the last 100 ms, in px per ms', () => {
    const v = flingVelocity([{ t: 0, p: [0, 0] }, { t: 200, p: [100, 0] }, { t: 250, p: [150, 20] }, { t: 300, p: [200, 40] }], 300);
    expect(v[0]).toBeCloseTo(1);
    expect(v[1]).toBeCloseTo(0.4);
  });
  it('is zero when the finger rested before letting go', () => {
    expect(flingVelocity([{ t: 0, p: [0, 0] }, { t: 50, p: [80, 0] }], 300)).toEqual([0, 0]);
  });
});

describe('zoomLevel', () => {
  it('names gym, wall and zone from the zoom against the fitting zoom', () => {
    expect(zoomLevel(1, 1)).toBe('gym');
    expect(zoomLevel(1.5, 1)).toBe('gym');
    expect(zoomLevel(1.6, 1)).toBe('wall');
    expect(zoomLevel(2.39, 1)).toBe('wall');
    expect(zoomLevel(2.4, 1)).toBe('zone');
    expect(zoomLevel(2.5, 1)).toBe('zone'); // where a tap on a zone's name lands
    expect(zoomLevel(5, 2)).toBe('zone');
    expect(zoomLevel(3, 2)).toBe('gym');
  });
  it('is the gym until the fitting zoom is known', () => {
    expect(zoomLevel(4, 0)).toBe('gym');
  });
});

describe('the glide to a tapped zone', () => {
  const from = cam({ cx: 500, cy: 300, k: 1 });
  const to = cam({ cx: 620, cy: 380, k: 6 });

  it('starts and ends where it should', () => {
    const path = glidePath(from, to);
    expect(path(0)).toEqual(from);
    const end = path(1);
    expect(end.cx).toBeCloseTo(to.cx, 9);
    expect(end.cy).toBeCloseTo(to.cy, 9);
    expect(end.k).toBeCloseTo(to.k, 9);
  });

  it('zooms by the same ratio each step (log scale), so a 6x zoom is not over in the first frames', () => {
    const path = glidePath(from, to);
    const ratios = [0, 0.25, 0.5, 0.75].map((u) => path(u + 0.25).k / path(u).k);
    for (const r of ratios) expect(r).toBeCloseTo(ratios[0]!, 9);
  });

  it('keeps one plan point fixed on screen the whole way: the map zooms into it, it does not slide and zoom at once', () => {
    const path = glidePath(from, to);
    const fixed = (c: Camera, p: Pt) => {
      const v = viewOf(c, SCREEN);
      const [x, y] = projector({ angle: c.angle })(p[0], p[1]);
      return [x * v.k + v.x, y * v.k + v.y];
    };
    // The point P with c1 = P - (P - c0) k0 / k1.
    const r = from.k / to.k;
    const P: Pt = [(to.cx - r * from.cx) / (1 - r), (to.cy - r * from.cy) / (1 - r)];
    const at0 = fixed(from, P);
    for (const u of [0.2, 0.5, 0.8, 1]) {
      const at = fixed(path(u), P);
      expect(at[0]).toBeCloseTo(at0[0]!, 6);
      expect(at[1]).toBeCloseTo(at0[1]!, 6);
    }
  });

  it('pans in a straight line when the zoom hardly changes', () => {
    const path = glidePath(from, cam({ cx: 700, cy: 300, k: 1.02 }));
    expect(path(0.5).cx).toBeCloseTo(600, 6);
  });

  it('eases without overshoot: starts gently, is mostly there by 300 ms of 600, ends exactly at 1', () => {
    expect(glideEase(0)).toBe(0);
    expect(glideEase(1)).toBe(1);
    let last = 0;
    for (let p = 0.01; p <= 1; p += 0.01) {
      expect(glideEase(p)).toBeGreaterThanOrEqual(last);
      expect(glideEase(p)).toBeLessThanOrEqual(1);
      last = glideEase(p);
    }
    expect(glideEase(1 / 6)).toBeLessThan(0.35);
    expect(glideEase(0.5)).toBeGreaterThan(0.75);
  });
});
