import { afterEach, describe, expect, it, vi } from 'vitest';
import { postLog } from './useLogQueue';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('postLog', () => {
  it('gives up on a stalled connection instead of holding the queue', async () => {
    const stall = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(stall.signal);
    // A connection that is accepted and then never answers: only an abort ends it.
    vi.stubGlobal(
      'fetch',
      vi.fn((_u: string, init: RequestInit) => new Promise<Response>((_, reject) => init.signal?.addEventListener('abort', () => reject(init.signal!.reason)))),
    );
    const sent = postLog({ gym: 'sst', sends: [] } as never);
    expect(timeout).toHaveBeenCalledWith(15_000);
    stall.abort(new DOMException('timed out', 'TimeoutError'));
    await expect(sent).rejects.toThrow('timed out');
  });
});
