// The problem calls (/api/spray/walls/:id/problems, /api/spray/problems/:id). Online only. A 404 on a read is data ("not available");
// a failed write throws an ApiError that also carries what the worker said (reason, limit, field, version) for problemsCopy.ts.
import type { SprayMyProblems, SprayProblem, SprayProblemCreate, SprayProblemPatch } from '@vekt/shared';
import { ApiError } from '../session';

export { signedOut } from '../climber/api';

export const sprayProblemKey = (id: string) => ['spray', 'problem', id] as const;
export const sprayMyProblemsKey = (wallId: string) => ['spray', 'myProblems', wallId] as const;

export type ProblemError = ApiError & { reason?: string; limit?: string; version?: number };

const wallBase = (id: string) => `/api/spray/walls/${encodeURIComponent(id)}/problems`;
const problemBase = (id: string) => `/api/spray/problems/${encodeURIComponent(id)}`;
const json = (method: string, body: unknown): RequestInit => ({ method, credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

async function fail(res: Response): Promise<never> {
  const j: unknown = await res.json().catch(() => ({}));
  const o = (typeof j === 'object' && j !== null ? j : {}) as Record<string, unknown>;
  const err: ProblemError = new ApiError(res.status, typeof o.error === 'string' ? o.error : 'failed', typeof o.field === 'string' ? o.field : undefined);
  if (typeof o.reason === 'string') err.reason = o.reason;
  if (typeof o.limit === 'string') err.limit = o.limit;
  if (typeof o.version === 'number') err.version = o.version;
  throw err;
}

async function parsed(res: Response): Promise<SprayProblem> {
  const { SprayProblemSchema } = await import('@vekt/shared');
  return SprayProblemSchema.parse(await res.json()) as SprayProblem;
}

/** 201 for a new problem, 200 when this id was already saved by the same setter: both are the stored problem. */
export async function createProblem(wallId: string, body: SprayProblemCreate): Promise<SprayProblem> {
  const res = await fetch(wallBase(wallId), json('POST', body));
  if (!res.ok) return fail(res);
  return parsed(res);
}

/** null for "not available" (404): a draft that isn't yours, a hidden or deleted problem and an unknown id all answer the same. */
export async function fetchProblem(id: string): Promise<SprayProblem | null> {
  const res = await fetch(problemBase(id), { credentials: 'same-origin' });
  if (res.status === 404) return null;
  if (!res.ok) return fail(res);
  return parsed(res);
}

export async function patchProblem(id: string, body: SprayProblemPatch): Promise<SprayProblem> {
  const res = await fetch(problemBase(id), json('PATCH', body));
  if (!res.ok) return fail(res);
  return parsed(res);
}

export async function deleteProblem(id: string): Promise<void> {
  const res = await fetch(problemBase(id), { method: 'DELETE', credentials: 'same-origin' });
  if (!res.ok) return fail(res);
}

export async function hideProblem(id: string, hidden: boolean): Promise<{ hidden: boolean }> {
  const res = await fetch(`${problemBase(id)}/hide`, json('POST', { hidden }));
  if (!res.ok) return fail(res);
  const o = (await res.json()) as { hidden?: unknown };
  return { hidden: o.hidden === true };
}

/** The caller's own problems on a wall. A wall that isn't there reads as no problems. */
export async function fetchMyProblems(wallId: string): Promise<SprayMyProblems> {
  const res = await fetch(wallBase(wallId), { credentials: 'same-origin' });
  if (res.status === 404) return { items: [] };
  if (!res.ok) return fail(res);
  const { SprayMyProblemsSchema } = await import('@vekt/shared');
  return SprayMyProblemsSchema.parse(await res.json());
}
