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
  it('goes to the API base through the native shim, as every other /api call does (fetch is looked up at send time)', async () => {
    const { installShim } = await import('./native/shim');
    const shim = installShim({
      fetch: fetchMock as unknown as typeof fetch,
      WebSocket: class {} as unknown as typeof WebSocket,
      base: 'https://vektclimb.com',
      token: { get: () => null, set: () => {} },
      origin: 'capacitor://localhost',
    });
    const { reportError } = await load();
    // main.tsx installs the shim after the reports: the report must find the shim's fetch, not the one it saw at load.
    vi.stubGlobal('fetch', shim.fetch);
    reportError(new Error('boom'));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://vektclimb.com/api/client-error');
    expect(init.method).toBe('POST');
  });
});
