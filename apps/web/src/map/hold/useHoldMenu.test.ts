import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHoldMenu, type HoldMenuDeps, type HoldMenuState, type LayerRect } from './useHoldMenu';
import type { MapLogClimb } from './useMapLog';

const climb: MapLogClimb = { id: 'c1', wallId: 'w1', wallName: 'Hummingbird', grade: 'V4', hold: '#E02424' };
// A phone-sized layer sitting 100 px down the page, so the offset matters.
const layer: LayerRect = { left: 0, top: 100, width: 390, height: 700 };
// A chip 20 x 14 centred on (200, 400) on the page: (200, 300) in the layer.
const chip = { left: 190, top: 393, width: 20, height: 14 } as DOMRect;
const CHIP_AT: [number, number] = [200, 400];

let state: HoldMenuState;
let clock = 0;
let deps: HoldMenuDeps;
const make = (over: Partial<HoldMenuDeps> = {}) => {
  deps = {
    side: 1,
    climbOf: (id) => (id === 'c1' ? climb : null),
    canFlash: () => true,
    canLog: true,
    onPick: vi.fn(),
    onOpen: vi.fn(),
    onBlocked: vi.fn(),
    feedback: vi.fn(),
    onChange: (s) => (state = s),
    now: () => clock,
    ...over,
  };
  return createHoldMenu(() => deps);
};
const open = (m: ReturnType<typeof make>) => m.onOpen('c1', 'w1', chip, CHIP_AT, layer);
/** The page position of petal i's middle. */
const centre = (i: number): [number, number] => {
  const c = state.menu!.layout.petals[i]!.centre;
  return [CHIP_AT[0] + c[0], CHIP_AT[1] + c[1]];
};

beforeEach(() => {
  state = { menu: null, hover: null, hotClimbId: null };
  clock = 0;
});

