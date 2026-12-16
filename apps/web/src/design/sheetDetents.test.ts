// The content gestures' decisions (design/sheetDetents.ts; sheetGestures.ts wires them): Apple Maps' order, the sheet
// first below full height, the content at full, and a pull at the top shrinks, then closes.
import { describe, expect, it } from 'vitest';
import { COAST_DECAY, DRAG_SLOP, STOPPED_MS, WHEEL_GAP_MS, WHEEL_SETTLE_MS, axisOf, coast, detentOffset, dragSplit, flingCloses, releaseVelocity, sheetTakesDrag, snapDetent, wheelStep, type Detent, type WheelBurst } from './sheetDetents';

const vh = 844;

describe('axisOf: a drag picks its axis once it has gone DRAG_SLOP', () => {
  it('waits inside the slop, so a tap with a wobble stays a tap', () => {
    expect(axisOf(0, 0)).toBeNull();
    expect(axisOf(2, -3)).toBeNull();
    expect(axisOf(DRAG_SLOP - 1, 0)).toBeNull();
  });
  it('vertical when the vertical travel is at least the sideways one', () => {
    expect(axisOf(1, -DRAG_SLOP)).toBe('y');
    expect(axisOf(5, 5)).toBe('y');
    expect(axisOf(-8, 3)).toBe('x');
  });
});

describe('sheetTakesDrag: below full the sheet moves first; at full the content scrolls', () => {
  it('half and small take every vertical drag, up or down, wherever the content is', () => {
    for (const d of ['small', 'half'] as Detent[]) {
      expect(sheetTakesDrag(d, -40, true)).toBe(true);
      expect(sheetTakesDrag(d, -40, false)).toBe(true);
      expect(sheetTakesDrag(d, 40, false)).toBe(true);
    }
  });
  it('full takes only a pull down that starts with the content at its top', () => {
    expect(sheetTakesDrag('full', 40, true)).toBe(true);
    expect(sheetTakesDrag('full', 40, false)).toBe(false);
    expect(sheetTakesDrag('full', -40, true)).toBe(false);
  });
});

describe('dragSplit: the sheet follows the finger to full, the rest scrolls the content', () => {
  const half = detentOffset('half', vh);
  it('up from half: the sheet rises first and the content stays', () => {
    expect(dragSplit(half, -100, 0)).toEqual({ y: half - 100, scroll: 0 });
  });
  it('past full the travel scrolls the content, so one drag shows the rows below', () => {
    expect(dragSplit(346, -596, 0)).toEqual({ y: 0, scroll: 250 });
    expect(dragSplit(346, -596, 30)).toEqual({ y: 0, scroll: 280 });
  });
  it('back down in the same drag: the content returns, then the sheet', () => {
    expect(dragSplit(0, 120, 0)).toEqual({ y: 120, scroll: 0 });
    expect(dragSplit(0, -60, 0)).toEqual({ y: 0, scroll: 60 });
  });
});

describe('releaseVelocity: the speed over the last 100 ms of moves', () => {
  it('a flick up: negative, in px per ms', () => {
    const s = [0, 16, 32, 48, 64].map((t, i) => ({ t: 1000 + t, y: 600 - i * 24 }));
    expect(releaseVelocity(s, 1070)).toBeCloseTo(-1.5);
  });
  it('only the moves in the 100 ms before the last one count', () => {
    const s = [{ t: 800, y: 900 }, { t: 1000, y: 600 }, { t: 1050, y: 500 }];
    expect(releaseVelocity(s, 1060)).toBeCloseTo(-2);
  });
  it('a finger that stopped before lifting has no speed', () => {
    expect(releaseVelocity([{ t: 1000, y: 600 }, { t: 1016, y: 560 }], 1016 + STOPPED_MS + 1)).toBe(0);
    expect(releaseVelocity([{ t: 1000, y: 600 }, { t: 1016, y: 560 }], 1300)).toBe(0);
    expect(releaseVelocity([{ t: 1000, y: 600 }], 1010)).toBe(0);
    expect(releaseVelocity([], 1000)).toBe(0);
  });
});

describe('a pull down at the top: shrinks to half, then closes (the grabber’s maths)', () => {
  const full = detentOffset('full', vh);
  const half = detentOffset('half', vh);
  const small = detentOffset('small', vh);
  it('from full, a pull of a third of the screen lets go at half', () => {
    expect(snapDetent(full + vh * 0.33, 0, vh)).toBe('half');
    expect(flingCloses(full + vh * 0.33, 0, vh)).toBe(false);
  });
  it('from half, a pull past the smallest height by 40% of it closes', () => {
    const line = small + vh * 0.26 * 0.4;
    expect(flingCloses(line + 1, 0, vh)).toBe(true);
    expect(flingCloses(line - 1, 0, vh)).toBe(false);
    expect(flingCloses(half + 60, 0, vh)).toBe(false);
  });
  it('a fling down carries: a short pull at speed closes, a slow one does not', () => {
    expect(flingCloses(small, 1.2, vh)).toBe(true);
    expect(flingCloses(small, 0.3, vh)).toBe(true);
    expect(flingCloses(small, 0.15, vh)).toBe(false);
    expect(flingCloses(small, 0, vh)).toBe(false);
  });
  it('the same release closes from further up only when it is faster (rule 2: a flick goes further)', () => {
    expect(flingCloses(half, 0.3, vh)).toBe(false);
    expect(flingCloses(half, 1, vh)).toBe(true);
    expect(flingCloses(full, 1, vh)).toBe(false);
    expect(flingCloses(full, 1.6, vh)).toBe(true);
  });
});

