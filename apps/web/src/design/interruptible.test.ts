import { motionValue } from 'motion/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOUSE_SPRING, SpringTrack, flightOf, isSpringing, springAt, springTo, stopSpring, watchFlight, type Flight, type Spring } from './interruptible';

/** The same spring stepped numerically (semi-implicit Euler, 0.01 ms steps), to check the closed form. */
function integrate(d0: number, v0: number, t: number, { stiffness: k, damping: c, mass: m = 1 }: Spring) {
  let d = d0;
  let v = v0;
  const h = 1e-5;
  for (let s = 0; s < t; s += h) {
    v += ((-k * d - c * v) / m) * h;
    d += v * h;
  }
  return { d, v };
}

describe('springAt', () => {
  for (const [name, spring] of [
    ['house (just under critical)', HOUSE_SPRING],
    ['bouncy', { stiffness: 520, damping: 17 }],
    ['critical', { stiffness: 100, damping: 20 }],
    ['overdamped', { stiffness: 100, damping: 40 }],
  ] as const) {
    it(`starts where it is, at the speed it has, and follows the physics: ${name}`, () => {
      const at0 = springAt(-300, 1200, 0, spring);
      expect(at0.d).toBeCloseTo(-300, 9);
      expect(at0.v).toBeCloseTo(1200, 6);
      for (const t of [0.05, 0.15, 0.4]) {
        const exact = springAt(-300, 1200, t, spring);
        const num = integrate(-300, 1200, t, spring);
        expect(exact.d).toBeCloseTo(num.d, 0);
        expect(exact.v).toBeCloseTo(num.v, -1);
      }
    });
  }

  it('the house spring is still for the eye by about 260 ms', () => {
    expect(Math.abs(springAt(-1, 0, 0.26, HOUSE_SPRING).d)).toBeLessThan(0.02);
  });
});

describe('SpringTrack: closing while it opens', () => {
  it('turns round from where it is: no jump in position, and it heads back at once', () => {
    const t = new SpringTrack(0);
    t.retarget(1, 0);
    const before = t.sample(90);
    expect(before.x).toBeGreaterThan(0.1);
    expect(before.x).toBeLessThan(0.9);
    t.retarget(0, 90);
    const after = t.sample(90);
    expect(after.x).toBeCloseTo(before.x, 9);
    expect(after.v).toBe(0);
    // every frame from here on is closer to shut than the one before, until it rests
    let last = before.x;
    for (let ms = 94; ms <= 400; ms += 4) {
      const x = t.sample(ms).x;
      expect(x).toBeLessThanOrEqual(last + 1e-3) /* 0.07 % past shut is not seen */;
      last = x;
    }
    expect(t.sample(900).x).toBeCloseTo(0, 2);
  });

  it('a new target further the same way keeps its speed (no stall)', () => {
    const t = new SpringTrack(0);
    t.retarget(100, 0);
    const before = t.sample(60);
    t.retarget(200, 60);
    expect(t.sample(60).v).toBeCloseTo(before.v, 9);
  });

  it('comes to rest exactly on the target and reports done', () => {
    const t = new SpringTrack(400);
    t.retarget(0, 1000);
    expect(t.sample(1000 + 2000)).toEqual({ x: 0, v: 0, done: true });
  });

  it('a given speed replaces its own (a finger let go moving)', () => {
    const t = new SpringTrack(200);
    t.retarget(0, 0, -900);
    expect(t.sample(0).v).toBe(-900);
    expect(t.sample(40).x).toBeLessThan(200 - 900 * 0.04 * 0.6);
  });
});

describe('springTo', () => {
  let frames: ((t: number) => void)[] = [];
  let clock = 0;
  const step = (ms: number) => {
    for (let i = 0; i < ms / 16; i++) {
      clock += 16;
      const now = frames;
      frames = [];
      now.forEach((f) => f(clock));
    }
  };
  beforeEach(() => {
    frames = [];
    clock = 0;
    vi.stubGlobal('requestAnimationFrame', (f: (t: number) => void) => (frames.push(f), frames.length));
    vi.stubGlobal('cancelAnimationFrame', () => (frames = []));
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('moves the value and calls onDone once it rests there', () => {
    const v = motionValue(0);
    const done = vi.fn();
    springTo(v, 100, { onDone: done });
    step(160);
    expect(v.get()).toBeGreaterThan(40);
    expect(done).not.toHaveBeenCalled();
    step(1500);
    expect(v.get()).toBe(100);
    expect(done).toHaveBeenCalledTimes(1);
    expect(isSpringing(v)).toBe(false);
  });

  it('a second call turns the same spring round; the first onDone never fires', () => {
    const v = motionValue(0);
    const opened = vi.fn();
    springTo(v, 100, { onDone: opened });
    step(96);
    const mid = v.get();
    springTo(v, 0);
    step(16);
    expect(v.get()).toBeLessThan(mid);
    expect(mid - v.get()).toBeLessThan(15);
    step(1500);
    expect(v.get()).toBe(0);
    expect(opened).not.toHaveBeenCalled();
  });

  it('clamp keeps a fling into the end from passing it', () => {
    const v = motionValue(300);
    let least = Infinity;
    v.on('change', (x) => (least = Math.min(least, x)));
    springTo(v, 0, { velocity: -6000, clamp: [0, 1000] });
    step(1500);
    expect(least).toBe(0);
    expect(v.get()).toBe(0);
  });

  it('reduced motion jumps there and is done', () => {
    const v = motionValue(0);
    const done = vi.fn();
    springTo(v, 1, { reduced: true, onDone: done });
    expect(v.get()).toBe(1);
    expect(done).toHaveBeenCalled();
  });

  it('stopSpring leaves it where it is', () => {
    const v = motionValue(0);
    springTo(v, 100);
    step(64);
    const at = v.get();
    stopSpring(v);
    step(500);
    expect(v.get()).toBe(at);
  });

  it('hands out the whole move at its first frame, and the value follows it', () => {
    const v = motionValue(0);
    const heard: (Flight | null)[] = [];
    watchFlight(v, (f) => heard.push(f));
    springTo(v, 100);
    expect(heard).toHaveLength(0); // it sets off with the first frame, not the call
    step(16);
    const f = heard[0]!;
    expect(f.at(f.until)).toBe(100);
    step(64);
    expect(v.get()).toBeCloseTo(f.at(clock), 6);
    step(1500);
    expect(heard.at(-1)).toBeNull();
    expect(flightOf(v)).toBeUndefined();
  });

  it('a page that was busy between the call and the first frame does not make it jump', () => {
    const v = motionValue(0);
    springTo(v, 100);
    clock += 250; // React building the sheet
    step(16);
    expect(v.get()).toBeLessThan(10);
  });

  it('a page that stalls mid-move does not stall the move: a finger picks it up where it is drawn', () => {
    const v = motionValue(0);
    springTo(v, 100);
    step(32);
    const f = flightOf(v)!;
    clock += 60; // no page frame for 60 ms; the compositor kept going
    stopSpring(v);
    expect(v.get()).toBeCloseTo(f.at(clock), 6);
    expect(v.get()).toBeGreaterThan(20);
  });

  it('turned round, the new move starts where the old one was', () => {
    const v = motionValue(0);
    springTo(v, 100);
    step(64);
    const before = flightOf(v)!.at(clock);
    springTo(v, 0);
    const back = flightOf(v)!;
    expect(back.at(clock)).toBeCloseTo(before, 6);
    expect(back.at(back.until)).toBe(0);
  });
});
