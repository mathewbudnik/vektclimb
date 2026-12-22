import { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sprayListKey } from './api';
import { ApiError } from '../session';
import { createList, deleteList, fetchList, fetchProblemLists, fetchSaved, fetchWallLists, listKey, problemListsKey, putGymOrder, putOrder, savedKey, setBenchmark, setInList, setSaved, wallListsKey, patchList, sprayListPath, sprayListShareUrl, type ListError } from './listsApi';

const reply = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const stub = (res: Response) => {
  const f = vi.fn(async (..._a: unknown[]) => res.clone());
  vi.stubGlobal('fetch', f);
  return f;
};
const caught = async (p: Promise<unknown>): Promise<ListError> => {
  try {
    await p;
  } catch (e) {
    return e as ListError;
  }
  throw new Error('did not throw');
};
afterEach(() => vi.unstubAllGlobals());

const U = '00000000-0000-4000-8000-000000000001';
const summary = { id: U, kind: 'personal', name: 'Warm-ups', color: null, public: false, count: 0, sent: 0, pastCount: 0, updatedAt: 1 };
const wallLists = { canEdit: false, gym: [], saved: { count: 0, sent: 0, onPhoto: 0 }, mine: [summary] };
const page = { id: U, kind: 'personal', name: 'Warm-ups', description: null, color: null, public: false, own: true, canEdit: true, owner: null, wall: { id: 'w1', name: '30° wall', angleDeg: 30 }, items: [], count: 0, sent: 0, updatedAt: 1 };

describe('keys', () => {
  it('are stable arrays under spray', () => {
    expect(wallListsKey('w1')).toEqual(['spray', 'lists', 'w1']);
    expect(listKey('l1')).toEqual(['spray', 'list', 'l1']);
    expect(savedKey('w1')).toEqual(['spray', 'saved', 'w1']);
    expect(problemListsKey('p1')).toEqual(['spray', 'problemLists', 'p1']);
  });
  it('a list page never shares a key with a gym’s wall list, so refreshing one leaves the other alone', () => {
    const qc = new QueryClient();
    qc.setQueryData(sprayListKey('sst'), { walls: [] });
    qc.setQueryData(listKey('sst'), page);
    expect(qc.getQueryData(listKey('sst'))).toBe(page);
    expect(qc.getQueryCache().findAll({ queryKey: ['spray', 'list'] }).map((q) => q.queryKey)).toEqual([listKey('sst')]);
  });
});

describe('reads', () => {
  it('parse the answer and send the cookie', async () => {
    const f = stub(reply(200, wallLists));
    expect(await fetchWallLists('w 1')).toEqual(wallLists);
    expect(f.mock.calls[0]![0]).toBe('/api/spray/walls/w%201/lists');
    expect(f.mock.calls[0]![1]).toMatchObject({ credentials: 'same-origin' });
    stub(reply(200, page));
    expect((await fetchList('l1'))?.name).toBe('Warm-ups');
    stub(reply(200, { ...page, id: null, kind: 'saved', own: true }));
    expect((await fetchSaved('w1'))?.kind).toBe('saved');
    stub(reply(200, { saved: true, benchmark: false, canBenchmark: false, lists: [{ id: 'l1', kind: 'personal', name: 'A', has: true }] }));
    expect((await fetchProblemLists('p1'))?.lists).toHaveLength(1);
  });
  it('read a 404 as null and another refusal as an ApiError', async () => {
    stub(reply(404, { error: 'not_found' }));
    expect(await fetchWallLists('w1')).toBeNull();
    expect(await fetchList('l1')).toBeNull();
    expect(await fetchSaved('w1')).toBeNull();
    expect(await fetchProblemLists('p1')).toBeNull();
    stub(reply(401, { error: 'unauthorized' }));
    const e = await caught(fetchList('l1'));
    expect(e).toBeInstanceOf(ApiError);
    expect([e.status, e.code]).toEqual([401, 'unauthorized']);
  });
});

