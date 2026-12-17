import type { Face } from '@vekt/geometry';
import type { LayerStateDTO } from '@vekt/shared';
import gsap from 'gsap';
import { describe, expect, it } from 'vitest';
import type { Camera } from './camera';
import type { CameraHandle } from './useCamera';
import {
  BEATS,
  bandQuad,
  buildLogTimeline,
  endLog,
  placeBand,
  playLog,
  predictLog,
  riseQuad,
  whenWaveHits,
  type LogArgs,
} from './logReaction';

// Stub elements: plain objects gsap can tween, with just enough of the DOM for `points` and attributes.
type Stub = { x: number; y: number; scaleX: number; scaleY: number; opacity: number; attrs: Record<string, string>; setAttribute(k: string, v: string): void; getAttribute(k: string): string | null; removeAttribute(k: string): void };
const stub = (attrs: Record<string, string> = {}, opacity = 1): Stub => ({
  x: 0,
  y: 0,
  scaleX: 1,
  scaleY: 1,
  opacity,
  attrs,
  setAttribute(k, v) {
    this.attrs[k] = v;
  },
  getAttribute(k) {
    return this.attrs[k] ?? null;
  },
  removeAttribute(k) {
    delete this.attrs[k];
  },
});
const el = (attrs?: Record<string, string>, opacity?: number) => stub(attrs, opacity) as unknown as SVGGElement;

const QUAD = '0.0,100.0 40.0,100.0 40.0,60.0 0.0,60.0';
const face = (pts: Face['pts'], key = '0.0'): Face => ({ pts, shade: 0.5, depth: 0, cap: false, key });
const FACES = [face([[0, 100], [40, 100], [40, 60], [0, 60]])];

function camera(): CameraHandle & { calls: Array<{ k?: number; duration: number }> } {
  const calls: Array<{ k?: number; duration: number }> = [];
  const cam = { cx: 0, cy: 0, k: 2, angle: 0 };
  return {
    calls,
    get: () => cam,
    rest: () => cam,
    set: () => {},
    tween(to, o) {
      calls.push({ k: to.k, duration: o.duration });
      return gsap.to({}, { duration: 0 });
    },
    held: () => 0,
    panBy: () => [0, 0],
  };
}

/** A camera that is part-way to wherever it was last sent, like one mid-tween: `get` lags, `rest` is the destination. */
function movingCamera(start: Camera, heading: Camera | null = null) {
  let now = { ...start };
  let target: Camera | null = heading;
  const calls: Array<Partial<Camera> & { duration: number }> = [];
  const cam: CameraHandle & { calls: typeof calls } = {
    calls,
    get: () => now,
    rest: () => target ?? now,
    set: () => {},
    tween(to, o) {
      calls.push({ ...to, duration: o.duration });
      target = { ...(target ?? now), ...to };
      now = { ...now, k: (now.k + target.k) / 2 };
      return gsap.to({}, { duration: 0 });
    },
    held: () => 0,
    panBy: () => [0, 0],
  };
  return cam;
}

function args(over: Partial<LogArgs> = {}) {
  const wallEl = el();
  const shadow = el();
  const bandPolys = [el({ points: QUAD }), el({ points: QUAD }), el({ points: QUAD })];
  const screens = [el({ 'clip-path': 'url(#c)' }, 0), el({ 'clip-path': 'url(#c)' }, 0)];
  const clips = [el()];
  const plates = [el({}, 1)];
  const lead = el({}, 0);
  const trail = el({}, 0);
  const others = [
    { el: el(), dist: 80 },
    { el: el(), dist: 300 },
    { el: el(), dist: 700 },
  ];
  const cam = camera();
  const a: LogArgs = {
    wallEl,
    follow: [shadow],
    faces: FACES,
    holdColor: '#fc28fc',
    claim: false,
    flip: false,
    shareBefore: 0.3,
    shareAfter: 0.6,
    camera: cam,
    others,
    band: bandPolys,
    flood: { screens, clips },
    plates,
    rings: { lead, trail, origin: [20, 80] },
    ...over,
  };
  return { a, wallEl, shadow, bandPolys, screens, clips, plates, lead, trail, others, cam };
}

const get = (e: unknown, p: string) => gsap.getProperty(e as object, p) as number;

describe('BEATS', () => {
  it('are the approved start times', () => {
    expect(BEATS).toEqual({ press: 0, spring: 0.09, band: 0.1, flood: 0.18, wave: 0.26 });
  });
});

