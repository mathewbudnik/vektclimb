// A stand-in for the Workers Cache API (caches.open), keeping max-age against Date.now. Plain Node has no `caches`.
import { vi } from 'vitest';

export function installCaches() {
  const store = new Map<string, { body: string; expires: number }>();
  const url = (k: RequestInfo | URL) => (typeof k === 'string' ? k : k instanceof URL ? k.href : k.url);
  const cache = {
    match: async (k: RequestInfo | URL) => {
      const hit = store.get(url(k));
      return hit && hit.expires > Date.now() ? new Response(hit.body) : undefined;
    },
    put: async (k: RequestInfo | URL, res: Response) => {
      const age = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '')?.[1] ?? 0);
      store.set(url(k), { body: await res.text(), expires: Date.now() + age * 1000 });
    },
    delete: async (k: RequestInfo | URL) => store.delete(url(k)),
  };
  vi.stubGlobal('caches', { open: async () => cache });
  return store;
}
