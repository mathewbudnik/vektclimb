// D36: the app reports its own crashes here. One scrubbed line goes to Workers Logs (`console.error`); nothing is
// kept in D1 and no sign-in is needed, so errors before sign-in are seen too. The request headers (Authorization,
// Cookie) are never logged. Body: JSON `{message, stack, route, build}`, all strings, any may be missing; sent as
// text/plain by sendBeacon or as JSON by fetch. Answers 204, or 400 / 413 / 429.
import { Hono } from 'hono';
import type { Env } from '../index';

export const CLIENT_ERROR_MAX_BYTES = 4096;
const WINDOW_MS = 60_000;
/** Reports one address may send per minute, and all addresses together, per isolate (no D1 counter, so no migration). */
export const CLIENT_ERRORS_PER_IP = 10;
const CLIENT_ERRORS_PER_ISOLATE = 100;
const CAPS = { message: 500, stack: 2048, route: 200, build: 40 } as const;

let windowStart = 0;
let total = 0;
const perIp = new Map<string, number>();

/** For tests: forgets every count. */
export function resetClientErrorLimit() {
  windowStart = 0;
  total = 0;
  perIp.clear();
}

function limited(ip: string, now: number): boolean {
  if (now - windowStart >= WINDOW_MS) {
    resetClientErrorLimit();
    windowStart = now;
  }
  const n = perIp.get(ip) ?? 0;
  if (n >= CLIENT_ERRORS_PER_IP || total >= CLIENT_ERRORS_PER_ISOLATE) return true;
  perIp.set(ip, n + 1);
  total++;
  return false;
}

/** Emails and anything token-shaped (Bearer values, JWTs, long unbroken runs) never reach the logs. */
function scrub(s: string): string {
  return s
    .replace(/[^\s@"'<>()]+@[^\s@"'<>()]+\.[A-Za-z]{2,}/g, '[email]')
    .replace(/Bearer\s+[^\s"']+/gi, 'Bearer [token]')
    .replace(/eyJ[\w-]*\.[\w-]+\.[\w-]+/g, '[token]')
    .replace(/[A-Za-z0-9_\-+=]{32,}/g, '[token]');
}

function field(v: unknown, cap: number): string {
  return typeof v === 'string' ? scrub(v.slice(0, cap * 2)).slice(0, cap) : '';
}

export const clientErrorRoutes = new Hono<{ Bindings: Env }>();

clientErrorRoutes.post('/', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  if (limited(c.req.header('cf-connecting-ip') ?? 'unknown', Date.now())) return c.json({ error: 'rate_limited' }, 429);
  if (Number(c.req.header('content-length') ?? 0) > CLIENT_ERROR_MAX_BYTES) return c.json({ error: 'too_large' }, 413);
  const text = await c.req.text();
  if (new TextEncoder().encode(text).length > CLIENT_ERROR_MAX_BYTES) return c.json({ error: 'too_large' }, 413);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return c.json({ error: 'invalid' }, 400);
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return c.json({ error: 'invalid' }, 400);
  const b = body as Record<string, unknown>;
  const route = typeof b.route === 'string' ? b.route.split(/[?#]/)[0] : undefined;
  console.error(
    'client error',
    JSON.stringify({
      message: field(b.message, CAPS.message),
      stack: field(b.stack, CAPS.stack),
      route: field(route, CAPS.route),
      build: field(b.build, CAPS.build),
    }),
  );
  return c.body(null, 204);
});
