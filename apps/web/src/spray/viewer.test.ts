import { describe, expect, it } from 'vitest';
import { VIEW_MAX_SCALE, clampView, fitView, frameView, fromNorm, panBy, pinchView, toNorm, toPhotoPx, toScreen, zoomAt, type View } from './viewer';

const photo = { w: 2048, h: 1536 };
const screen = { w: 390, h: 700 };
const near = (a: number, b: number, d = 1e-9) => expect(Math.abs(a - b)).toBeLessThanOrEqual(d);

describe('fitView', () => {
  it('centres the photo and scales it to the screen width', () => {
    const v = fitView(photo, screen);
    near(v.k, 390 / 2048);
    near(v.x, 0);
    near(v.y, (700 - 1536 * (390 / 2048)) / 2);
  });
  it('fits a tall photo by height', () => {
    const v = fitView({ w: 1000, h: 4000 }, screen);
    near(v.k, 700 / 4000);
    near(v.y, 0);
    near(v.x, (390 - 1000 * (700 / 4000)) / 2);
  });
});

describe('zoomAt', () => {
  it('keeps the photo point under the pointer fixed', () => {
    const fit = fitView(photo, screen);
    const at: [number, number] = [120, 300];
    const before = toPhotoPx(fit, at);
    const v = zoomAt(fit, 2.5, at, photo, screen);
    expect(v.k).toBeGreaterThan(fit.k);
    const after = toPhotoPx(v, at);
    near(after[0], before[0], 1e-6);
    near(after[1], before[1], 1e-6);
    const back = toScreen(v, toPhotoPx(v, at));
    near(back[0], at[0]);
    near(back[1], at[1]);
  });
  it('stops at the fit scale going out and at VIEW_MAX_SCALE going in', () => {
    const fit = fitView(photo, screen);
    expect(zoomAt(fit, 0.1, [200, 300], photo, screen).k).toBeCloseTo(fit.k, 12);
    expect(zoomAt(fit, 1000, [200, 300], photo, screen).k).toBe(VIEW_MAX_SCALE);
  });
});

describe('pinchView', () => {
  it('keeps both photo points under both fingers while the scale is inside its limits', () => {
    const start: View = clampView({ k: 0.5, x: -300, y: -200 }, photo, screen);
    const a0: [number, number] = [100, 300];
    const b0: [number, number] = [200, 300];
    const a1: [number, number] = [60, 340];
    const b1: [number, number] = [260, 340];
    const v = pinchView(start, a0, b0, a1, b1, photo, screen);
    expect(v.k).toBeGreaterThan(start.k);
    const pa = toPhotoPx(start, a0);
    const pb = toPhotoPx(start, b0);
    const sa = toScreen(v, pa);
    const sb = toScreen(v, pb);
    expect(Math.hypot(sa[0] - a1[0], sa[1] - a1[1])).toBeLessThan(0.5);
    expect(Math.hypot(sb[0] - b1[0], sb[1] - b1[1])).toBeLessThan(0.5);
  });
  it('two fingers that do not move leave the view alone', () => {
    const start: View = clampView({ k: 0.6, x: -100, y: -100 }, photo, screen);
    const v = pinchView(start, [100, 300], [200, 300], [100, 300], [200, 300], photo, screen);
    near(v.k, start.k);
    near(v.x, start.x, 1e-6);
    near(v.y, start.y, 1e-6);
  });
  it('fingers on the same spot do not divide by zero', () => {
    const start = fitView(photo, screen);
    const v = pinchView(start, [100, 300], [100, 300], [120, 320], [140, 320], photo, screen);
    expect(Number.isFinite(v.k) && Number.isFinite(v.x) && Number.isFinite(v.y)).toBe(true);
  });
});

