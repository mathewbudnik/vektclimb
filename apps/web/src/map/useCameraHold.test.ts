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

/** A stand-in element: on the page unless `isConnected` is set false, keeping the listeners the hook adds to it. */
const element = (id: string) => {
  const on: Record<string, (e: Event) => void> = {};
  return { id, isConnected: true, on, addEventListener: (type: string, fn: (e: Event) => void) => (on[type] = fn) };
};
const chip = element('chip') as unknown as Element;
const floor = element('floor') as unknown as Element;
const ev = (pointerId: number, x: number, y: number, target: Element = chip, type = 'pointerup', extra: object = {}) =>
  ({ pointerId, clientX: x, clientY: y, target, type, timeStamp: performance.now(), pointerType: 'touch', shiftKey: false, button: 0, ...extra }) as never;

function setup(withHold = true, reduced = true, holdable: Element = chip) {
  slots.at = 0;
  const calls = {
    onOpen: vi.fn<(el: Element, at: Pt) => void | false>(),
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
    hold: withHold ? { target: (el) => (el === holdable ? holdable : null), onOpen: calls.onOpen, onMove: calls.onMove, onEnd: calls.onEnd } : undefined,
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

    it('300 ms in place, but the hold was blocked (signed out: a note shows instead of the menu): no tap', () => {
      const t = setup();
      t.onOpen.mockReturnValue(false);
      t.bind.onPointerDown(ev(1, 100, 200));
      vi.advanceTimersByTime(300);
      expect(t.onOpen).toHaveBeenCalledOnce();
      t.bind.onPointerUp(ev(1, 100, 200));
      expect(t.onTap).not.toHaveBeenCalled();
      // The next quick press is a tap again.
      t.bind.onPointerDown(ev(1, 100, 200));
      vi.advanceTimersByTime(100);
      t.bind.onPointerUp(ev(1, 100, 200));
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

// The map must never keep a finger whose lift it missed: kept, every later one-finger pan pinched about it and the camera
// never settled (the map-first HUD stayed hidden for good). e2e/map-lift.spec.ts runs the same in a browser.
describe('a finger whose lift the map missed', () => {
  /** A one-finger pan, 40 px to the right from (200, 400), lifted: how far it moved the camera, and its zoom after. */
  const pan = (t: ReturnType<typeof setup>, id: number) => {
    const c0 = t.handle.get();
    t.bind.onPointerDown(ev(id, 200, 400, floor, 'pointerdown', { isPrimary: true }));
    for (let x = 210; x <= 240; x += 10) t.bind.onPointerMove(ev(id, x, 400, floor, 'pointermove'));
    const c = t.handle.get();
    t.bind.onPointerUp(ev(id, 240, 400, floor));
    return { dcx: +(c.cx - c0.cx).toFixed(6), dcy: +(c.cy - c0.cy).toFixed(6), k: c.k };
  };

  it('ends when a new first finger of its kind goes down: the next pan is one finger', () => {
    const t = setup(false);
    const control = pan(t, 1);
    expect(control.dcx).not.toBe(0);
    // Finger 2's lift never comes. A pan with a new id is the same pan, not a pinch about finger 2.
    t.bind.onPointerDown(ev(2, 100, 600, floor, 'pointerdown', { isPrimary: true }));
    expect(pan(t, 3)).toEqual(control);
    expect(pan(t, 4)).toEqual(control);
  });

  it('a second finger (not primary) still pinches with the first', () => {
    const t = setup(false);
    t.bind.onPointerDown(ev(1, 100, 400, floor, 'pointerdown', { isPrimary: true }));
    t.bind.onPointerDown(ev(2, 200, 400, floor, 'pointerdown', { isPrimary: false }));
    t.bind.onPointerMove(ev(2, 220, 400, floor, 'pointermove'));
    expect(t.paint.mock.lastCall?.[0].k).toBeCloseTo(1.2, 5);
  });

  it('a first mouse press leaves a touch alone', () => {
    const t = setup(false);
    t.bind.onPointerDown(ev(1, 100, 400, floor, 'pointerdown', { isPrimary: true }));
    t.bind.onPointerDown(ev(2, 200, 400, floor, 'pointerdown', { isPrimary: true, pointerType: 'mouse' }));
    t.bind.onPointerMove(ev(2, 220, 400, floor, 'pointermove'));
    expect(t.paint.mock.lastCall?.[0].k).toBeCloseTo(1.2, 5);
  });

  it('ends when its lift is sent to the element it went down on, after a re-render removed it', () => {
    const mark = element('mark');
    const t = setup(true, true, mark as unknown as Element);
    const control = pan(t, 9);
    t.bind.onPointerDown(ev(1, 100, 200, mark as unknown as Element, 'pointerdown', { isPrimary: true }));
    vi.advanceTimersByTime(HOLD_MS);
    expect(t.onOpen).toHaveBeenCalledOnce();
    // Still on the page, the lift bubbles to the map itself: the listener leaves it to the map.
    mark.on.pointerup!({ pointerId: 1, currentTarget: mark } as unknown as Event);
    expect(t.onEnd).not.toHaveBeenCalled();
    mark.isConnected = false;
    mark.on.pointerup!({ pointerId: 1, currentTarget: mark } as unknown as Event);
    // The menu closes and logs nothing; the finger is gone, so a new one pans alone (isPrimary left out: no eviction).
    expect(t.onEnd).toHaveBeenCalledExactlyOnceWith(null);
    expect(t.onTap).not.toHaveBeenCalled();
    t.bind.onPointerDown(ev(3, 200, 400, floor, 'pointerdown'));
    for (let x = 210; x <= 240; x += 10) t.bind.onPointerMove(ev(3, x, 400, floor, 'pointermove'));
    expect(t.paint.mock.lastCall?.[0].k).toBe(control.k);
  });

  it('a finger lost mid-pan settles the camera', () => {
    const t = setup(false);
    t.bind.onPointerDown(ev(1, 200, 400, floor, 'pointerdown', { isPrimary: true }));
    for (let x = 210; x <= 240; x += 10) t.bind.onPointerMove(ev(1, x, 400, floor, 'pointermove'));
    expect(t.paint.mock.lastCall?.[1]).toBe(false);
    // Lost: a new first finger lets go of finger 1 before it starts.
    t.bind.onPointerDown(ev(2, 300, 300, floor, 'pointerdown', { isPrimary: true }));
    expect(t.paint.mock.lastCall?.[1]).toBe(true);
    expect(t.onTap).not.toHaveBeenCalled();
  });
});

describe('a press on the map holds it still', () => {
  it('stops a glide that has not drawn its first frame yet', () => {
    // GSAP calls a new tween inactive until its first tick: a press in that frame used to leave it running, so the map
    // turned or zoomed under the finger and redrew its marks away from under it.
    const t = setup(false, false);
    const start = t.handle.get();
    t.handle.tween({ cx: start.cx + 400 }, { duration: 1, ease: 'none' });
    expect(t.handle.rest().cx).toBe(start.cx + 400);
    t.bind.onPointerDown(ev(1, 100, 200, floor, 'pointerdown', { isPrimary: true }));
    expect(t.handle.rest().cx).toBe(start.cx);
  });

  it('says how many pointers it holds, for a redraw that must wait for them', () => {
    const t = setup(false);
    expect(t.handle.held()).toBe(0);
    t.bind.onPointerDown(ev(1, 100, 200, floor, 'pointerdown', { isPrimary: true }));
    t.bind.onPointerDown(ev(2, 150, 260, floor, 'pointerdown'));
    expect(t.handle.held()).toBe(2);
    t.bind.onPointerUp(ev(2, 150, 260, floor));
    t.bind.onPointerUp(ev(1, 100, 200, floor));
    expect(t.handle.held()).toBe(0);
  });
});
