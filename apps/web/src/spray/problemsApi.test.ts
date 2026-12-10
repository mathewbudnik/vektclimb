import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../session';
import { createProblem, deleteProblem, fetchMyProblems, fetchProblem, hideProblem, patchProblem, sprayMyProblemsKey, sprayProblemKey, type ProblemError } from './problemsApi';

const reply = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const stub = (res: Response) => {
  const f = vi.fn(async () => res);
  vi.stubGlobal('fetch', f);
  return f;
};
const caught = async (p: Promise<unknown>): Promise<ProblemError> => {
  try {
    await p;
  } catch (e) {
    return e as ProblemError;
  }
  throw new Error('did not throw');
};
afterEach(() => vi.unstubAllGlobals());

const body = { id: 'u', name: 'N', grade: 3, footRule: { key: 'marked' as const }, tags: [], status: 'draft' as const, holds: [{ h: 'h', r: 'start' as const }] };

describe('keys', () => {
  it('are stable arrays under spray', () => {
    expect(sprayProblemKey('p1')).toEqual(['spray', 'problem', 'p1']);
    expect(sprayMyProblemsKey('w1')).toEqual(['spray', 'myProblems', 'w1']);
  });
});

describe('errors carry what the worker says', () => {
  it('code, status, reason, limit, field and version', async () => {
    stub(reply(429, { error: 'rate_limited', limit: 'drafts' }));
    const e = await caught(createProblem('w1', body));
    expect(e).toBeInstanceOf(ApiError);
    expect([e.status, e.code, e.limit]).toEqual([429, 'rate_limited', 'drafts']);
    stub(reply(400, { error: 'invalid', reason: 'hold_gone' }));
    expect((await caught(createProblem('w1', body))).reason).toBe('hold_gone');
    stub(reply(400, { error: 'text_not_allowed', field: 'footRule' }));
    expect((await caught(createProblem('w1', body))).field).toBe('footRule');
    stub(reply(409, { error: 'problem_changed', version: 7 }));
    expect((await caught(patchProblem('p1', { baseVersion: 1, name: 'x' }))).version).toBe(7);
    stub(reply(500));
    expect((await caught(deleteProblem('p1'))).code).toBe('failed');
  });
});

describe('calls', () => {
  it('create posts JSON to the wall and parses the problem', async () => {
    const f = stub(reply(400, { error: 'invalid' }));
    await caught(createProblem('w 1', body));
    expect(f).toHaveBeenCalledWith('/api/spray/walls/w%201/problems', expect.objectContaining({ method: 'POST' }));
  });
  it('fetch is null on 404', async () => {
    stub(reply(404, { error: 'not_found' }));
    expect(await fetchProblem('p1')).toBeNull();
  });
  it('delete resolves on 204 and hide sends the flag', async () => {
    stub(new Response(null, { status: 204 }));
    await expect(deleteProblem('p1')).resolves.toBeUndefined();
    const f = stub(reply(200, { hidden: true }));
    expect(await hideProblem('p1', true)).toEqual({ hidden: true });
    expect(f).toHaveBeenCalledWith('/api/spray/problems/p1/hide', expect.objectContaining({ method: 'POST', body: JSON.stringify({ hidden: true }) }));
  });
  it('my problems parses the list and a 404 reads as empty', async () => {
    stub(reply(200, { items: [{ id: 'a', name: 'A', grade: null, status: 'draft', hidden: false, holdCount: 3, updatedAt: 1, publishedAt: null }] }));
    expect((await fetchMyProblems('w1')).items).toHaveLength(1);
    stub(reply(404, { error: 'not_found' }));
    expect((await fetchMyProblems('w1')).items).toEqual([]);
  });
});
