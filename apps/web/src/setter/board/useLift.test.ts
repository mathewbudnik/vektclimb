import { describe, expect, it } from 'vitest';
import { liftStep, liftTarget, type LiftEvent, type LiftPhase } from './useLift';

const chips = [
  { key: 'a', x: 100, y: 100, w: 31 },
  { key: 'b', x: 131, y: 100, w: 31 },
  { key: 'c', x: 162, y: 100, w: 31 },
];

describe('the boulder a lifted one is dropped on', () => {
  it('is the nearest chip in range', () => {
    expect(liftTarget({ x: 128, y: 104 }, chips, 'a')).toBe('b');
    expect(liftTarget({ x: 150, y: 100 }, chips, 'a')).toBe('c');
  });

  it('is nothing out of range: further than 30 px, or 0.9 of a wider chip’s width', () => {
    expect(liftTarget({ x: 131, y: 131 }, chips, 'a')).toBeNull();
    const wide = [{ key: 'w', x: 0, y: 0, w: 50 }];
    expect(liftTarget({ x: 44, y: 0 }, wide, 'a')).toBe('w');
    expect(liftTarget({ x: 46, y: 0 }, wide, 'a')).toBeNull();
  });

  it('is never the lifted chip itself', () => {
    expect(liftTarget({ x: 120, y: 100 }, chips, 'a')).toBe('b');
    expect(liftTarget({ x: 100, y: 100 }, [chips[0]!], 'a')).toBeNull();
  });

  it('is nothing while the finger is nearer the lifted chip’s own place than any other, so letting go there swaps nothing', () => {
    // At 390 px neighbours in a section sit about 29 px apart: inside the 30 px reach of each other's centres.
    const close = [
      { key: 'a', x: 100, y: 100, w: 31 },
      { key: 'b', x: 129, y: 100, w: 31 },
    ];
    expect(liftTarget({ x: 100, y: 100 }, close, 'a')).toBeNull();
    expect(liftTarget({ x: 110, y: 100 }, close, 'a')).toBeNull();
  });

  it('is the neighbour once the finger is clearly past the midpoint toward it', () => {
    const close = [
      { key: 'a', x: 100, y: 100, w: 31 },
      { key: 'b', x: 129, y: 100, w: 31 },
    ];
    expect(liftTarget({ x: 120, y: 100 }, close, 'a')).toBe('b');
  });
});

/** Runs a press through the steps; answers the phase it ends in and each step's effect. */
const press = (events: LiftEvent[]) => {
  let phase: LiftPhase = 'idle';
  const effects = events.map((ev) => {
    const r = liftStep(phase, ev, 8);
    phase = r.phase;
    return r.effect;
  });
  return { phase, effects };
};

describe('a press on a boulder', () => {
  it('lifts when it stays within 8 px until the hold fires', () => {
    expect(press([{ type: 'down' }, { type: 'move', dist: 7 }, { type: 'timer' }])).toEqual({ phase: 'lifted', effects: ['arm', 'hold', 'lift'] });
  });

  it('is the map’s once it drifts past 8 px: the hold never fires after that', () => {
    expect(press([{ type: 'down' }, { type: 'move', dist: 9 }, { type: 'timer' }, { type: 'move', dist: 40 }, { type: 'up' }])).toEqual({
      phase: 'idle',
      effects: ['arm', 'pan', 'none', 'none', 'none'],
    });
  });

  it('is a tap when it lets go before the hold', () => {
    expect(press([{ type: 'down' }, { type: 'move', dist: 3 }, { type: 'up' }])).toEqual({ phase: 'idle', effects: ['arm', 'hold', 'tap'] });
  });

  it('carries the boulder once lifted, and drops it where it lets go', () => {
    expect(press([{ type: 'down' }, { type: 'timer' }, { type: 'move', dist: 60 }, { type: 'up' }])).toEqual({ phase: 'idle', effects: ['arm', 'lift', 'drag', 'drop'] });
  });

  it('puts the boulder back, swapping nothing, when the press is cancelled or a second finger lands', () => {
    expect(press([{ type: 'down' }, { type: 'timer' }, { type: 'cancel' }])).toEqual({ phase: 'idle', effects: ['arm', 'lift', 'putBack'] });
    expect(press([{ type: 'down' }, { type: 'cancel' }, { type: 'timer' }])).toEqual({ phase: 'idle', effects: ['arm', 'disarm', 'none'] });
  });
});
