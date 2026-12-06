import { afterEach, describe, expect, it, vi } from 'vitest';
import { disablePush, enablePush, pushDenied, releasePush, syncSubscription } from './usePush';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const KEY = 'BAECAwQ'; // base64url of bytes 4,1,2,3,4

function stubBrowser(existing: { endpoint: string; unsubscribe: () => Promise<boolean> } | null = null) {
  const subscription = {
    endpoint: 'https://push.example/abc',
    toJSON: () => ({ endpoint: 'https://push.example/abc', keys: { p256dh: 'P', auth: 'A' } }),
  };
  const pushManager = { subscribe: vi.fn(async (_opts: PushSubscriptionOptionsInit) => subscription), getSubscription: vi.fn(async () => existing) };
  vi.stubGlobal('navigator', { serviceWorker: { ready: Promise.resolve({ pushManager }) } });
  vi.stubGlobal('Notification', { permission: 'default', requestPermission: vi.fn(async () => 'granted') });
  const fetch = vi.fn(async (url: string) => new Response(url === '/api/push/key' ? JSON.stringify({ publicKey: KEY }) : '{}', { status: 200 }));
  vi.stubGlobal('fetch', fetch);
  return { pushManager, fetch };
}

describe('enablePush / disablePush', () => {
  it('enable subscribes with the server key and posts it', async () => {
    const { pushManager, fetch } = stubBrowser();
    await enablePush();
    const opts = pushManager.subscribe.mock.calls[0]![0];
    expect(opts.userVisibleOnly).toBe(true);
    expect([...(opts.applicationServerKey as Uint8Array)]).toEqual([4, 1, 2, 3, 4]);
    const [url, init] = fetch.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe('/api/push/subscribe');
    expect(init.method).toBe('POST');
    expect(init.credentials).toBe('same-origin');
    expect(JSON.parse(init.body as string)).toEqual({ endpoint: 'https://push.example/abc', keys: { p256dh: 'P', auth: 'A' } });
  });

  it('enable stops when permission is not granted', async () => {
    const { pushManager, fetch } = stubBrowser();
    vi.stubGlobal('Notification', { permission: 'default', requestPermission: vi.fn(async () => 'denied') });
    await enablePush();
    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/push/key']);
  });

  it('enable never asks the browser when the server has no key', async () => {
    const { pushManager, fetch } = stubBrowser();
    const requestPermission = vi.fn(async () => 'granted');
    vi.stubGlobal('Notification', { permission: 'default', requestPermission });
    fetch.mockImplementation(async () => new Response(JSON.stringify({ publicKey: null }), { status: 200 }));
    await expect(enablePush()).rejects.toThrow('push is not set up');
    expect(requestPermission).not.toHaveBeenCalled();
    expect(pushManager.subscribe).not.toHaveBeenCalled();
  });

  it('enable drops the browser subscription when the server refuses it', async () => {
    const { pushManager, fetch } = stubBrowser();
    const unsubscribe = vi.fn(async () => true);
    pushManager.subscribe.mockResolvedValueOnce({
      endpoint: 'https://push.example/abc',
      toJSON: () => ({ endpoint: 'https://push.example/abc', keys: { p256dh: 'P', auth: 'A' } }),
      unsubscribe,
    } as never);
    fetch.mockImplementation(async (url: string) => new Response(url === '/api/push/key' ? JSON.stringify({ publicKey: KEY }) : '{}', { status: url === '/api/push/key' ? 200 : 500 }));
    await expect(enablePush()).rejects.toThrow();
    expect(unsubscribe).toHaveBeenCalled();
  });

  it('disable unsubscribes and posts the endpoint', async () => {
    const unsubscribe = vi.fn(async () => true);
    const { fetch } = stubBrowser({ endpoint: 'https://push.example/old', unsubscribe });
    await disablePush();
    expect(unsubscribe).toHaveBeenCalled();
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/push/unsubscribe');
    expect(JSON.parse(init.body as string)).toEqual({ endpoint: 'https://push.example/old' });
  });
});

describe('syncSubscription', () => {
  const held = () => ({
    endpoint: 'https://push.example/held',
    toJSON: () => ({ endpoint: 'https://push.example/held', keys: { p256dh: 'P', auth: 'A' } }),
    unsubscribe: vi.fn(async () => true),
  });

  it('re-posts a held subscription so it belongs to whoever is signed in now', async () => {
    const { fetch } = stubBrowser(held());
    expect(await syncSubscription()).toBe(true);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/push/subscribe');
    expect(JSON.parse(init.body as string)).toEqual({ endpoint: 'https://push.example/held', keys: { p256dh: 'P', auth: 'A' } });
  });

  it('is not on when the re-post fails', async () => {
    const { fetch } = stubBrowser(held());
    fetch.mockImplementation(async () => new Response('{}', { status: 500 }));
    expect(await syncSubscription()).toBe(false);
  });

  it('is not on and posts nothing without a subscription', async () => {
    const { fetch } = stubBrowser(null);
    expect(await syncSubscription()).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('releasePush (before sign-out)', () => {
  it('unsubscribes this device and tells the server', async () => {
    const unsubscribe = vi.fn(async () => true);
    const { pushManager, fetch } = stubBrowser({ endpoint: 'https://push.example/old', unsubscribe });
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => ({ pushManager }) } });
    await releasePush();
    expect(unsubscribe).toHaveBeenCalled();
    expect(fetch.mock.calls[0]![0]).toBe('/api/push/unsubscribe');
  });

  it('returns at once with no service worker registered', async () => {
    const { fetch } = stubBrowser();
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => undefined } });
    await releasePush();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('gives up after a few seconds instead of holding sign-out', async () => {
    vi.useFakeTimers();
    const { pushManager, fetch } = stubBrowser({ endpoint: 'https://push.example/old', unsubscribe: async () => true });
    vi.stubGlobal('navigator', { serviceWorker: { getRegistration: async () => ({ pushManager }) } });
    fetch.mockImplementation(() => new Promise<Response>(() => {}));
    const done = releasePush();
    await vi.advanceTimersByTimeAsync(5000);
    await expect(done).resolves.toBeUndefined();
  });
});

describe('pushDenied (web)', () => {
  it('reads the browser permission, and is false with no Notification at all', async () => {
    vi.stubGlobal('Notification', { permission: 'denied' });
    expect(await pushDenied()).toBe(true);
    vi.stubGlobal('Notification', { permission: 'default' });
    expect(await pushDenied()).toBe(false);
    vi.stubGlobal('Notification', undefined);
    expect(await pushDenied()).toBe(false);
  });
});