describe('createHoldMenu', () => {
  it('opens on the chip, in the layer’s own px, and hides the chip', () => {
    const m = make();
    open(m);
    expect(state.menu?.origin).toEqual([200, 300]);
    expect(state.menu?.grade).toBe('V4');
    expect(state.menu?.wallName).toBe('Hummingbird'); // the map-first flick takes its zone colour from it
    expect(state.menu?.enabled).toEqual([true, true, true]);
    expect(state.hotClimbId).toBe('c1');
    expect(state.hover).toBeNull();
    expect(deps.onOpen).toHaveBeenCalledOnce();
    expect(deps.feedback).toHaveBeenCalledOnce();
  });

  it('follows the finger onto each petal, ticking when the pick changes', () => {
    const m = make();
    open(m);
    [0, 1, 2].forEach((i) => {
      m.onMove(centre(i), layer);
      expect(state.hover).toBe(i);
    });
    // open + three picks
    expect(deps.feedback).toHaveBeenCalledTimes(4);
    m.onMove(centre(2), layer);
    expect(deps.feedback).toHaveBeenCalledTimes(4);
    m.onMove([CHIP_AT[0] + 5, CHIP_AT[1]], layer);
    expect(state.hover).toBeNull();
    expect(deps.feedback).toHaveBeenCalledTimes(4);
  });

  it('releasing on Send picks send, and closes the menu', () => {
    const m = make();
    open(m);
    m.onMove(centre(1), layer);
    m.onEnd(centre(1), layer);
    expect(deps.onPick).toHaveBeenCalledWith('send', climb);
    expect(state.menu).toBeNull();
    expect(state.hotClimbId).toBeNull();
  });

  it('picks again from where the finger lifted, not from the last hover', () => {
    const m = make();
    open(m);
    m.onMove(centre(1), layer);
    m.onEnd(centre(2), layer);
    expect(deps.onPick).toHaveBeenCalledWith('try', climb);
  });

  it('releasing within 40 px of the climb logs nothing', () => {
    const m = make();
    open(m);
    m.onEnd([CHIP_AT[0] + 30, CHIP_AT[1]], layer);
    expect(deps.onPick).not.toHaveBeenCalled();
    expect(state.menu).toBeNull();
  });

  /** Moves from the climb toward petal `i`, `px` far in `steps` moves `ms` apart; returns the last point. */
  const slide = (m: ReturnType<typeof make>, i: number, px: number, steps: number, ms: number): [number, number] => {
    const c = state.menu!.layout.petals[i]!.centre;
    const len = Math.hypot(c[0], c[1]);
    let at: [number, number] = CHIP_AT;
    for (let k = 1; k <= steps; k++) {
      clock += ms;
      at = [CHIP_AT[0] + (c[0] / len) * (px * k) / steps, CHIP_AT[1] + (c[1] / len) * (px * k) / steps];
      m.onMove(at, layer);
    }
    return at;
  };

  it('a quick flick toward Send that lifts within 40 px still logs Send (its speed counts)', () => {
    const m = make();
    open(m);
    const at = slide(m, 1, 30, 3, 8); // 30 px in 24 ms: 1.25 px per ms
    clock += 4;
    m.onEnd(at, layer);
    expect(deps.onPick).toHaveBeenCalledWith('send', climb);
  });

  it('the same 30 px moved slowly, or stopped before lifting, logs nothing', () => {
    const slow = make();
    open(slow);
    slow.onEnd(slide(slow, 1, 30, 3, 40), layer); // 0.25 px per ms
    expect(deps.onPick).not.toHaveBeenCalled();
    const stopped = make();
    open(stopped);
    const at = slide(stopped, 1, 30, 3, 8);
    clock += 60; // rested before lifting
    stopped.onEnd(at, layer);
    expect(deps.onPick).not.toHaveBeenCalled();
  });

  it('a quick flick toward a disabled Flash logs nothing', () => {
    const m = make({ canFlash: () => false });
    open(m);
    const at = slide(m, 0, 30, 3, 8);
    clock += 4;
    m.onEnd(at, layer);
    expect(deps.onPick).not.toHaveBeenCalled();
  });

  it('a cancelled press (null) logs nothing and closes', () => {
    const m = make();
    open(m);
    m.onMove(centre(1), layer);
    m.onEnd(null, layer);
    expect(deps.onPick).not.toHaveBeenCalled();
    expect(state.menu).toBeNull();
  });

  it('Flash is disabled once there are tries, and cannot be picked', () => {
    const m = make({ canFlash: () => false });
    open(m);
    expect(state.menu?.enabled).toEqual([false, true, true]);
    m.onMove(centre(0), layer);
    expect(state.hover).toBeNull();
    m.onEnd(centre(0), layer);
    expect(deps.onPick).not.toHaveBeenCalled();
  });

  it('cannot log: calls onBlocked and opens nothing', () => {
    const m = make({ canLog: false });
    expect(open(m)).toBe(false); // the camera reads it: letting go is not a tap
    expect(deps.onBlocked).toHaveBeenCalledWith(climb);
    expect(state.menu).toBeNull();
    m.onMove([320, 400], layer);
    m.onEnd([320, 400], layer);
    expect(deps.onPick).not.toHaveBeenCalled();
  });

  it('not known yet whether they can log: no menu and no wrong "Sign in", and a short press is still a tap', () => {
    const m = make({ canLog: null });
    expect(open(m)).toBeUndefined();
    expect(deps.onBlocked).not.toHaveBeenCalled();
    expect(state.menu).toBeNull();
  });

  it('a climb the map no longer has opens nothing', () => {
    const m = make({ climbOf: () => null });
    open(m);
    expect(state.menu).toBeNull();
    expect(deps.onBlocked).not.toHaveBeenCalled();
  });

  it('uses the preferred side', () => {
    const m = make({ side: -1 });
    open(m);
    expect(state.menu?.layout.side).toBe(-1);
  });
});
