// Crash reports (D36, the app's half): uncaught errors, unhandled rejections and the error pages post a scrubbed line to
// POST /api/client-error, which only logs it. {message, stack, route, build}: the route is the pattern (/climb/$id), never
// the address, so no ids or query strings; emails and token-like strings are cut. At most five a page load, and nothing
// here ever throws: a report that fails is dropped. Bare fetch, looked up at send time, so the native shim adds its token.

const MAX_REPORTS = 5;
const MESSAGE_MAX = 500;
const STACK_MAX = 2048;

let sent = 0;
let routeOf: () => string = () => '';

/** Where the app is, as a route pattern; main.tsx reads it from the router. */
export function setReportRoute(get: () => string): void {
  routeOf = get;
}

/** Cuts emails, query strings and fragments from URLs, and long token-like runs. */
export function scrub(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/(https?:\/\/[^\s?#]+)[?#][^\s)]*/g, '$1')
    .replace(/[A-Za-z0-9_\-+=]{32,}/g, '[token]');
}

/** Sends one report for `err`. Safe to call from anywhere. */
export function reportError(err: unknown): void {
  try {
    if (sent >= MAX_REPORTS) return;
    sent++;
    const e = err instanceof Error ? err : null;
    let route = '';
    try {
      route = routeOf();
    } catch {
      /* the router itself may be what broke */
    }
    const body = {
      message: scrub(e ? e.message : String(err)).slice(0, MESSAGE_MAX),
      stack: scrub(e?.stack ?? '').slice(0, STACK_MAX),
      route: route.slice(0, 200),
      build: import.meta.env.MODE,
    };
    void fetch('/api/client-error', {
      method: 'POST',
      credentials: 'same-origin',
      keepalive: true,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => {});
  } catch {
    /* never let a report become another error */
  }
}

/** Reports what nothing else caught: window errors and unhandled promise rejections. */
export function installErrorReports(route: () => string): void {
  setReportRoute(route);
  window.addEventListener('error', (e) => reportError(e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => reportError(e.reason));
}
