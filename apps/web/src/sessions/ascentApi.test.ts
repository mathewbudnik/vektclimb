import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../session';
import { deleteAscent, editAscent, editBody, failureLine, refreshAfterAscentChange, whereToAfter } from './ascentApi';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn(async () => json({ ok: true, sessionId: 'u:sst:2026-12-01' }));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('deleteAscent', () => {
  it('sends DELETE to the send', async () => {
    await deleteAscent('a 1');
    expect(fetchMock).toHaveBeenCalledWith('/api/me/ascents/a%201', { method: 'DELETE', credentials: 'same-origin' });
  });
  it.each([404, 409, 429])('turns a %i into an ApiError', async (status) => {
    fetchMock.mockResolvedValueOnce(json({ error: 'nope' }, status));
    await expect(deleteAscent('a1')).rejects.toMatchObject({ status, code: 'nope' });
    fetchMock.mockResolvedValueOnce(json({ error: 'nope' }, status));
    await expect(deleteAscent('a1')).rejects.toBeInstanceOf(ApiError);
  });
});

describe('editAscent', () => {
  it('PATCHes the body and returns the session id', async () => {
    const r = await editAscent('a1', { day: '2026-11-30', note: 'x' });
    expect(r).toEqual({ sessionId: 'u:sst:2026-12-01' });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/me/ascents/a1');
    expect(init).toMatchObject({ method: 'PATCH', credentials: 'same-origin', headers: { 'content-type': 'application/json' } });
    expect(JSON.parse(init.body)).toEqual({ day: '2026-11-30', note: 'x' });
  });
  it('turns 409 into an ApiError', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: 'day_locked' }, 409));
    await expect(editAscent('a1', { day: '2026-11-30' })).rejects.toMatchObject({ status: 409, code: 'day_locked' });
  });
});

describe('refreshAfterAscentChange', () => {
  it('invalidates every place the send showed', async () => {
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, 'invalidateQueries');
    await refreshAfterAscentChange(qc);
    const keys = spy.mock.calls.map((c) => (c[0] as { queryKey: readonly unknown[] }).queryKey);
    for (const k of [['session'], ['sessions'], ['weeks'], ['progress'], ['sent'], ['projects'], ['my-climbs'], ['climb-page'], ['feed'], ['dna'], ['profile'], ['me'], ['crew'], ['inbox']]) expect(keys).toContainEqual(k);
  });
});

describe('editBody', () => {
  const base = { sessionDay: '2026-12-01', today: '2026-12-05', savedNote: 'old', canMoveDay: true };
  it('sends nothing for nothing changed', () => {
    expect(editBody({ ...base, when: '2026-12-01', note: 'old' })).toEqual({});
  });
  it('sends only the note when only it changed, and an empty note clears', () => {
    expect(editBody({ ...base, when: '2026-12-01', note: 'new' })).toEqual({ note: 'new' });
    expect(editBody({ ...base, when: '2026-12-01', note: '' })).toEqual({ note: '' });
  });
  it('sends only the day when only it changed; today means the gym today', () => {
    expect(editBody({ ...base, when: '2026-11-30', note: 'old' })).toEqual({ day: '2026-11-30' });
    expect(editBody({ ...base, when: 'today', note: 'old' })).toEqual({ day: '2026-12-05' });
  });
  it('never sends a day when it cannot move', () => {
    expect(editBody({ ...base, canMoveDay: false, when: '2026-11-30', note: 'old' })).toEqual({});
  });
});

describe('failureLine', () => {
  it('429 names the hourly limit, anything else is the connection line', () => {
    expect(failureLine(new ApiError(429, 'rate_limited'))).toBe('Too many deletes in the last hour. Try again later.');
    expect(failureLine(new ApiError(404, 'no_send'))).toBe('This send is already gone. Refresh the page.');
    expect(failureLine(new ApiError(409, 'day_locked'))).toBe("The day can't be changed on this send.");
    expect(failureLine(new ApiError(400, 'bad_day'))).toBe("That day can't be used for this climb.");
    expect(failureLine(new ApiError(500, 'x'))).toBe("Couldn't save. Check your connection and try again.");
    expect(failureLine(new TypeError('Failed to fetch'))).toBe("Couldn't save. Check your connection and try again.");
  });
});

describe('whereToAfter', () => {
  it('delete: stay with climbs left, leave on the last one', () => {
    expect(whereToAfter({ kind: 'deleted' }, 'u:sst:2026-12-01', 3)).toBe('stay');
    expect(whereToAfter({ kind: 'deleted' }, 'u:sst:2026-12-01', 1)).toBe('back');
  });
  it('edit: same session stays; moved off the last climb follows it', () => {
    expect(whereToAfter({ kind: 'edited', sessionId: 'u:sst:2026-12-01' }, 'u:sst:2026-12-01', 1)).toBe('stay');
    expect(whereToAfter({ kind: 'edited', sessionId: 'u:sst:2026-11-30' }, 'u:sst:2026-12-01', 2)).toBe('stay');
    expect(whereToAfter({ kind: 'edited', sessionId: 'u:sst:2026-11-30' }, 'u:sst:2026-12-01', 1)).toEqual({ to: 'u:sst:2026-11-30' });
  });
});
