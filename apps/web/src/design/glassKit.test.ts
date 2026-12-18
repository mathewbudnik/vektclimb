import { accentFor } from '@vekt/shared';
import { describe, expect, it, vi } from 'vitest';
import { HOLD_MS, createPress, createSwallow, pressedAttr, pressScale, type PressState } from './press';
import { MAX_FOLLOW, MAX_STRETCH, MAX_TILT, stretchFor, tiltFor } from './tilt';
import { readGlassOption } from './glassOption';
import { DETENT_FRACTION, detentOffset, snapDetent } from './sheetDetents';
import { menuAccent, wallAccentOf } from './wallAccent';

describe('wallAccentOf', () => {
  it('maps every Silver Street structure to its wall colour', () => {
    expect(wallAccentOf('sst', 'Zone 15')).toBe('turquoise'); // Comp Wall
    expect(wallAccentOf('sst', 'Zone 20')).toBe('turquoise'); // Geo
    expect(wallAccentOf('sst', 'Arch')).toBe('turquoise');
    expect(wallAccentOf('sst', 'Zone 2')).toBe('turquoise'); // Arch's zones
    expect(wallAccentOf('sst', 'Zone 8')).toBe('sky'); // Hummingbird
    expect(wallAccentOf('sst', 'Zone 4')).toBe('sky'); // Wave Wall
    expect(wallAccentOf('sst', 'Portside')).toBe('pearl');
    expect(wallAccentOf('sst', 'Starboard')).toBe('pearl');
  });
  it('reads the shown names too', () => {
    expect(wallAccentOf('sst', 'Pearl Portside')).toBe('pearl');
    expect(wallAccentOf('sst', 'Hummingbird 9')).toBe('sky');
  });
  it('has no accent for an unknown wall or a gym with no colourway', () => {
    expect(wallAccentOf('sst', 'Nowhere')).toBeNull();
    expect(wallAccentOf('memorial', 'Zone 1')).toBeNull();
  });
  it('keeps the lab values', () => {
    expect(accentFor('turquoise')).toBe('#79C1B4');
    expect(accentFor('sky')).toBe('#7FBAD9');
    expect(accentFor('pearl')).toBe('#DBD7D2');
  });
});

describe('menuAccent (the picked row\'s tick and icon in a glass menu)', () => {
  it("is the gym's main wall colour from the shared table, else the app's accent; the setter side keeps its own accent (pink)", () => {
    expect(menuAccent('sst')).toBe(accentFor('turquoise'));
    expect(menuAccent('katy')).toBe(accentFor('maroon'));
    expect(menuAccent('memorial')).toBe('var(--ink-yours-text)');
    expect(menuAccent('sst', true)).toBe('var(--setter-accent, var(--ink-yours-text))');
  });
});

describe('tiltFor (the glass tips toward the finger)', () => {
  it('a press left of centre takes the left edge back, above centre the top edge', () => {
    expect(tiltFor(0, 22, 200, 44)).toEqual({ rx: 0, ry: -MAX_TILT, perspective: 400 });
    expect(tiltFor(200, 22, 200, 44).ry).toBe(MAX_TILT);
    expect(tiltFor(100, 0, 200, 44).rx).toBe(MAX_TILT);
    expect(tiltFor(100, 44, 200, 44).rx).toBe(-MAX_TILT);
  });
  it('the middle does not lean, and a finger past the edge leans no further', () => {
    expect(tiltFor(22, 22, 44, 44)).toMatchObject({ rx: 0, ry: 0 });
    expect(tiltFor(-50, 500, 44, 44)).toMatchObject({ rx: -MAX_TILT, ry: -MAX_TILT });
  });
  it('the perspective follows the size, within 140 to 600 px', () => {
    expect(tiltFor(0, 0, 44, 44).perspective).toBe(140);
    expect(tiltFor(0, 0, 272, 44).perspective).toBe(544);
    expect(tiltFor(0, 0, 900, 50).perspective).toBe(600);
    expect(tiltFor(0, 0, 0, 0)).toEqual({ rx: 0, ry: 0, perspective: 140 });
  });
});

