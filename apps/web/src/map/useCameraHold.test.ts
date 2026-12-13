// Press-and-hold in the camera hook. There is no DOM in these tests (the folder's others run in node too), so React's
// hooks are swapped for a tiny stand-in that keeps each ref where the hook left it, and the pointer events are plain objects.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pt } from './model';

const slots = vi.hoisted(() => ({ list: [] as unknown[], at: 0 }));
vi.mock('react', () => ({
  useRef: (init: unknown) => (slots.list[slots.at] ??= { current: init }) && slots.list[slots.at++],
  useMemo: (fn: () => unknown) => (slots.list[slots.at] ??= { value: fn() }) && (slots.list[slots.at++] as { value: unknown }).value,
  useEffect: () => {},
}));

import { HOLD_MS } from './hold/holdGesture';
import { useCamera } from './useCamera';

const chip = { id: 'chip' } as unknown as Element;
const floor = { id: 'floor' } as unknown as Element;
const ev = (pointerId: number, x: number, y: number, target: Element = chip, type = 'pointerup', extra: object = {}) =>
  ({ pointerId, clientX: x, clientY: y, target, type, timeStamp: performance.now(), pointerType: 'touch', shiftKey: false, button: 0, ...extra }) as never;

function setup(withHold = true, reduced = true) {
  slots.at = 0;
  const calls = {
    onOpen: vi.fn<(el: Element, at: Pt) => void>(),
    onMove: vi.fn<(at: Pt) => void>(),
    onEnd: vi.fn<(at: Pt | null) => void>(),
    onTap: vi.fn(),
    paint: vi.fn(),
  };
  const viewport = { getBoundingClientRect: () => ({ left: 0, top: 0 }), setPointerCapture: vi.fn(), querySelectorAll: () => [] };
  const { bind, handle } = useCamera({
    viewportRef: { current: viewport as never },
    screen: [400, 800],
    limitsAt: () => ({ world: [-2000, -2000, 2000, 2000], min: 0.1 }),
    paint: calls.paint,
    wallOf: () => null,
    onTap: calls.onTap,
    enabled: true,
    reduced,
    home: 0,
    hold: withHold ? { target: (el) => (el === chip ? chip : null), onOpen: calls.onOpen, onMove: calls.onMove, onEnd: calls.onEnd } : undefined,
  });
  return { bind, handle, viewport, ...calls };
}