describe('clampView and panBy', () => {
  it('holds the scale between fit and VIEW_MAX_SCALE', () => {
    const fit = fitView(photo, screen);
    expect(clampView({ k: 0.0001, x: 0, y: 0 }, photo, screen).k).toBeCloseTo(fit.k, 12);
    expect(clampView({ k: 50, x: 0, y: 0 }, photo, screen).k).toBe(VIEW_MAX_SCALE);
  });
  it('keeps the photo centre on screen', () => {
    const zoomed: View = { k: 1, x: 0, y: 0 };
    const far = panBy(zoomed, 99999, -99999, photo, screen);
    expect(far.x + (photo.w / 2) * far.k).toBeLessThanOrEqual(screen.w);
    expect(far.y + (photo.h / 2) * far.k).toBeGreaterThanOrEqual(0);
    const far2 = panBy(zoomed, -99999, 99999, photo, screen);
    expect(far2.x + (photo.w / 2) * far2.k).toBeGreaterThanOrEqual(0);
    expect(far2.y + (photo.h / 2) * far2.k).toBeLessThanOrEqual(screen.h);
  });
  it('a photo smaller than the screen on an axis stays centred on it', () => {
    const fit = fitView(photo, screen);
    const v = panBy(fit, 50, 80, photo, screen);
    near(v.x, fit.x);
    near(v.y, fit.y);
  });
  it('a normal pan moves by the delta', () => {
    const v: View = { k: 1, x: -900, y: -300 };
    const p = panBy(v, 25, -10, photo, screen);
    expect(p).toEqual({ k: 1, x: -875, y: -310 });
  });
});

describe('coordinates', () => {
  it('toNorm and fromNorm round trip on a non-square photo', () => {
    const n: [number, number] = [0.25, 0.8];
    const px = fromNorm(n, photo);
    near(px[0], 512);
    near(px[1], 1228.8, 1e-9);
    const back = toNorm(px, photo);
    near(back[0], 0.25);
    near(back[1], 0.8);
  });
});

describe('frameView', () => {
  const photo = { w: 2000, h: 1500 };
  const screen = { w: 400, h: 400 };
  const corner = (v: { k: number; x: number; y: number }, n: [number, number]) => toScreen(v, fromNorm(n, photo));
  it('zooms in on a small group and keeps it on screen, below the top buttons', () => {
    const v = frameView(photo, screen, [0.4, 0.4, 0.6, 0.6]);
    expect(v.k).toBeGreaterThan(fitView(photo, screen).k);
    for (const p of [[0.4, 0.4], [0.6, 0.6]] as [number, number][]) {
      const [x, y] = corner(v, p);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(400);
      expect(y).toBeGreaterThanOrEqual(80);
      expect(y).toBeLessThanOrEqual(400 - 16);
    }
  });
  it('a group as wide as the wall is the whole photo, centred', () => {
    expect(frameView(photo, screen, [0, 0, 1, 1])).toEqual(fitView(photo, screen));
  });
  it('never zooms past 1.6 times filling the box, however small the group', () => {
    expect(frameView(photo, screen, [0.5, 0.5, 0.501, 0.501]).k).toBeCloseTo((400 / 1500) * 1.6, 5);
  });
  it('leaves no gap at an edge for holds in a corner', () => {
    const v = frameView(photo, screen, [0, 0, 0.1, 0.1]);
    expect(v.x).toBeLessThanOrEqual(0);
    expect(v.y).toBeLessThanOrEqual(0);
    expect(v.x + photo.w * v.k).toBeGreaterThanOrEqual(screen.w);
    expect(v.y + photo.h * v.k).toBeGreaterThanOrEqual(screen.h);
  });
  it('a tall problem on a phone keeps its top hold below the buttons', () => {
    const wall = { w: 2048, h: 1536 };
    const phone = { w: 390, h: 422 };
    const v = frameView(wall, phone, [0.35, 0.05, 0.65, 0.95]);
    expect(toScreen(v, fromNorm([0.5, 0.05], wall))[1]).toBeGreaterThanOrEqual(56 - 1e-6);
    expect(toScreen(v, fromNorm([0.5, 0.95], wall))[1]).toBeLessThanOrEqual(422);
    expect(v.k).toBeGreaterThanOrEqual(fitView(wall, phone).k);
  });
  it('clampView leaves a framed view as it is', () => {
    const v = frameView(photo, screen, [0, 0, 0.1, 0.1]);
    expect(clampView(v, photo, screen)).toEqual(v);
  });
});
