import { describe, expect, it } from 'vitest';
import { pushSupport } from './support';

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
