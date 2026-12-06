import { describe, expect, it } from 'vitest';
import { installShim, type TokenStore } from './shim';

const BASE = 'https://vektclimb.com';

function makeToken(initial: string | null = null) {
  const store = { value: initial, get: () => store.value, set: (t: string | null) => void (store.value = t) };
  return store satisfies TokenStore & { value: string | null };
}

function setup(opts: { token?: string | null; status?: number; headers?: Record<string, string> } = {}) {
  const calls: { input: RequestInfo | URL; init?: RequestInit }[] = [];
  const fakeFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ input, init });
    return new Response('{}', { status: opts.status ?? 200, headers: opts.headers });
  }) as typeof fetch;
  const urls: string[] = [];
  class FakeWS {
    static OPEN = 1;
    constructor(public url: string) {
      urls.push(String(url));
    }
  }
  const token = makeToken(opts.token ?? null);
  const shim = installShim({
    fetch: fakeFetch,
    WebSocket: FakeWS as unknown as typeof WebSocket,
    base: BASE,
    token,
    origin: 'capacitor://localhost',
  });
  return { calls, urls, token, shim };
}

const lastUrl = (c: { input: RequestInfo | URL }) => (c.input instanceof Request ? c.input.url : String(c.input));

describe('native shim fetch', () => {
  it('rewrites /api to the API base with credentials omit and bearer', async () => {
    const { shim, calls } = setup({ token: 'tok' });
    await shim.fetch('/api/me');
    expect(lastUrl(calls[0]!)).toBe('https://vektclimb.com/api/me');
    expect(calls[0]!.init?.credentials).toBe('omit');
    expect(new Headers(calls[0]!.init?.headers).get('authorization')).toBe('Bearer tok');
  });

  it('does not override a caller Authorization header', async () => {
    const { shim, calls } = setup({ token: 'tok' });
    await shim.fetch('/api/me', { headers: { Authorization: 'Bearer mine' } });
    expect(new Headers(calls[0]!.init?.headers).get('authorization')).toBe('Bearer mine');
  });

  it('sends no Authorization without a token', async () => {
    const { shim, calls } = setup();
    await shim.fetch('/api/me');
    expect(new Headers(calls[0]!.init?.headers).has('authorization')).toBe(false);
  });

  it('stores set-auth-token from a response', async () => {
    const { shim, token } = setup({ headers: { 'set-auth-token': 'new' } });
    await shim.fetch('/api/auth/sign-in/email', { method: 'POST' });
    expect(token.value).toBe('new');
  });

  it('drops token on 401 from /api/me', async () => {
    const { shim, token } = setup({ token: 'tok', status: 401 });
    await shim.fetch('/api/me?x=1');
    expect(token.value).toBeNull();
  });

  it('keeps token on 401 from other endpoints', async () => {
    const { shim, token } = setup({ token: 'tok', status: 401 });
    await shim.fetch('/api/gyms');
    expect(token.value).toBe('tok');
  });

  it('clears the token after POST /api/auth/sign-out', async () => {
    const { shim, token } = setup({ token: 'tok', status: 500 });
    await shim.fetch('/api/auth/sign-out', { method: 'POST' });
    expect(token.value).toBeNull();
  });

  it('leaves non-api urls alone', async () => {
    const { shim, calls } = setup({ token: 'tok' });
    await shim.fetch('https://example.com/api/x');
    await shim.fetch('/assets/x.js');
    await shim.fetch('capacitor://localhost/assets/y.js');
    expect(calls.map((c) => c.input)).toEqual([
      'https://example.com/api/x',
      '/assets/x.js',
      'capacitor://localhost/assets/y.js',
    ]);
    expect(calls.every((c) => c.init === undefined)).toBe(true);
  });

  it('rewrites an absolute url on the page origin', async () => {
    const { shim, calls } = setup();
    await shim.fetch('capacitor://localhost/api/me');
    expect(lastUrl(calls[0]!)).toBe('https://vektclimb.com/api/me');
  });

  it('accepts a Request input, keeping method, body and headers', async () => {
    const { shim, calls } = setup({ token: 'tok' });
    await shim.fetch(
      new Request('capacitor://localhost/api/log', {
        method: 'POST',
        body: '{"a":1}',
        headers: { 'content-type': 'application/json' },
      }),
    );
    const req = calls[0]!.input as Request;
    expect(req.url).toBe('https://vektclimb.com/api/log');
    expect(req.method).toBe('POST');
    expect(req.headers.get('content-type')).toBe('application/json');
    expect(req.headers.get('authorization')).toBe('Bearer tok');
    expect(await req.text()).toBe('{"a":1}');
  });

  it('keeps a Request method and body when init is also passed', async () => {
    const { shim, calls } = setup({ token: 'tok' });
    await shim.fetch(new Request('capacitor://localhost/api/log', { method: 'POST', body: 'hi' }), {
      signal: new AbortController().signal,
    });
    const req = calls[0]!.input as Request;
    expect(req.url).toBe('https://vektclimb.com/api/log');
    expect(req.method).toBe('POST');
    expect(await req.text()).toBe('hi');
    expect(req.headers.get('authorization')).toBe('Bearer tok');
  });

  it('ends cleared when sign-out responds with set-auth-token', async () => {
    const { shim, token } = setup({ token: 'tok', headers: { 'set-auth-token': 'again' } });
    await shim.fetch('/api/auth/sign-out', { method: 'POST' });
    expect(token.value).toBeNull();
  });

  it('drops token on 401 from /api/me with a Request input', async () => {
    const { shim, token } = setup({ token: 'tok', status: 401 });
    await shim.fetch(new Request('capacitor://localhost/api/me'));
    expect(token.value).toBeNull();
  });
});

describe('native shim WebSocket', () => {
  it('rewrites ws(s)://<host>/api to the wss base', () => {
    const { shim, urls } = setup();
    new shim.WebSocket('ws://localhost/api/gyms/sst/live?x=1');
    expect(urls[0]).toBe('wss://vektclimb.com/api/gyms/sst/live?x=1');
  });

  it('maps http base to ws', () => {
    const calls: string[] = [];
    class FakeWS {
      constructor(u: string) {
        calls.push(u);
      }
    }
    const shim = installShim({
      fetch: (async () => new Response()) as typeof fetch,
      WebSocket: FakeWS as unknown as typeof WebSocket,
      base: 'http://localhost:8787',
      token: makeToken(),
      origin: 'capacitor://localhost',
    });
    new shim.WebSocket('ws://localhost/api/gyms/sst/live');
    expect(calls[0]).toBe('ws://localhost:8787/api/gyms/sst/live');
  });

  it('passes other urls through and keeps statics', () => {
    const { shim, urls } = setup();
    new shim.WebSocket('wss://elsewhere.example/api/x');
    expect(urls[0]).toBe('wss://elsewhere.example/api/x');
    expect(shim.WebSocket.OPEN).toBe(1);
  });
});
