import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = (payload: unknown) => void;
const { plugin, listeners, proxy } = vi.hoisted(() => {
  const listeners = new Map<string, Listener[]>();
  const plugin = {
    checkPermissions: vi.fn(async () => ({ receive: 'prompt' as string })),
    requestPermissions: vi.fn(async () => ({ receive: 'granted' as string })),
    // A real device answers register() with a 'registration' event.
    register: vi.fn(async () => {
      for (const l of listeners.get('registration') ?? []) l({ value: 'ab'.repeat(32) });
    }),
    unregister: vi.fn(async () => {}),
    addListener: vi.fn(async (event: string, fn: Listener) => {
      listeners.set(event, [...(listeners.get(event) ?? []), fn]);
      return { remove: async () => listeners.set(event, (listeners.get(event) ?? []).filter((l) => l !== fn)) };
    }),
  };
  // Like Capacitor's registerPlugin proxy: every property is a method wrapper, `then` included, so awaiting
  // the plugin (or resolving a promise with it) hangs forever.
  const proxy = new Proxy(plugin, {
    get: (target, prop) => (prop in target ? target[prop as keyof typeof target] : () => {}),
  });
  return { plugin, listeners, proxy };
});
vi.mock('@capacitor/push-notifications', () => ({ PushNotifications: proxy }));
const { platform } = vi.hoisted(() => ({ platform: { name: 'ios' } }));
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => platform.name } }));
vi.mock('./platform', () => ({ isNative: () => true, API_BASE: 'https://vektclimb.com' }));

import { enableNativePush, installNativePushTaps, nativePushState, releaseNativePush, syncNativePush } from './push';

const TOKEN = 'ab'.repeat(32);
let store: Map<string, string>;
let fetch: ReturnType<typeof vi.fn>;

beforeEach(() => {
  listeners.clear();
  platform.name = 'ios';
  store = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  fetch = vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}', { status: 200 }));
  vi.stubGlobal('fetch', fetch);
  plugin.checkPermissions.mockResolvedValue({ receive: 'prompt' });
  plugin.requestPermissions.mockResolvedValue({ receive: 'granted' });
  plugin.register.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

const posts = () => fetch.mock.calls.map(([url, init]) => [url, JSON.parse((init as RequestInit).body as string)]);

describe('the Capacitor plugin proxy', () => {
  it('is a thenable that never settles, like the real one', () => {
    expect(typeof (proxy as unknown as { then: unknown }).then).toBe('function');
  });

  it('never hangs a call: state resolves and enable reaches requestPermissions', async () => {
    plugin.requestPermissions.mockClear();
    const within = <T,>(p: Promise<T>) => Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('hung')), 500))]);
    await expect(within(nativePushState())).resolves.toBe('ready');
    await within(enableNativePush());
    expect(plugin.requestPermissions).toHaveBeenCalled();
  });
});

describe('enableNativePush', () => {
  it('asks iOS, registers, and posts the APNs token', async () => {
    await enableNativePush();
    expect(plugin.requestPermissions).toHaveBeenCalled();
    expect(posts()).toEqual([['/api/push/native', { token: TOKEN, platform: 'ios' }]]);
    expect(await nativePushState()).toBe('ready'); // still 'prompt' in this fake; granted below
    plugin.checkPermissions.mockResolvedValue({ receive: 'granted' });
    expect(await nativePushState()).toBe('on');
  });

  it('stops when the climber says no', async () => {
    plugin.requestPermissions.mockResolvedValue({ receive: 'denied' });
    await enableNativePush();
    expect(plugin.register).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    plugin.checkPermissions.mockResolvedValue({ receive: 'denied' });
    expect(await nativePushState()).toBe('denied');
  });

  it('throws when APNs registration fails, and saves nothing', async () => {
    plugin.register.mockImplementationOnce(async () => {
      for (const l of listeners.get('registrationError') ?? []) l({ error: 'no aps-environment' });
    });
    await expect(enableNativePush()).rejects.toThrow('no aps-environment');
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('syncNativePush', () => {
  it('registers again on launch and posts the token for whoever is signed in', async () => {
    plugin.checkPermissions.mockResolvedValue({ receive: 'granted' });
    expect(await syncNativePush()).toBe(true);
    expect(plugin.register).toHaveBeenCalled();
    expect(posts()).toEqual([['/api/push/native', { token: TOKEN, platform: 'ios' }]]);
  });

  it('releases the old token when iOS hands out a new one', async () => {
    store.set('vekt.nativePushToken', 'cd'.repeat(32));
    expect(await syncNativePush()).toBe(true);
    expect(posts()).toEqual([
      ['/api/push/native', { token: TOKEN, platform: 'ios' }],
      ['/api/push/native/release', { token: 'cd'.repeat(32) }],
    ]);
  });

  it('is false when the save fails', async () => {
    fetch.mockResolvedValue(new Response('{}', { status: 500 }));
    expect(await syncNativePush()).toBe(false);
  });
});

describe('releaseNativePush', () => {
  it('posts the saved token to release, forgets it, and stops APNs delivery to this device', async () => {
    await enableNativePush();
    fetch.mockClear();
    plugin.unregister.mockClear();
    await releaseNativePush();
    expect(posts()).toEqual([['/api/push/native/release', { token: TOKEN }]]);
    expect(plugin.unregister).toHaveBeenCalledOnce();
    plugin.checkPermissions.mockResolvedValue({ receive: 'granted' });
    expect(await nativePushState()).toBe('ready');
  });

  it('still unregisters when the release post fails, so the next player never gets the last one’s pushes', async () => {
    await enableNativePush();
    plugin.unregister.mockClear();
    fetch.mockResolvedValue(new Response('{}', { status: 500 }));
    await expect(releaseNativePush()).rejects.toThrow();
    expect(plugin.unregister).toHaveBeenCalledOnce();
  });

  it('does nothing without a saved token', async () => {
    plugin.unregister.mockClear();
    await releaseNativePush();
    expect(fetch).not.toHaveBeenCalled();
    expect(plugin.unregister).not.toHaveBeenCalled();
  });
});

describe('installNativePushTaps', () => {
  it('goes to the tapped notification’s in-app url, and ignores anything else', async () => {
    const go = vi.fn();
    await installNativePushTaps(go);
    const tap = (data: unknown) => listeners.get('pushNotificationActionPerformed')!.forEach((l) => l({ actionId: 'tap', notification: { data } }));
    tap({ url: '/?wall=w1', aps: {} });
    tap({ url: '//evil.example/x' });
    tap({ url: '/\\evil.example/x' });
    tap({ url: 'https://evil.example/' });
    tap({});
    expect(go.mock.calls).toEqual([['/?wall=w1']]);
  });
});

describe('on Android', () => {
  beforeEach(() => {
    platform.name = 'android';
  });

  it('never registers or posts a token: push is iOS-only until the server takes FCM', async () => {
    await enableNativePush();
    expect(await syncNativePush()).toBe(false);
    expect(plugin.requestPermissions).not.toHaveBeenCalled();
    expect(plugin.register).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('says push is not available here', async () => {
    expect(await nativePushState()).toBe('unavailable');
  });

  it('names its own platform if a token is ever posted', async () => {
    const { postNativeToken } = await import('../push/api');
    await postNativeToken(TOKEN);
    expect(posts()).toEqual([['/api/push/native', { token: TOKEN, platform: 'android' }]]);
  });
});
