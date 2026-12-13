import { describe, expect, it } from 'vitest';
import type { Pt } from '../model';
import { CANCEL_PX, HOLD_MOVE_PX, PETAL_REACH_PX, TAP_MAX_MS, holdStep, pickPetal, type HoldEvent, type HoldPhase } from './holdGesture';

const step = (phase: HoldPhase, ev: HoldEvent) => holdStep(phase, ev);

describe('holdStep', () => {
  it('idle: first finger on a chip arms the timer, off a chip is a pan, two fingers is a pinch', () => {
    expect(step('idle', { type: 'down', pointers: 1, onChip: true })).toEqual({ phase: 'pending', effect: 'arm' });
    expect(step('idle', { type: 'down', pointers: 1, onChip: false })).toEqual({ phase: 'pan', effect: 'none' });
    expect(step('idle', { type: 'down', pointers: 2, onChip: true })).toEqual({ phase: 'pinch', effect: 'none' });
    expect(step('idle', { type: 'down', pointers: 3, onChip: false })).toEqual({ phase: 'pinch', effect: 'none' });
  });

  it('pending: small drift stays, big drift becomes a pan', () => {
    expect(step('pending', { type: 'move', dist: 3 })).toEqual({ phase: 'pending', effect: 'none' });
    expect(step('pending', { type: 'move', dist: HOLD_MOVE_PX })).toEqual({ phase: 'pending', effect: 'none' });
    expect(step('pending', { type: 'move', dist: HOLD_MOVE_PX + 0.1 })).toEqual({ phase: 'pan', effect: 'disarm' });
  });

  it('pending: the timer opens the menu', () => {
    expect(step('pending', { type: 'timer' })).toEqual({ phase: 'menu', effect: 'open' });
  });

  it('pending: a second finger is a pinch and clears the timer', () => {
    expect(step('pending', { type: 'down', pointers: 2, onChip: false })).toEqual({ phase: 'pinch', effect: 'disarm' });
  });

  it('pending: lifting the only finger is a tap, cancel clears the timer', () => {
    expect(step('pending', { type: 'up', pointers: 0 })).toEqual({ phase: 'idle', effect: 'tap' });
    expect(step('pending', { type: 'cancel' })).toEqual({ phase: 'idle', effect: 'disarm' });
  });

  it('menu: moving keeps it open, release logs, cancel logs nothing', () => {
    expect(step('menu', { type: 'move', dist: 200 })).toEqual({ phase: 'menu', effect: 'none' });
    expect(step('menu', { type: 'up', pointers: 0 })).toEqual({ phase: 'idle', effect: 'release' });
    expect(step('menu', { type: 'cancel' })).toEqual({ phase: 'idle', effect: 'close' });
  });

  it('menu: a release within TAP_MAX_MS that never drifted past HOLD_MOVE_PX is a slow tap', () => {
    expect(step('menu', { type: 'up', pointers: 0, heldMs: 300, drift: 0 })).toEqual({ phase: 'idle', effect: 'closeTap' });
    expect(step('menu', { type: 'up', pointers: 0, heldMs: TAP_MAX_MS, drift: HOLD_MOVE_PX })).toEqual({ phase: 'idle', effect: 'closeTap' });
  });

  it('menu: a longer hold, or one that drifted, releases as before', () => {
    expect(step('menu', { type: 'up', pointers: 0, heldMs: TAP_MAX_MS + 1, drift: 0 })).toEqual({ phase: 'idle', effect: 'release' });
    expect(step('menu', { type: 'up', pointers: 0, heldMs: 300, drift: HOLD_MOVE_PX + 0.1 })).toEqual({ phase: 'idle', effect: 'release' });
  });

  it('menu: a second finger closes it into a pinch', () => {
    expect(step('menu', { type: 'down', pointers: 2, onChip: false })).toEqual({ phase: 'pinch', effect: 'close' });
  });

  it('pan: a second finger pinches, lifting ends it, cancel ends it', () => {
    expect(step('pan', { type: 'down', pointers: 2, onChip: false })).toEqual({ phase: 'pinch', effect: 'none' });
    expect(step('pan', { type: 'up', pointers: 0 })).toEqual({ phase: 'idle', effect: 'none' });
    expect(step('pan', { type: 'cancel' })).toEqual({ phase: 'idle', effect: 'none' });
  });

  it('pinch: lifting one of two goes back to a pan, lifting all ends it, cancel ends it', () => {
    expect(step('pinch', { type: 'up', pointers: 1 })).toEqual({ phase: 'pan', effect: 'none' });
    expect(step('pinch', { type: 'up', pointers: 0 })).toEqual({ phase: 'idle', effect: 'none' });
    expect(step('pinch', { type: 'cancel' })).toEqual({ phase: 'idle', effect: 'none' });
  });

  it('a late timer does nothing in pan, pinch and idle', () => {
    for (const phase of ['pan', 'pinch', 'idle'] as const) {
      expect(step(phase, { type: 'timer' })).toEqual({ phase, effect: 'none' });
    }
  });
});

describe('pickPetal', () => {
  // Petals at -50, 0, 50 degrees, radius 105 (east side).
  const centres: Pt[] = [-50, 0, 50].map((a) => [Math.cos((a * Math.PI) / 180) * 105, Math.sin((a * Math.PI) / 180) * 105]);
  const all = [true, true, true];

  it('is null inside the cancel zone', () => {
    expect(pickPetal([0, 0], centres, all)).toBeNull();
    expect(pickPetal([CANCEL_PX - 1, 0], centres, all)).toBeNull();
  });

  it('picks the petal under the finger', () => {
    centres.forEach((c, i) => expect(pickPetal(c, centres, all)).toBe(i));
  });

  it('is null when the nearest petal is out of reach', () => {
    expect(pickPetal([105 + PETAL_REACH_PX + 5, 0], centres, all)).toBeNull();
  });

  it('is null on a disabled petal', () => {
    const [first, middle] = centres as [Pt, Pt, Pt];
    expect(pickPetal(middle, centres, [true, false, true])).toBeNull();
    expect(pickPetal(first, centres, [true, false, true])).toBe(0);
  });
});
