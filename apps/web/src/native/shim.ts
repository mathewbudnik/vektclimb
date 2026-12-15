import { installNativeFeel } from './feel';
import { API_BASE, isNative } from './platform';
import { getToken, loadToken, setToken } from './token';

export type TokenStore = { get(): string | null; set(t: string | null): void | Promise<void> };

type ShimOpts = {
  fetch: typeof fetch;
  WebSocket: typeof WebSocket;
  base: string;
  token: TokenStore;
  /** The page origin, e.g. capacitor://localhost. Defaults to location.origin. */
  origin?: string;
};

const stripSlash = (s: string) => s.replace(/\/+$/, '');

export function installShim(opts: ShimOpts): { fetch: typeof fetch; WebSocket: typeof WebSocket } {
  const base = stripSlash(opts.base);
  const origin = () => opts.origin ?? globalThis.location?.origin ?? '';
  const host = () => {
    try {
      return new URL(origin()).host;
    } catch {
      return globalThis.location?.host ?? '';
    }
  };

  // Returns the "/api/..." path+query when the url targets our own /api, else null.
  const apiPath = (raw: string): string | null => {
    if (raw.startsWith('/')) return raw.startsWith('/api/') ? raw : null;
    try {
      const u = new URL(raw);
      if (`${u.protocol}//${u.host}` !== origin()) return null;
      return u.pathname.startsWith('/api/') ? u.pathname + u.search : null;
    } catch {
      return null;
    }
  };

  const nativeFetch: typeof fetch = async (input, init) => {
    const isReq = typeof Request !== 'undefined' && input instanceof Request;
    const raw = isReq ? input.url : input instanceof URL ? input.href : String(input);
    const path = apiPath(raw);
    if (path === null) return opts.fetch(input, init);

    const url = base + path;
    const pathname = path.split('?')[0]!;
    const method = (init?.method ?? (isReq ? input.method : 'GET')).toUpperCase();

    const headers = new Headers(init?.headers ?? (isReq ? input.headers : undefined));
    const tok = opts.token.get();
    if (tok && !headers.has('authorization')) headers.set('authorization', `Bearer ${tok}`);

    let res: Response;
    if (isReq) {
      const body =
        init?.body !== undefined
          ? init.body
          : method === 'GET' || method === 'HEAD'
            ? undefined
            : await input.clone().arrayBuffer();
      res = await opts.fetch(
        new Request(url, { method, headers, body, credentials: 'omit', signal: init?.signal ?? input.signal }),
      );
    } else {
      res = await opts.fetch(url, { ...init, headers, credentials: 'omit' });
    }

    const issued = res.headers.get('set-auth-token');
    if (issued) await opts.token.set(issued);
    if (method === 'POST' && pathname === '/api/auth/sign-out') await opts.token.set(null);
    if (method === 'GET' && pathname === '/api/me' && res.status === 401) await opts.token.set(null);
    return res;
  };

  const Base = opts.WebSocket;
  const wsBase = base.replace(/^http/, 'ws');
  const NativeWS = new Proxy(Base, {
    construct(target, args: [string | URL, ...unknown[]]) {
      const [url, ...rest] = args;
      let next: string | URL = url;
      try {
        const u = new URL(String(url));
        if ((u.protocol === 'ws:' || u.protocol === 'wss:') && u.host === host() && u.pathname.startsWith('/api/')) {
          next = wsBase + u.pathname + u.search;
        }
      } catch {
        // leave as given
      }
      return Reflect.construct(target, [next, ...rest]);
    },
  });

  return { fetch: nativeFetch, WebSocket: NativeWS };
}

const installPermissionsPolyfill = (queryGeolocation?: () => Promise<PermissionStatus>) => {
  const fallback = () => ({ state: 'prompt', addEventListener() {}, removeEventListener() {} }) as unknown as PermissionStatus;
  const nav = navigator as unknown as { permissions?: { query: (d: PermissionDescriptor) => Promise<PermissionStatus> } };
  const orig = nav.permissions?.query?.bind(nav.permissions);
  const query = async (desc: PermissionDescriptor): Promise<PermissionStatus> => {
    if (desc?.name === 'geolocation' && queryGeolocation) return queryGeolocation();
    if (!orig) return fallback();
    try {
      return await orig(desc);
    } catch (e) {
      if (desc?.name === 'geolocation') return fallback();
      throw e;
    }
  };
  if (nav.permissions) {
    try {
      nav.permissions.query = query;
      return;
    } catch {
      // read-only; fall through and redefine
    }
  }
  Object.defineProperty(navigator, 'permissions', { value: { query }, configurable: true });
};

export async function installNativeShim(): Promise<void> {
  if (!isNative()) return;
  // Bundled Bricolage Grotesque for the app; MODE is a build-time constant, so the web build drops this import.
  if (import.meta.env.MODE === 'ios' || import.meta.env.MODE === 'android') await import('./fonts');
  await loadToken();
  const shim = installShim({
    fetch: window.fetch.bind(window),
    WebSocket: window.WebSocket,
    base: API_BASE,
    token: { get: getToken, set: setToken },
  });
  window.fetch = shim.fetch;
  window.WebSocket = shim.WebSocket;
  // Location goes through the native plugin: one iOS prompt, not iOS plus WKWebView's own.
  let queryGeolocation: (() => Promise<PermissionStatus>) | undefined;
  try {
    const [{ Geolocation }, { makeNativeGeolocation }] = await Promise.all([import('@capacitor/geolocation'), import('./geo')]);
    const geo = makeNativeGeolocation(Geolocation);
    Object.defineProperty(navigator, 'geolocation', { value: geo.geolocation, configurable: true });
    queryGeolocation = geo.queryGeolocation;
  } catch (e) {
    // keep the WebView's geolocation if the plugin can't load
    console.warn('[native] geolocation plugin unavailable; using the WebView geolocation', e);
  }
  installPermissionsPolyfill(queryGeolocation);
  installNativeFeel();
}