describe('buildLogTimeline', () => {
  it('runs between 1.0 and 1.8 s, with or without a flip', () => {
    for (const flip of [false, true]) {
      const { a } = args({ flip });
      const d = buildLogTimeline(a).duration();
      expect(d).toBeGreaterThanOrEqual(1.0);
      expect(d).toBeLessThanOrEqual(1.8);
    }
  });

  it('ends at rest: every transform is the identity and opacity is its resting value', () => {
    const t = args();
    const tl = buildLogTimeline(t.a);
    tl.progress(1, false);
    for (const e of [t.wallEl, t.shadow, ...t.others.map((o) => o.el)]) {
      expect(get(e, 'scaleX')).toBe(1);
      expect(get(e, 'scaleY')).toBe(1);
      expect(get(e, 'y')).toBe(0);
    }
    expect(get(t.plates[0], 'opacity')).toBe(1);
    expect(get(t.lead, 'opacity')).toBe(0);
    expect(get(t.trail, 'opacity')).toBe(0);
    for (const s of t.screens) expect(get(s, 'opacity')).toBe(0); // ebbed back
    for (const c of t.clips) expect(get(c, 'y')).toBe(0);
    // the band ends as the full quad
    for (const p of t.bandPolys) expect(p.getAttribute('points')).toBe(QUAD);
  });

  it('a flip leaves the flood on the faces, unclipped', () => {
    const t = args({ flip: true });
    buildLogTimeline(t.a).progress(1, false);
    for (const s of t.screens) {
      expect(get(s, 'opacity')).toBe(1);
      expect(s.getAttribute('clip-path')).toBeNull();
    }
  });

  it('the band starts flat on the floor of the face and rises', () => {
    const t = args();
    const tl = buildLogTimeline(t.a);
    tl.progress(0, true);
    const [x0, y0, x1, y1, x2, y2, x3, y3] = t.bandPolys[0]!.getAttribute('points')!.split(/[ ,]/).map(Number);
    expect([y0, y1]).toEqual([y2, y3]);
    expect(x0).toBe(x3);
    expect(x1).toBe(x2);
  });

  it('the camera pulses in by 14 % and eases back', () => {
    const t = args();
    buildLogTimeline(t.a).progress(1, false);
    expect(t.cam.calls[0]).toEqual({ k: 2 * 1.14, duration: 0.2 });
    expect(t.cam.calls[1]!.k).toBe(2);
  });

  it('punches in and back out about the camera\'s resting target, not where a glide has got to', () => {
    // A 0.5 s glide to the wall is half done: get() is mid-way, rest() is where it ends.
    const cam = movingCamera({ cx: 0, cy: 0, k: 1.5, angle: 0 }, { cx: 100, cy: 50, k: 2, angle: 0 });
    buildLogTimeline(args({ camera: cam }).a).progress(1, false);
    expect(cam.calls[0]).toEqual({ cx: 100, cy: 50, k: 2 * 1.14, duration: 0.2 });
    expect(cam.calls[1]).toMatchObject({ cx: 100, cy: 50, k: 2 });
  });

  it('two quick logs leave the camera at the rest zoom, not part-way back from the first punch', () => {
    const cam = movingCamera({ cx: 0, cy: 0, k: 2, angle: 0 });
    const first = playLog(args({ camera: cam }).a);
    first.progress(0.1, false); // the punch has started: get() is between 2 and 2.28
    const second = playLog(args({ camera: cam }).a); // ends the first, which sends the camera back to 2
    second.progress(1, false);
    expect(cam.rest().k).toBe(2);
  });

  it('the wave only reaches walls inside its radius, nearer ones first', () => {
    const near = whenWaveHits(80, 330, 1);
    const far = whenWaveHits(300, 330, 1);
    expect(near).toBeLessThan(far);
    expect(whenWaveHits(0, 330, 1)).toBe(0);
    expect(whenWaveHits(330, 330, 1)).toBeCloseTo(1);
    // power2.out inverse: r(t) = R (1 - (1 - t)²)
    expect(330 * (1 - (1 - near) ** 2)).toBeCloseTo(80);
  });
});

describe('playLog', () => {
  it('a second log leaves the first timeline at progress 1', () => {
    const one = args();
    const two = args();
    const first = playLog(one.a);
    first.progress(0.3, true);
    const second = playLog(two.a);
    expect(first.progress()).toBe(1);
    expect(get(one.wallEl, 'scaleY')).toBe(1);
    expect(get(one.others[0]!.el, 'scaleY')).toBe(1);
    expect(second.progress()).toBeLessThan(1);
    endLog();
    expect(second.progress()).toBe(1);
  });

  it('under reduced motion it fades to the end state and moves nothing', () => {
    const t = args({ reduced: true, flip: true });
    const tl = playLog(t.a);
    expect(tl.duration()).toBeCloseTo(0.15);
    expect(t.cam.calls).toHaveLength(0);
    endLog();
    for (const e of [t.wallEl, t.shadow, ...t.others.map((o) => o.el)]) {
      expect(get(e, 'scaleX')).toBe(1);
      expect(get(e, 'y')).toBe(0);
    }
    for (const p of t.bandPolys) expect(p.getAttribute('points')).toBe(QUAD);
    for (const s of t.screens) expect(get(s, 'opacity')).toBe(1);
    expect(get(t.lead, 'opacity')).toBe(0);
  });

  it('reports when it is done, also when interrupted', () => {
    let done = 0;
    const t = args({ onDone: () => done++ });
    playLog(t.a);
    expect(done).toBe(0);
    endLog();
    expect(done).toBe(1);
  });
});