describe('coast: a flick that had reached full carries the content on, slowing like a native scroll', () => {
  it('slows by COAST_DECAY per ms and covers the average speed times the time', () => {
    const c = coast(2, 16);
    expect(c.v).toBeCloseTo(2 * COAST_DECAY ** 16);
    expect(c.dx).toBeCloseTo(((2 + c.v) / 2) * 16);
  });
  it('a 2.6 px/ms flick runs about 1,300 px before it stops', () => {
    let v = 2.6;
    let x = 0;
    let frames = 0;
    while (v !== 0 && frames < 2000) {
      const c = coast(v, 16);
      v = c.v;
      x += c.dx;
      frames++;
    }
    expect(v).toBe(0);
    expect(x).toBeGreaterThan(1100);
    expect(x).toBeLessThan(1400);
  });
  it('works the same upward', () => {
    expect(coast(-1, 16).dx).toBeCloseTo(-coast(1, 16).dx);
  });
});

describe('wheelStep: the sheet moves first, then the content scrolls; a fling never runs into the sheet', () => {
  const run = (detent: Detent, events: { t: number; dy: number; atTop: boolean }[]) => {
    let burst: WheelBurst | null = null;
    let d = detent;
    const out: { to: Detent | null; swallow: boolean }[] = [];
    for (const e of events) {
      const r = wheelStep(burst, d, e);
      burst = r.burst;
      if (r.to) d = r.to;
      out.push({ to: r.to, swallow: r.swallow });
    }
    return { detent: d, out };
  };
  const swipe = (from: number, n: number, dy: number, atTop = true) => Array.from({ length: n }, (_, i) => ({ t: from + i * 16, dy, atTop }));
  it('toward the end at half: full at once, held while the sheet rises, then the same swipe scrolls the content', () => {
    const r = run('half', swipe(0, 30, 40));
    expect(r.detent).toBe('full');
    expect(r.out[0]).toEqual({ to: 'full', swallow: true });
    const held = r.out.filter((o, i) => i > 0 && i * 16 < WHEEL_SETTLE_MS);
    expect(held.every((o) => o.to === null && o.swallow)).toBe(true);
    const after = r.out.filter((_, i) => i * 16 >= WHEEL_SETTLE_MS);
    expect(after.length).toBeGreaterThan(0);
    expect(after.every((o) => o.to === null && !o.swallow)).toBe(true);
  });
  it('a short burst at half only raises the sheet', () => {
    const r = run('half', swipe(0, 6, 40));
    expect(r.out.map((o) => o.to)).toEqual(['full', null, null, null, null, null]);
    expect(r.out.every((o) => o.swallow)).toBe(true);
  });
  it('from small one long swipe goes to half, then full, then scrolls', () => {
    const r = run('small', swipe(0, 50, 40));
    expect(r.out.filter((o) => o.to).map((o) => o.to)).toEqual(['half', 'full']);
    expect(r.out[r.out.length - 1]).toEqual({ to: null, swallow: false });
  });
  it('the next burst at full scrolls the content', () => {
    const r = run('half', [{ t: 0, dy: 40, atTop: true }, { t: WHEEL_SETTLE_MS + WHEEL_GAP_MS + 50, dy: 40, atTop: true }]);
    expect(r.detent).toBe('full');
    expect(r.out[1]).toEqual({ to: null, swallow: false });
  });
  it('toward the top from the top: full to half once per burst, and the next burst half to small', () => {
    const r = run('full', [...swipe(0, 30, -30), ...swipe(1000, 3, -30)]);
    expect(r.out.filter((o) => o.to).map((o) => o.to)).toEqual(['half', 'small']);
    expect(r.detent).toBe('small');
  });
  it('never closes: toward the top at small does nothing', () => {
    expect(run('small', [{ t: 0, dy: -30, atTop: true }]).out[0]).toEqual({ to: null, swallow: false });
  });
  it('a fling back up through the content coasts to a stop at the top, not into the sheet', () => {
    // The burst began 600 px down; its coasting reaches the top and keeps sending events.
    const r = run('full', swipe(0, 40, -60).map((e, i) => ({ ...e, atTop: i >= 10 })));
    expect(r.detent).toBe('full');
    expect(r.out.every((o) => o.to === null && !o.swallow)).toBe(true);
  });
  it('a burst that turns round is a new burst', () => {
    const r = run('full', [{ t: 0, dy: 30, atTop: false }, { t: 16, dy: -30, atTop: true }]);
    expect(r.out.map((o) => o.to)).toEqual([null, 'half']);
  });
  it('a zero delta changes nothing', () => {
    expect(wheelStep(null, 'half', { t: 0, dy: 0, atTop: true })).toEqual({ burst: null, to: null, swallow: false });
  });
});