beforeEach(() => {
  slots.list = [];
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe('press-and-hold in useCamera', () => {
  it('opens after HOLD_MS, is not a tap, and ends with the release point', () => {
    const t = setup();
    t.bind.onPointerDown(ev(1, 100, 200));
    vi.advanceTimersByTime(HOLD_MS - 1);
    expect(t.onOpen).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(t.onOpen).toHaveBeenCalledOnce();
    expect(t.onOpen).toHaveBeenCalledWith(chip, [100, 200]);
    expect(t.viewport.setPointerCapture).toHaveBeenCalledWith(1);
    t.bind.onPointerMove(ev(1, 130, 160));
    expect(t.onMove).toHaveBeenCalledWith([130, 160]);
    expect(t.paint).not.toHaveBeenCalled();
    t.bind.onPointerUp(ev(1, 140, 150));
    expect(t.onEnd).toHaveBeenCalledWith([140, 150]);
    expect(t.onTap).not.toHaveBeenCalled();
  });

  it('a quick press and release is a tap and never opens', () => {
    const t = setup();
    t.bind.onPointerDown(ev(1, 100, 200));
    vi.advanceTimersByTime(100);
    t.bind.onPointerUp(ev(1, 100, 200));
    expect(t.onTap).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(500);
    expect(t.onOpen).not.toHaveBeenCalled();
    expect(t.onEnd).not.toHaveBeenCalled();
  });

  describe('a slow tap (menu open, released within TAP_MAX_MS without drifting)', () => {
    it('300 ms in place: closes the menu as a cancel and taps, logs nothing', () => {
      const t = setup();
      t.bind.onPointerDown(ev(1, 100, 200));
      vi.advanceTimersByTime(300);
      expect(t.onOpen).toHaveBeenCalledOnce();
      t.bind.onPointerUp(ev(1, 100, 200));
      expect(t.onEnd).toHaveBeenCalledExactlyOnceWith(null);
      expect(t.onTap).toHaveBeenCalledOnce();
    });

    it('600 ms in place: a plain release at the centre, no tap', () => {
      const t = setup();
      t.bind.onPointerDown(ev(1, 100, 200));
      vi.advanceTimersByTime(600);
      t.bind.onPointerUp(ev(1, 100, 200));
      expect(t.onEnd).toHaveBeenCalledExactlyOnceWith([100, 200]);
      expect(t.onTap).not.toHaveBeenCalled();
    });

    it('300 ms slid to a petal: releases there, no tap', () => {
      const t = setup();
      t.bind.onPointerDown(ev(1, 100, 200));
      vi.advanceTimersByTime(250);
      t.bind.onPointerMove(ev(1, 190, 170));
      vi.advanceTimersByTime(50);
      t.bind.onPointerUp(ev(1, 190, 170));
      expect(t.onEnd).toHaveBeenCalledExactlyOnceWith([190, 170]);
      expect(t.onTap).not.toHaveBeenCalled();
    });

    it('300 ms moved 30 px and back to the centre: no tap', () => {
      const t = setup();
      t.bind.onPointerDown(ev(1, 100, 200));
      vi.advanceTimersByTime(250);
      t.bind.onPointerMove(ev(1, 130, 200));
      t.bind.onPointerMove(ev(1, 100, 200));
      vi.advanceTimersByTime(50);
      t.bind.onPointerUp(ev(1, 100, 200));
      expect(t.onEnd).toHaveBeenCalledExactlyOnceWith([100, 200]);
      expect(t.onTap).not.toHaveBeenCalled();
    });
  });

  it('a press that moves 12 px pans and never opens', () => {
    const t = setup();
    t.bind.onPointerDown(ev(1, 100, 200));
    t.bind.onPointerMove(ev(1, 108, 200));
    expect(t.paint).not.toHaveBeenCalled();
    t.bind.onPointerMove(ev(1, 112, 200));
    expect(t.paint).toHaveBeenCalled();
    vi.advanceTimersByTime(300);
    expect(t.onOpen).not.toHaveBeenCalled();
    t.bind.onPointerUp(ev(1, 112, 200));
    expect(t.onTap).not.toHaveBeenCalled();
    expect(t.onEnd).not.toHaveBeenCalled();
  });

  it('a second finger while the menu is open closes it with null', () => {
    const t = setup();
    t.bind.onPointerDown(ev(1, 100, 200));
    vi.advanceTimersByTime(HOLD_MS);
    t.bind.onPointerDown(ev(2, 200, 300, floor));
    expect(t.onEnd).toHaveBeenCalledExactlyOnceWith(null);
    t.bind.onPointerUp(ev(2, 200, 300, floor));
    t.bind.onPointerUp(ev(1, 100, 200));
    expect(t.onEnd).toHaveBeenCalledOnce();
    expect(t.onTap).not.toHaveBeenCalled();
  });

  it('pointercancel while the menu is open closes it with null', () => {
    const t = setup();
    t.bind.onPointerDown(ev(1, 100, 200));
    vi.advanceTimersByTime(HOLD_MS);
    t.bind.onPointerCancel(ev(1, 100, 200, chip, 'pointercancel'));
    expect(t.onEnd).toHaveBeenCalledExactlyOnceWith(null);
    expect(t.onTap).not.toHaveBeenCalled();
  });

  it('a press on bare floor never arms the hold', () => {
    const t = setup();
    t.bind.onPointerDown(ev(1, 100, 200, floor));
    vi.advanceTimersByTime(500);
    expect(t.onOpen).not.toHaveBeenCalled();
    t.bind.onPointerUp(ev(1, 100, 200, floor));
    expect(t.onTap).toHaveBeenCalledOnce();
  });

  it('without a hold option a 300 ms press still taps', () => {
    const t = setup(false);
    t.bind.onPointerDown(ev(1, 100, 200));
    vi.advanceTimersByTime(300);
    t.bind.onPointerUp(ev(1, 100, 200));
    expect(t.onTap).toHaveBeenCalledOnce();
    expect(t.viewport.setPointerCapture).not.toHaveBeenCalled();
  });

  describe.each([
    ['a hold past TAP_MAX_MS (plain cancel)', 600],
    ['a 300 ms slow tap', 300],
  ])('settles the camera after %s that stopped a tween', (_name, heldMs) => {
    it('ends with a settled paint', () => {
      const t = setup(true, false);
      // Seek the tween by hand: its onUpdate paints the camera unsettled, whatever gsap's clock is doing.
      t.handle.tween({ cx: 600 }, { duration: 1, ease: 'none' }).progress(0.2);
      expect(t.paint).toHaveBeenLastCalledWith(expect.anything(), false, false);
      t.bind.onPointerDown(ev(1, 100, 200));
      vi.advanceTimersByTime(heldMs);
      t.bind.onPointerUp(ev(1, 100, 200));
      expect(t.paint.mock.lastCall?.[1]).toBe(true);
    });
  });

  it('pinches from where finger 1 slid to during the menu', () => {
    const t = setup();
    t.bind.onPointerDown(ev(1, 100, 200));
    vi.advanceTimersByTime(HOLD_MS);
    t.bind.onPointerMove(ev(1, 160, 200));
    t.bind.onPointerDown(ev(2, 260, 200, floor));
    t.bind.onPointerMove(ev(2, 280, 200, floor));
    // 100 px apart became 120: the camera zooms by 1.2 from its start (k 1).
    expect(t.paint.mock.lastCall?.[0].k).toBeCloseTo(1.2, 5);
  });

  it('only the primary mouse button arms a hold', () => {
    const t = setup();
    t.bind.onPointerDown(ev(1, 100, 200, chip, 'pointerdown', { pointerType: 'mouse', button: 2 }));
    vi.advanceTimersByTime(500);
    expect(t.onOpen).not.toHaveBeenCalled();
    t.bind.onPointerUp(ev(1, 100, 200));
    t.bind.onPointerDown(ev(1, 100, 200, chip, 'pointerdown', { pointerType: 'mouse', button: 0 }));
    vi.advanceTimersByTime(HOLD_MS);
    expect(t.onOpen).toHaveBeenCalledOnce();
  });
});