describe('band geometry', () => {
  const pts: Face['pts'] = [[0, 100], [100, 100], [100, 60], [0, 60]];
  it('bandQuad spans 8–92 % of the face height over the t range', () => {
    const q = bandQuad(pts, 0.25, 0.75);
    expect(q[0]![0]).toBeCloseTo(25);
    expect(q[1]![0]).toBeCloseTo(75);
    expect(q[0]![1]).toBeCloseTo(100 - 0.08 * 40);
    expect(q[3]![1]).toBeCloseTo(100 - 0.92 * 40);
  });
  it('riseQuad(0) is flat on the bottom edge and riseQuad(1) is the quad', () => {
    const q = bandQuad(pts, 0.25, 0.75);
    const flat = riseQuad(q, 0);
    expect(flat[2]).toEqual(q[1]);
    expect(flat[3]).toEqual(q[0]);
    expect(riseQuad(q, 1)).toEqual(q);
  });
  it('placeBand picks the visible face nearest the pin, with half-width 7 or 10 units', () => {
    const far = face([[300, 100], [400, 100], [400, 60], [300, 60]], '1.0');
    const near = face([[0, 100], [100, 100], [100, 60], [0, 60]], '0.0');
    const cap: Face = { ...face([[0, 0], [100, 0], [100, 10], [0, 10]], 'c'), cap: true };
    const pin: [number, number] = [50, 80];
    const b = placeBand([far, cap, near], pin, false)!;
    expect(b.faceKey).toBe('0.0');
    expect(b.t0).toBeCloseTo(0.5 - 0.07);
    expect(b.t1).toBeCloseTo(0.5 + 0.07);
    const c = placeBand([near], pin, true)!;
    expect(c.t1 - c.t0).toBeCloseTo(0.2);
    expect(placeBand([cap], pin, false)).toBeNull();
  });
});

describe('predictLog', () => {
  const me = { userId: 'me', crewUserIds: new Set(['me']) };
  const layer = (standings: Array<[string, number]>, holder: string | null = standings[0]?.[0] ?? null): LayerStateDTO => ({
    key: 'w:BASE',
    unit: 'w',
    unitKind: 'wall',
    tier: 'BASE',
    holder: holder ? { userId: holder, displayName: holder } : null,
    heldPct: 0.5,
    contested: false,
    fading: false,
    standings: standings.map(([userId, live]) => ({ userId, displayName: userId, live })),
  });
  const pick = (climbId: string, points: number, isFlash = false, holdColor = '#111111') => ({ climbId, holdColor, points, isFlash });

  it('an open wall is claimed, and takes the climb with the most points as the band', () => {
    const p = predictLog({ picks: [pick('a', 100, false, '#aa0000'), pick('b', 150, false, '#00bb00')], layer: undefined, viewer: me });
    expect(p).toMatchObject({ claim: true, flip: true, climbId: 'b', holdColor: '#00bb00', shareBefore: 0, shareAfter: 1 });
  });
  it('a flash wins a points tie for the band colour', () => {
    const p = predictLog({ picks: [pick('a', 100, false, '#aa0000'), pick('b', 100, true, '#00bb00')], layer: undefined, viewer: me });
    expect(p.climbId).toBe('b');
  });
  it('a tie stays with the holder: it takes strictly more', () => {
    const l = layer([['rival', 300]]);
    expect(predictLog({ picks: [pick('a', 300)], layer: l, viewer: me }).flip).toBe(false);
    const p = predictLog({ picks: [pick('a', 301)], layer: l, viewer: me });
    expect(p).toMatchObject({ flip: true, claim: false });
  });
  it('the batch is predicted as a whole', () => {
    const l = layer([['rival', 300], ['me', 100]]);
    const tie = predictLog({ picks: [pick('a', 100), pick('b', 100)], layer: l, viewer: me });
    expect(tie.flip).toBe(false); // 100 + 200 = 300, a tie
    expect(tie.shareBefore).toBeCloseTo(100 / 301);
    expect(tie.shareAfter).toBeCloseTo(300 / 301);
    const win = predictLog({ picks: [pick('a', 100), pick('b', 100), pick('c', 100)], layer: l, viewer: me });
    expect(win).toMatchObject({ flip: true, claim: false, shareAfter: 1 });
  });
  it('already holding it: no flip, no claim', () => {
    const l = layer([['me', 400], ['rival', 200]]);
    expect(predictLog({ picks: [pick('a', 100)], layer: l, viewer: me })).toMatchObject({ flip: false, claim: false, shareAfter: 1 });
  });
  it('signed out: nothing to predict but the colour', () => {
    const p = predictLog({ picks: [pick('a', 100)], layer: undefined, viewer: { userId: null, crewUserIds: new Set() } });
    expect(p).toMatchObject({ flip: false, claim: false });
  });
});
