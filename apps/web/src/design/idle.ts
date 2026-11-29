export type IdleEnv = {
  readyState: () => DocumentReadyState;
  onLoad: (cb: () => void) => () => void;
  requestIdle?: (cb: () => void, opts: { timeout: number }) => number;
  cancelIdle?: (id: number) => void;
  setTimeout: (cb: () => void, ms: number) => number;
  clearTimeout: (id: number) => void;
};

/** Longest we wait for the browser to go idle before running anyway. */
const IDLE_TIMEOUT_MS = 2000;
/** Safari has no requestIdleCallback; a short timer keeps the work off the first paint. */
const FALLBACK_DELAY_MS = 200;

const browserEnv: IdleEnv = {
  readyState: () => document.readyState,
  onLoad: (cb) => {
    window.addEventListener('load', cb, { once: true });
    return () => window.removeEventListener('load', cb);
  },
  requestIdle: typeof window !== 'undefined' && 'requestIdleCallback' in window
    ? (cb, opts) => window.requestIdleCallback(cb, opts)
    : undefined,
  cancelIdle: typeof window !== 'undefined' && 'cancelIdleCallback' in window
    ? (id) => window.cancelIdleCallback(id)
    : undefined,
  setTimeout: (cb, ms) => window.setTimeout(cb, ms),
  clearTimeout: (id) => window.clearTimeout(id),
};

/** Runs `run` once the page has loaded and the browser is idle, so it never competes with first paint. Returns a cancel. */
export function whenIdle(run: () => void, env: IdleEnv = browserEnv): () => void {
  let cancelled = false;
  let cancelPending: () => void = () => {};

  const schedule = () => {
    if (cancelled) return;
    if (env.requestIdle) {
      const id = env.requestIdle(run, { timeout: IDLE_TIMEOUT_MS });
      cancelPending = () => env.cancelIdle?.(id);
    } else {
      const id = env.setTimeout(run, FALLBACK_DELAY_MS);
      cancelPending = () => env.clearTimeout(id);
    }
  };

  if (env.readyState() === 'complete') schedule();
  else cancelPending = env.onLoad(schedule);

  return () => {
    cancelled = true;
    cancelPending();
  };
}

let helix: Promise<unknown> | undefined;

/** Starts fetching the three.js Helix chunk (once). Errors are ignored: the real mount retries. */
export function preloadHelix(): void {
  helix ??= import('../profile/helix/HelixCanvas').catch(() => {
    helix = undefined;
  });
}
