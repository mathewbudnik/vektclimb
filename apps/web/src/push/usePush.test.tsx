import { afterEach, describe, expect, it, vi } from 'vitest';
import { disablePush, enablePush } from './usePush';

afterEach(() => vi.unstubAllGlobals());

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
    expect(fetch).not.toHaveBeenCalled();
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
