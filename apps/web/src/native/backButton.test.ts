import { beforeEach, describe, expect, it, vi } from 'vitest';

type BackListener = (e: { canGoBack: boolean }) => void;
const { app, state } = vi.hoisted(() => {
  const state: { listener: BackListener | null } = { listener: null };
  const app = {
    addListener: vi.fn(async (_event: string, fn: BackListener) => {
      state.listener = fn;
      return { remove: async () => {} };
    }),
    exitApp: vi.fn(async () => {}),
  };
  return { app, state };
});
vi.mock('@capacitor/app', () => ({ App: app }));
const { platform } = vi.hoisted(() => ({ platform: { name: 'android' } }));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => platform.name } }));
vi.mock('./platform', () => ({ isNative: () => platform.name !== 'web', API_BASE: 'https://vektclimb.com' }));

import { backAction, installAndroidBackButton } from './backButton';

beforeEach(() => {
  state.listener = null;
  platform.name = 'android';
  app.addListener.mockClear();
  app.exitApp.mockClear();
});

describe('backAction', () => {
  it('goes back while the webview has history', () => expect(backAction(true)).toBe('back'));
  it('exits when there is no history left', () => expect(backAction(false)).toBe('exit'));
});

describe('installAndroidBackButton', () => {
  it('goes back one page when there is history', async () => {
    const back = vi.fn();
    vi.stubGlobal('window', { history: { back } });
    await installAndroidBackButton();
    state.listener!({ canGoBack: true });
    expect(back).toHaveBeenCalledOnce();
    expect(app.exitApp).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('exits the app when there is no history', async () => {
    const back = vi.fn();
    vi.stubGlobal('window', { history: { back } });
    await installAndroidBackButton();
    state.listener!({ canGoBack: false });
    expect(app.exitApp).toHaveBeenCalledOnce();
    expect(back).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('registers nothing on iOS or the web', async () => {
    platform.name = 'ios';
    await installAndroidBackButton();
    platform.name = 'web';
    await installAndroidBackButton();
    expect(app.addListener).not.toHaveBeenCalled();
  });
});
