import { describe, expect, it, vi } from 'vitest';
import { whenIdle, type IdleEnv } from './idle';

function fakeEnv(readyState: DocumentReadyState, withIdle = true) {
  let loadCb: (() => void) | undefined;
  let idleCb: (() => void) | undefined;
  let timeoutCb: (() => void) | undefined;
  const env = {
    readyState: () => readyState,
    onLoad: vi.fn((cb: () => void) => {
      loadCb = cb;
      return () => {
        loadCb = undefined;
      };
    }),
    requestIdle: withIdle
      ? vi.fn((cb: () => void, _opts: { timeout: number }) => {
          idleCb = cb;
          return 7;
        })
      : undefined,
    cancelIdle: withIdle ? vi.fn() : undefined,
    setTimeout: vi.fn((cb: () => void, _ms: number) => {
      timeoutCb = cb;
      return 9;
    }),
    clearTimeout: vi.fn(),
  } satisfies IdleEnv;
  return { env, fireLoad: () => loadCb?.(), fireIdle: () => idleCb?.(), fireTimeout: () => timeoutCb?.() };
}

describe('whenIdle', () => {
  it('runs after load, in idle time', () => {
    const f = fakeEnv('loading');
    const run = vi.fn();
    whenIdle(run, f.env);
    expect(f.env.requestIdle).not.toHaveBeenCalled();
    f.fireLoad();
    expect(f.env.requestIdle).toHaveBeenCalledWith(expect.any(Function), { timeout: 2000 });
    expect(run).not.toHaveBeenCalled();
    f.fireIdle();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('runs at once-ish when the page already loaded', () => {
    const f = fakeEnv('complete');
    whenIdle(vi.fn(), f.env);
    expect(f.env.onLoad).not.toHaveBeenCalled();
    expect(f.env.requestIdle).toHaveBeenCalledTimes(1);
  });

  it('falls back to a timeout without requestIdleCallback', () => {
    const f = fakeEnv('complete', false);
    const run = vi.fn();
    whenIdle(run, f.env);
    expect(f.env.setTimeout).toHaveBeenCalledWith(expect.any(Function), 1500);
    f.fireTimeout();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('cancel stops it', () => {
    const f = fakeEnv('complete');
    const run = vi.fn();
    const cancel = whenIdle(run, f.env);
    cancel();
    expect(f.env.cancelIdle).toHaveBeenCalledWith(7);
    expect(run).not.toHaveBeenCalled();
  });

  it('cancel before load stops the load wait and never schedules', () => {
    const f = fakeEnv('loading');
    const run = vi.fn();
    const cancel = whenIdle(run, f.env);
    cancel();
    f.fireLoad();
    expect(f.env.requestIdle).not.toHaveBeenCalled();
    expect(run).not.toHaveBeenCalled();
  });
});
