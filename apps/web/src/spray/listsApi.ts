// The list calls (/api/spray/walls/:id/lists, /api/spray/lists/:id, the problem's save and benchmark). Online only: what was loaded
// stays in the query cache for the session. A failed write throws an ApiError that also carries what the worker said (reason, limit, max).
import {
  SprayBenchmarkAnswerSchema,
  SprayListAddSchema,
  SprayListPageSchema,
  SprayListSummarySchema,
  SprayProblemListsSchema,
  SpraySaveAnswerSchema,
  SprayWallListsSchema,
  type SprayListCreate,
  type SprayListPage,
  type SprayListPatch,
  type SprayListSummary,
  type SprayProblemLists,
  type SprayWallLists,
} from '@vekt/shared';
import { ApiError } from '../session';

export const wallListsKey = (wallId: string) => ['spray', 'lists', wallId] as const;
export const listKey = (listId: string) => ['spray', 'list', listId] as const;
export const savedKey = (wallId: string) => ['spray', 'saved', wallId] as const;
export const problemListsKey = (problemId: string) => ['spray', 'problemLists', problemId] as const;

type SprayListAdd = ReturnType<typeof SprayListAddSchema.parse>;
type SprayBenchmarkAnswer = ReturnType<typeof SprayBenchmarkAnswerSchema.parse>;
type SpraySaveAnswer = ReturnType<typeof SpraySaveAnswerSchema.parse>;

export type ListError = ApiError & { reason?: string; limit?: string; max?: number };

const enc = encodeURIComponent;

export const sprayListPath = (listId: string): string => `/spray/list/${enc(listId)}`;
/** The link a share carries: the app's own origin in a browser, the site's address in the phone apps. */
export const sprayListShareUrl = (listId: string, env: { native: boolean; origin: string; apiBase: string }): string => `${env.native ? env.apiBase : env.origin}${sprayListPath(listId)}`;
const wall = (id: string) => `/api/spray/walls/${enc(id)}`;
const list = (id: string) => `/api/spray/lists/${enc(id)}`;
const problem = (id: string) => `/api/spray/problems/${enc(id)}`;
const read: RequestInit = { credentials: 'same-origin' };
const json = (method: string, body: unknown): RequestInit => ({ method, credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const plain = (method: string): RequestInit => ({ method, credentials: 'same-origin' });

async function fail(res: Response): Promise<never> {
  const j: unknown = await res.json().catch(() => ({}));
  const o = (typeof j === 'object' && j !== null ? j : {}) as Record<string, unknown>;
  const err: ListError = new ApiError(res.status, typeof o.error === 'string' ? o.error : 'failed');
  if (typeof o.reason === 'string') err.reason = o.reason;
  if (typeof o.limit === 'string') err.limit = o.limit;
  if (typeof o.max === 'number') err.max = o.max;
  throw err;
}

async function body<T>(res: Response, schema: { parse: (v: unknown) => T }): Promise<T> {
  if (!res.ok) return fail(res);
  return schema.parse(await res.json());
}

/** A read: 404 (unknown, or not yours to see) is `null`. */
async function readOrNull<T>(url: string, schema: { parse: (v: unknown) => T }): Promise<T | null> {
  const res = await fetch(url, read);
  if (res.status === 404) return null;
  return body(res, schema);
}

async function done(res: Response): Promise<void> {
  if (!res.ok) return fail(res);
}

export const fetchWallLists = (wallId: string): Promise<SprayWallLists | null> => readOrNull(`${wall(wallId)}/lists`, SprayWallListsSchema);
export const fetchList = (listId: string): Promise<SprayListPage | null> => readOrNull(list(listId), SprayListPageSchema);
export const fetchSaved = (wallId: string): Promise<SprayListPage | null> => readOrNull(`${wall(wallId)}/saved`, SprayListPageSchema);
export const fetchProblemLists = (problemId: string): Promise<SprayProblemLists | null> => readOrNull(`${problem(problemId)}/lists`, SprayProblemListsSchema);

/** The id is in the body: the caller makes it with crypto.randomUUID() before the first try and sends the same one on a retry. */
export const createList = async (wallId: string, b: SprayListCreate): Promise<SprayListSummary> => body(await fetch(`${wall(wallId)}/lists`, json('POST', b)), SprayListSummarySchema);
export const patchList = async (listId: string, b: SprayListPatch): Promise<SprayListSummary> => body(await fetch(list(listId), json('PATCH', b)), SprayListSummarySchema);
export async function deleteList(listId: string): Promise<void> {
  const res = await fetch(list(listId), plain('DELETE'));
  if (!res.ok && res.status !== 404) return fail(res); // 404: already gone
}

/** Adds (PUT) or takes out (DELETE). Taking out answers `null`, and so does a list that is gone. */
export async function setInList(listId: string, problemId: string, on: boolean): Promise<SprayListAdd | null> {
  const res = await fetch(`${list(listId)}/problems/${enc(problemId)}`, plain(on ? 'PUT' : 'DELETE'));
  if (res.status === 404) return null;
  if (!on) return done(res).then(() => null);
  return body(res, SprayListAddSchema);
}

export const putOrder = async (listId: string, problems: string[]): Promise<void> => done(await fetch(`${list(listId)}/order`, json('PUT', { problems })));
export const putGymOrder = async (wallId: string, lists: string[]): Promise<void> => done(await fetch(`${wall(wallId)}/lists/order`, json('PUT', { lists })));

export const setBenchmark = async (problemId: string, on: boolean): Promise<SprayBenchmarkAnswer> => body(await fetch(`${problem(problemId)}/benchmark`, plain(on ? 'PUT' : 'DELETE')), SprayBenchmarkAnswerSchema);
export const setSaved = async (problemId: string, on: boolean): Promise<SpraySaveAnswer> => body(await fetch(`${problem(problemId)}/save`, plain(on ? 'PUT' : 'DELETE')), SpraySaveAnswerSchema);