describe('writes', () => {
  it('createList posts the body as given, so a retry sends the same id', async () => {
    const f = stub(reply(201, summary));
    const body = { id: U, kind: 'personal' as const, name: 'Warm-ups', public: false, description: null, color: null };
    expect((await createList('w1', body)).id).toBe(U);
    await createList('w1', body);
    const [url, init] = f.mock.calls[0]! as [string, RequestInit];
    expect(url).toBe('/api/spray/walls/w1/lists');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string).id).toBe(U);
    expect(f.mock.calls[1]![1]).toEqual(init);
  });
  it('patchList, deleteList', async () => {
    const f = stub(reply(200, summary));
    await patchList('l1', { name: 'New' });
    expect(f.mock.calls[0]![0]).toBe('/api/spray/lists/l1');
    expect((f.mock.calls[0]![1] as RequestInit).method).toBe('PATCH');
    const d = stub(reply(204));
    await deleteList('l1');
    expect((d.mock.calls[0]![1] as RequestInit).method).toBe('DELETE');
    stub(reply(404, { error: 'not_found' }));
    await deleteList('l1'); // already gone
  });
  it('setInList puts or deletes; a delete reads null', async () => {
    const f = stub(reply(200, { added: true, count: 3 }));
    expect(await setInList('l1', 'p1', true)).toEqual({ added: true, count: 3 });
    expect(f.mock.calls[0]![0]).toBe('/api/spray/lists/l1/problems/p1');
    expect((f.mock.calls[0]![1] as RequestInit).method).toBe('PUT');
    const d = stub(reply(204));
    expect(await setInList('l1', 'p1', false)).toBeNull();
    expect((d.mock.calls[0]![1] as RequestInit).method).toBe('DELETE');
  });
  it('putOrder and putGymOrder send the id lists', async () => {
    const f = stub(reply(200, { ok: true }));
    await putOrder('l1', ['a', 'b']);
    expect(f.mock.calls[0]![0]).toBe('/api/spray/lists/l1/order');
    expect(JSON.parse((f.mock.calls[0]![1] as RequestInit).body as string)).toEqual({ problems: ['a', 'b'] });
    await putGymOrder('w1', ['x']);
    expect(f.mock.calls[1]![0]).toBe('/api/spray/walls/w1/lists/order');
    expect(JSON.parse((f.mock.calls[1]![1] as RequestInit).body as string)).toEqual({ lists: ['x'] });
  });
  it('setBenchmark and setSaved use PUT to turn on, DELETE to turn off', async () => {
    const f = stub(reply(200, { benchmark: true }));
    expect(await setBenchmark('p1', true)).toEqual({ benchmark: true });
    expect(f.mock.calls[0]![0]).toBe('/api/spray/problems/p1/benchmark');
    const g = stub(reply(200, { saved: false }));
    expect(await setSaved('p1', false)).toEqual({ saved: false });
    expect(g.mock.calls[0]![0]).toBe('/api/spray/problems/p1/save');
    expect((g.mock.calls[0]![1] as RequestInit).method).toBe('DELETE');
  });
  it('a refusal carries code, reason, limit and max', async () => {
    stub(reply(409, { error: 'lists_full', max: 50 }));
    const e = await caught(createList('w1', { id: U, kind: 'personal', name: 'x', public: false, description: null, color: null }));
    expect([e.status, e.code, e.max]).toEqual([409, 'lists_full', 50]);
    stub(reply(429, { error: 'rate_limited', limit: 'list' }));
    expect((await caught(setSaved('p1', true))).limit).toBe('list');
    stub(reply(400, { error: 'invalid', reason: 'shape' }));
    expect((await caught(patchList('l1', { name: 'x' }))).reason).toBe('shape');
  });
});

describe('the share link', () => {
  it('is the list page address on the app origin, or the site in the phone apps', () => {
    expect(sprayListPath('a b')).toBe('/spray/list/a%20b');
    expect(sprayListShareUrl('l1', { native: false, origin: 'https://vekt.example', apiBase: 'https://api.example' })).toBe('https://vekt.example/spray/list/l1');
    expect(sprayListShareUrl('l1', { native: true, origin: 'capacitor://localhost', apiBase: 'https://api.example' })).toBe('https://api.example/spray/list/l1');
  });
});
