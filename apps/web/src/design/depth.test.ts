import { describe, expect, it, vi } from 'vitest';
import { DIM, PUSH_BACK, backdropFor, deepest, setDepth, sheetDepth, subscribeDepth } from './depth';
import { detentOffset } from './sheetDetents';

const vh = 844;

describe('sheetDepth: a sheet counts by how much of the screen it covers', () => {
  it('0 at its smallest height and below, 1 at full', () => {
    expect(sheetDepth(detentOffset('small', vh), vh, false)).toBe(0);
    expect(sheetDepth(detentOffset('small', vh) + 100, vh, false)).toBe(0);
    expect(sheetDepth(detentOffset('full', vh), vh, false)).toBe(1);
  });
  it('half is under halfway: the map under it stays usable', () => {
    const half = sheetDepth(detentOffset('half', vh), vh, false);
    expect(half).toBeGreaterThan(0.3);
    expect(half).toBeLessThan(0.5);
  });
  it('a side panel on a wide screen does not push the map back', () => {
    expect(sheetDepth(0, vh, true)).toBe(0);
  });
});

describe('backdropFor', () => {
  it('nothing open: the screen is as it was', () => {
    expect(backdropFor(0, false)).toEqual({ scale: 1, dim: 0 });
  });
  it('the deeper the surface, the further back and darker the screen', () => {
    expect(backdropFor(1, false)).toEqual({ scale: 1 - PUSH_BACK, dim: DIM });
    expect(backdropFor(0.5, false).scale).toBeGreaterThan(backdropFor(1, false).scale);
    expect(backdropFor(0.5, false).dim).toBeLessThan(backdropFor(1, false).dim);
  });
  it('reduced motion keeps the dim and drops the scale', () => {
    expect(backdropFor(1, true)).toEqual({ scale: 1, dim: DIM });
  });
});

describe('the depth store', () => {
  it('the deepest open surface wins; closing them brings it back to 0', () => {
    const a = {};
    const b = {};
    const heard = vi.fn();
    const off = subscribeDepth(heard);
    setDepth(a, 0.5);
    setDepth(b, 0.9);
    expect(deepest()).toBe(0.9);
    setDepth(b, 0);
    expect(deepest()).toBe(0.5);
    setDepth(a, 0);
    expect(deepest()).toBe(0);
    expect(heard).toHaveBeenCalledTimes(4);
    setDepth(a, 0);
    expect(heard).toHaveBeenCalledTimes(4);
    off();
  });
});
