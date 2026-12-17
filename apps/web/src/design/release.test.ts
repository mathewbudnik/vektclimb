import { describe, expect, it } from 'vitest';
import { DECELERATION, GLIDE_STOP, addSample, glide, pickSnap, project, releaseVelocity } from './release';

describe('releaseVelocity: the finger’s speed as it lifts, not the drag’s average', () => {
  it('a flick after a long pause is a flick', () => {
    // rests 300 ms at 600, then 60 px up in 48 ms
    const s: { t: number; y: number }[] = [];
    addSample(s, 0, 600);
    addSample(s, 300, 600);
    for (let i = 1; i <= 4; i++) addSample(s, 300 + i * 12, 600 - i * 15);
    expect(releaseVelocity(s, 348)).toBeCloseTo(-60 / 48, 1);
    // what the old grabber measured: the whole drag's distance over its whole time
    expect(Math.abs(-60 / 348)).toBeLessThan(0.2);
  });
  it('a finger that stopped before lifting has no speed', () => {
    const s = [
      { t: 0, y: 600 },
      { t: 16, y: 560 },
    ];
    expect(releaseVelocity(s, 80)).toBe(0);
  });
  it('addSample keeps only the last 100 ms (and at least two)', () => {
    const s: { t: number; y: number }[] = [];
    for (let t = 0; t <= 500; t += 10) addSample(s, t, t);
    expect(s[0]!.t).toBeGreaterThanOrEqual(400);
  });
});

describe('project: where a release would glide to', () => {
  it('is Apple’s v · r / (1 − r): about 500 ms of the speed at the scroll rate', () => {
    expect(project(1)).toBeCloseTo(499);
    expect(project(-2, DECELERATION.map)).toBeCloseTo(-498);
    expect(project(0)).toBe(0);
  });
});

describe('pickSnap: a fast flick goes further than a slow drag', () => {
  const points = [0, 400, 800];
  it('let go still, it lands on the nearest point', () => {
    expect(pickSnap(points, 380, 0)).toBe(1);
    expect(pickSnap(points, 620, 0)).toBe(2);
  });
  it('the same place, let go moving, lands further on', () => {
    expect(pickSnap(points, 380, 0.5)).toBe(2);
    expect(pickSnap(points, 380, -0.5)).toBe(0);
  });
  it('a slow drag carries less than a flick', () => {
    expect(pickSnap(points, 380, 0.1)).toBe(1);
    expect(pickSnap(points, 380, 1.5)).toBe(2);
  });
});

describe('glide: a free glide that starts at the finger’s speed', () => {
  it('starts at exactly the release speed (no jump ahead of the finger)', () => {
    for (const v of [0.3, 1, 3]) {
      const g = glide(v);
      const p = 1e-4;
      const start = (g.distance * g.ease(p)) / (g.ms * p);
      expect(start).toBeCloseTo(v, 2);
    }
  });
  it('ends at rest: the last bit is slower than GLIDE_STOP', () => {
    const g = glide(2);
    const p = 1 - 1e-4;
    const end = (g.distance * (g.ease(1) - g.ease(p))) / (g.ms * (1 - p));
    expect(end).toBeLessThanOrEqual(GLIDE_STOP * 1.01);
    expect(g.ease(0)).toBe(0);
    expect(g.ease(1)).toBe(1);
  });
  it('goes further and longer the faster it was let go', () => {
    const slow = glide(0.3);
    const fast = glide(2);
    expect(fast.distance).toBeGreaterThan(slow.distance * 5);
    expect(fast.ms).toBeGreaterThan(slow.ms);
    expect(fast.distance).toBeLessThan(project(2, DECELERATION.map));
  });
  it('below GLIDE_STOP there is no glide', () => {
    expect(glide(0.01).distance).toBe(0);
    expect(glide(-0.01).ms).toBe(0);
  });
});
