import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../session';
import { UPLOAD_IDLE_MS, uploadBeta } from './useBeta';

/** Just enough XMLHttpRequest for uploadBeta: abort() fires onabort, as a browser does. */
class FakeXhr {
  static last: FakeXhr | null = null;
  upload: { onprogress: ((e: { loaded: number; total: number; lengthComputable: boolean }) => void) | null } = { onprogress: null };
  onabort: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onload: (() => void) | null = null;
  status = 0;
  responseText = '';
  withCredentials = false;
  aborted = false;
  constructor() {
    FakeXhr.last = this;
  }
  open() {}
  setRequestHeader() {}
  send() {}
  abort() {
    this.aborted = true;
    this.onabort?.();
  }
}

const file = new File([new Uint8Array(10)], 'clip.mp4', { type: 'video/mp4' });
const start = (signal?: AbortSignal) => uploadBeta({ climbId: 'c1', file, kind: 'send', durationMs: 1000, poster: null }, () => {}, signal);

beforeEach(() => {
  vi.useFakeTimers();
  FakeXhr.last = null;
  vi.stubGlobal('XMLHttpRequest', FakeXhr);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('uploadBeta', () => {
  it('resolves with the id the server sends', async () => {
    const p = start();
    const xhr = FakeXhr.last!;
    xhr.status = 201;
    xhr.responseText = '{"id":"b1"}';
    xhr.onload?.();
    await expect(p).resolves.toEqual({ id: 'b1' });
  });

  it('rejects "aborted" and stops the request when the signal aborts', async () => {
    const controller = new AbortController();
    const p = start(controller.signal);
    controller.abort();
    await expect(p).rejects.toMatchObject({ code: 'aborted' });
    expect(FakeXhr.last!.aborted).toBe(true);
  });

  it('rejects "timeout" after 30 s with no progress', async () => {
    const p = start();
    const caught = p.catch((e: unknown) => e);
    vi.advanceTimersByTime(UPLOAD_IDLE_MS - 1);
    expect(FakeXhr.last!.aborted).toBe(false);
    vi.advanceTimersByTime(1);
    const err = await caught;
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ code: 'timeout' });
  });

  it('progress keeps a slow upload alive', async () => {
    const p = start();
    const xhr = FakeXhr.last!;
    vi.advanceTimersByTime(UPLOAD_IDLE_MS - 1000);
    xhr.upload.onprogress?.({ loaded: 5, total: 10, lengthComputable: true });
    vi.advanceTimersByTime(UPLOAD_IDLE_MS - 1000);
    expect(xhr.aborted).toBe(false);
    xhr.status = 201;
    xhr.responseText = '{"id":"b1"}';
    xhr.onload?.();
    await expect(p).resolves.toEqual({ id: 'b1' });
  });

  it('rejects "timeout" on the request timeout event', async () => {
    const p = start();
    FakeXhr.last!.ontimeout?.();
    await expect(p).rejects.toMatchObject({ code: 'timeout' });
  });
});
