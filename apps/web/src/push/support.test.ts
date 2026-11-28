import { describe, expect, it } from 'vitest';
import { isIOSDevice, pushSupport } from './support';

const desktop = { hasServiceWorker: true, hasPushManager: true, hasNotification: true, isIOS: false, isStandalone: false, permission: 'default' } as const;

describe('pushSupport', () => {
  it('a desktop browser with every API is ready', () => {
    expect(pushSupport(desktop)).toBe('ready');
  });

  it('iPhone in Safari is install-needed', () => {
    expect(pushSupport({ ...desktop, isIOS: true, hasPushManager: false, hasNotification: false, permission: 'unsupported' })).toBe('install-needed');
  });

  it('iPhone on the home screen is ready', () => {
    expect(pushSupport({ ...desktop, isIOS: true, isStandalone: true })).toBe('ready');
  });

  it('denied wins over ready', () => {
    expect(pushSupport({ ...desktop, permission: 'denied' })).toBe('denied');
  });

  it('a missing API off iOS is unsupported', () => {
    expect(pushSupport({ ...desktop, hasPushManager: false })).toBe('unsupported');
    expect(pushSupport({ ...desktop, hasServiceWorker: false })).toBe('unsupported');
    expect(pushSupport({ ...desktop, hasNotification: false, permission: 'unsupported' })).toBe('unsupported');
  });
});

describe('isIOSDevice', () => {
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
  const IPAD_DESKTOP = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
  const ANDROID_DESKTOP_MODE = 'Mozilla/5.0 (X11; Linux x86_64; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

  it('an iPhone is iOS', () => {
    expect(isIOSDevice(IPHONE, 'iPhone', 5)).toBe(true);
  });

  it('an iPad asking for the desktop site (a Mac with touch points) is iOS', () => {
    expect(isIOSDevice(IPAD_DESKTOP, 'MacIntel', 5)).toBe(true);
  });

  it('a Mac without touch is not iOS', () => {
    expect(isIOSDevice(IPAD_DESKTOP, 'MacIntel', 0)).toBe(false);
  });

  it('an Android browser claiming MacIntel with touch is not iOS', () => {
    expect(isIOSDevice(ANDROID_DESKTOP_MODE, 'MacIntel', 5)).toBe(false);
  });
});
