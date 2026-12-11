// In the iOS app, push goes through the native plugin: no service worker, and never "Add to Home Screen".
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const native = vi.hoisted(() => ({
  nativePushState: vi.fn(async () => 'ready' as 'ready' | 'on' | 'denied' | 'unavailable'),
  enableNativePush: vi.fn(async () => {}),
  syncNativePush: vi.fn(async () => true),
  releaseNativePush: vi.fn(async () => {}),
}));
vi.mock('../native/platform', () => ({ isNative: () => true, API_BASE: 'https://vektclimb.com' }));
vi.mock('../native/push', () => native);

import { disablePush, enablePush, lookAtDevice, pushDenied, releasePush } from './usePush';

beforeEach(() => {
  // A WKWebView reads as an iPhone outside the Home Screen, which on the web means install-needed.
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5 });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('fetch', vi.fn());
  for (const fn of Object.values(native)) fn.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe('usePush in the iOS app', () => {
  it('reads the native state, never install-needed', async () => {
    expect(await lookAtDevice(true)).toEqual({ state: 'ready', on: false });
    native.nativePushState.mockResolvedValueOnce('denied');
    expect(await lookAtDevice(true)).toEqual({ state: 'denied', on: false });
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('is on when iOS allows it and the token saves for whoever is signed in', async () => {
    native.nativePushState.mockResolvedValue('on');
    expect(await lookAtDevice(true)).toEqual({ state: 'ready', on: true });
    expect(native.syncNativePush).toHaveBeenCalledOnce();
    // Signed out: the token is never saved for nobody.
    expect(await lookAtDevice(false)).toEqual({ state: 'ready', on: false });
    expect(native.syncNativePush).toHaveBeenCalledOnce();
    native.syncNativePush.mockResolvedValueOnce(false);
    expect(await lookAtDevice(true)).toEqual({ state: 'ready', on: false });
  });

  it('is unsupported where the app cannot do push (Android): no switch, nothing saved', async () => {
    native.nativePushState.mockResolvedValueOnce('unavailable');
    expect(await lookAtDevice(true)).toEqual({ state: 'unsupported', on: false });
    expect(native.syncNativePush).not.toHaveBeenCalled();
  });

  it('enable, disable and release go to the plugin', async () => {
    await enablePush();
    expect(native.enableNativePush).toHaveBeenCalledOnce();
    await disablePush();
    await releasePush();
    expect(native.releaseNativePush).toHaveBeenCalledTimes(2);
  });

  it('after Don’t Allow on the iOS prompt, push reads as denied (there is no Notification in the app)', async () => {
    expect(typeof (globalThis as { Notification?: unknown }).Notification).toBe('undefined');
    native.nativePushState.mockResolvedValueOnce('denied');
    expect(await pushDenied()).toBe(true);
    native.nativePushState.mockResolvedValueOnce('ready');
    expect(await pushDenied()).toBe(false);
  });
});
