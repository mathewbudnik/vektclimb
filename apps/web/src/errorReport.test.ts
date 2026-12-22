import { beforeEach, describe, expect, it, vi } from 'vitest';

const load = async () => {
  vi.resetModules();
  return import('./errorReport');
};

const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
beforeEach(() => {
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
});

const body = (i = 0) => JSON.parse((fetchMock.mock.calls[i] as unknown as [string, RequestInit])[1].body as string);

describe('scrub', () => {
  it('takes out emails, long tokens and query strings', async () => {
    const { scrub } = await load();
    const out = scrub('a@b.co failed at https://vekt.app/climb/x?token=abc#h with eyJhbGciOiJIUzI1NiJ9abcdefghijklmnop');
    expect(out).not.toContain('a@b.co');
    expect(out).not.toContain('token=abc');
    expect(out).not.toContain('eyJhbGciOiJIUzI1NiJ9');
    expect(out).toContain('https://vekt.app/climb/x');
  });
  it('keeps Safari and Firefox stack frames (fn@url)', async () => {
    const { scrub } = await load();
    const frames = 'render@https://vekt.app/assets/index-a1b2.js:1:2\nopen@capacitor://localhost/assets/x.js:3:4';
    expect(scrub(frames)).toBe(frames);
  });
});

describe('reportError (D36)', () => {
  it('posts {message, stack, route, build} to /api/client-error, kept alive', async () => {
    const { reportError, setReportRoute } = await load();
    setReportRoute(() => '/climb/$id');
    const err = new Error('boom');
    err.stack = 'Error: boom\n' + 'x'.repeat(5000);
    reportError(err);
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/client-error');
    expect(init.method).toBe('POST');
    expect(init.keepalive).toBe(true);
    expect(init.credentials).toBe('omit');
    const b = body();
    expect(Object.keys(b).sort()).toEqual(['build', 'message', 'route', 'stack']);
    expect(b.message).toBe('boom');
    expect(b.route).toBe('/climb/$id');
    expect(b.stack.length).toBeLessThanOrEqual(2048);
  });
  it('sends at most five a page load', async () => {
    const { reportError } = await load();
    for (let i = 0; i < 9; i++) reportError(new Error(`e${i}`));
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });
  it('never throws: not when fetch throws, a non-2xx, or a strange value', async () => {
    const { reportError } = await load();
    fetchMock.mockImplementationOnce(() => {
      throw new TypeError('no fetch');
    });
    expect(() => reportError(new Error('a'))).not.toThrow();
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    expect(() => reportError({ weird: true })).not.toThrow();
    expect(() => reportError(undefined)).not.toThrow();
  });
});

describe('reportError in the phone app', () => {
  it('goes to the API base, signed in or not, with no token or cookie, before and after the native shim', async () => {
    vi.doMock('./native/platform', () => ({ isNative: () => true, API_BASE: 'https://vektclimb.com' }));
    try {
      const { installShim } = await import('./native/shim');
      const shim = installShim({
        fetch: fetchMock as unknown as typeof fetch,
        WebSocket: class {} as unknown as typeof WebSocket,
        base: 'https://vektclimb.com',
        token: { get: () => 'tok-signed-in', set: () => {} },
        origin: 'capacitor://localhost',
      });
      const { reportError } = await load();
      reportError(new Error('before the shim'));
      // main.tsx installs the shim after the reports.
      vi.stubGlobal('fetch', shim.fetch);
      reportError(new Error('after the shim'));
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
      for (const call of fetchMock.mock.calls) {
        const [url, init] = call as unknown as [string, RequestInit];
        expect(url).toBe('https://vektclimb.com/api/client-error');
        expect(init.credentials).toBe('omit');
        expect(new Headers(init.headers).has('authorization')).toBe(false);
      }
    } finally {
      vi.doUnmock('./native/platform');
    }
  });
});
