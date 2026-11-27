import { afterEach, describe, expect, it, vi } from 'vitest';
import { cachedFix, getFix } from './useLogQueue';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('cachedFix', () => {
  it('serves a fix for 30 s by default and for longer when asked', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('navigator', {
      geolocation: { getCurrentPosition: (ok: PositionCallback) => ok({ coords: { latitude: 1, longitude: 2, accuracy: 5 } } as GeolocationPosition) },
    });
    await getFix();
    expect(cachedFix()).toEqual({ lat: 1, lng: 2, accuracy: 5 });
    vi.advanceTimersByTime(31_000);
    expect(cachedFix()).toBeNull();
    expect(cachedFix(10 * 60_000)).toEqual({ lat: 1, lng: 2, accuracy: 5 });
    vi.advanceTimersByTime(10 * 60_000);
    expect(cachedFix(10 * 60_000)).toBeNull();
  });
});