describe('press', () => {
  const setup = (onHold?: () => void) => {
    vi.useFakeTimers();
    const states: PressState[] = [];
    const p = createPress({ onState: (s) => states.push(s), onHold });
    return { p, states };
  };

  it('the poster buttons grow 1.08 down, 1.14 held, and stay still with reduced motion', () => {
    expect(pressScale('up', false)).toBe(1);
    expect(pressScale('down', false)).toBe(1.08);
    expect(pressScale('held', false)).toBe(1.14);
    expect(pressScale('held', true)).toBe(1);
  });

  it('marks the press for the CSS: nothing up, "down", "held"', () => {
    expect(pressedAttr('up')).toBeUndefined();
    expect(pressedAttr('down')).toBe('down');
    expect(pressedAttr('held')).toBe('held');
  });

  it('a quick tap never holds', () => {
    const hold = vi.fn();
    const { p, states } = setup(hold);
    p.press();
    vi.advanceTimersByTime(HOLD_MS - 1);
    expect(p.release()).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(hold).not.toHaveBeenCalled();
    expect(states).toEqual(['down', 'up']);
    vi.useRealTimers();
  });

  it('holds at 350 ms, and the release reports it so the click can be swallowed', () => {
    const hold = vi.fn();
    const { p, states } = setup(hold);
    p.press();
    vi.advanceTimersByTime(HOLD_MS);
    expect(hold).toHaveBeenCalledTimes(1);
    expect(states).toEqual(['down', 'held']);
    expect(p.release()).toBe(true);
    vi.useRealTimers();
  });

  it('without a hold action the control never reaches the held size', () => {
    const { p, states } = setup();
    p.press();
    vi.advanceTimersByTime(2000);
    expect(states).toEqual(['down']);
    expect(p.release()).toBe(false);
    vi.useRealTimers();
  });

  it('a drag past the slop cancels the hold; a small wobble does not', () => {
    const hold = vi.fn();
    const { p } = setup(hold);
    p.press(100, 100);
    p.move(104, 103);
    vi.advanceTimersByTime(HOLD_MS);
    expect(hold).toHaveBeenCalledTimes(1);
    p.release();
    p.press(100, 100);
    p.move(100, 120);
    vi.advanceTimersByTime(HOLD_MS);
    expect(hold).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('cancel (finger leaves) stops the hold', () => {
    const hold = vi.fn();
    const { p } = setup(hold);
    p.press();
    p.cancel();
    vi.advanceTimersByTime(HOLD_MS * 2);
    expect(hold).not.toHaveBeenCalled();
    vi.useRealTimers();
  });
});

describe('createSwallow', () => {
  it('swallows the click that belongs to the pointerup, once', () => {
    vi.useFakeTimers();
    const s = createSwallow();
    s.arm();
    expect(s.take()).toBe(true);
    expect(s.take()).toBe(false);
    vi.useRealTimers();
  });

  it('forgets after the pointerup, so a click elsewhere does not eat the next keyboard Enter', () => {
    vi.useFakeTimers();
    const s = createSwallow();
    s.arm();
    vi.advanceTimersByTime(0);
    expect(s.take()).toBe(false);
    vi.useRealTimers();
  });

  it('dispose drops the pending clear', () => {
    vi.useFakeTimers();
    const s = createSwallow();
    s.arm();
    s.dispose();
    expect(vi.getTimerCount()).toBe(0);
    vi.useRealTimers();
  });
});

describe('snapDetent', () => {
  const vh = 844;
  it('rests where it was let go when it was let go slowly', () => {
    expect(snapDetent(detentOffset('half', vh), 0, vh)).toBe('half');
    expect(snapDetent(detentOffset('full', vh) + 20, 0, vh)).toBe('full');
    expect(snapDetent(detentOffset('small', vh) - 30, 0, vh)).toBe('small');
  });
  it('picks the nearest height between two', () => {
    const half = detentOffset('half', vh);
    const small = detentOffset('small', vh);
    expect(snapDetent(half + (small - half) * 0.4, 0, vh)).toBe('half');
    expect(snapDetent(half + (small - half) * 0.6, 0, vh)).toBe('small');
  });
  it('a fling carries it on: down from half to small, up from half to full', () => {
    const half = detentOffset('half', vh);
    expect(snapDetent(half, 1.5, vh)).toBe('small');
    expect(snapDetent(half, -1.5, vh)).toBe('full');
  });
  it('a hard fling stops at the last height', () => {
    expect(snapDetent(0, -10, vh)).toBe('full');
    expect(snapDetent(detentOffset('small', vh), 10, vh)).toBe('small');
  });
  it('full is at the top, small is lowest', () => {
    expect(detentOffset('full', vh)).toBe(0);
    expect(detentOffset('small', vh)).toBeCloseTo(vh * (DETENT_FRACTION.full - DETENT_FRACTION.small));
  });
});

describe('stretchFor (a press that drags pulls the glass)', () => {
  it('at rest it is flat and in place', () => {
    expect(stretchFor(0, 0, 100, 44)).toEqual({ tx: 0, ty: 0, sx: 1, sy: 1 });
  });
  it('a sideways drag follows the finger, stretches along it and thins across it', () => {
    const s = stretchFor(50, 0, 100, 44);
    expect(s.tx).toBeGreaterThan(0);
    expect(s.sx).toBeGreaterThan(1);
    expect(s.sy).toBeLessThan(1);
  });
  it('never goes past its limits', () => {
    const s = stretchFor(-900, 900, 44, 44);
    expect(Math.abs(s.tx)).toBeLessThanOrEqual(MAX_FOLLOW);
    expect(Math.abs(s.ty)).toBeLessThanOrEqual(MAX_FOLLOW);
    expect(Math.max(s.sx, s.sy)).toBeLessThanOrEqual(1 + MAX_STRETCH);
  });
});

describe('readGlassOption (?glass=a|b)', () => {
  it('the link decides even with no storage, and anything else is a', () => {
    expect(readGlassOption('?glass=b')).toBe('b');
    expect(readGlassOption('?glass=a')).toBe('a');
    expect(readGlassOption('?glass=x')).toBe('a');
    expect(readGlassOption('')).toBe('a');
  });
});
