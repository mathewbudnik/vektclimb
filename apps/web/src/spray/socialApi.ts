// The social calls on a spray problem (/api/spray/problems/:id/…, /logs/:id, /comments/:id). Online only except the log POST, which the
// offline queue (logQueue.ts) also makes. A failed write throws an ApiError that also carries what the worker said (reason, limit).
import {
  SprayActivityPageSchema,
  SprayCommentSchema,
  SprayCommentsPageSchema,
  SprayLikeAnswerSchema,
  SprayLogAnswerSchema,
  SpraySocialSchema,
  SprayVoteAnswerSchema,
  type SprayActivityPage,
  type SprayComment,
  type SprayCommentsPage,
  type SprayLikeAnswer,
  type SprayLogAnswer,
  type SprayLogCreate,
  type SprayLogPatch,
  type SpraySocial,
  type SprayVoteAnswer,
} from '@vekt/shared';
import { ApiError } from '../session';

export const spraySocialKey = (id: string) => ['spray', 'social', id] as const;
export const sprayActivityKey = (id: string) => ['spray', 'activity', id] as const;
export const sprayCommentsKey = (id: string) => ['spray', 'comments', id] as const;

export type SocialError = ApiError & { reason?: string; limit?: string };

const problem = (id: string) => `/api/spray/problems/${encodeURIComponent(id)}`;
const json = (method: string, body: unknown): RequestInit => ({ method, credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const read: RequestInit = { credentials: 'same-origin' };

async function fail(res: Response): Promise<never> {
  const j: unknown = await res.json().catch(() => ({}));
  const o = (typeof j === 'object' && j !== null ? j : {}) as Record<string, unknown>;
  const err: SocialError = new ApiError(res.status, typeof o.error === 'string' ? o.error : 'failed');
  if (typeof o.reason === 'string') err.reason = o.reason;
  if (typeof o.limit === 'string') err.limit = o.limit;
  throw err;
}

async function body<T>(res: Response, schema: { parse: (v: unknown) => T }): Promise<T> {
  if (!res.ok) return fail(res);
  return schema.parse(await res.json());
}

const withCursor = (url: string, cursor: string): string => (cursor ? `${url}?cursor=${encodeURIComponent(cursor)}` : url);

export const fetchSocial = async (id: string): Promise<SpraySocial> => body(await fetch(`${problem(id)}/social`, read), SpraySocialSchema);
export const fetchActivity = async (id: string, cursor: string): Promise<SprayActivityPage> => body(await fetch(withCursor(`${problem(id)}/activity`, cursor), read), SprayActivityPageSchema);
export const fetchComments = async (id: string, cursor: string): Promise<SprayCommentsPage> => body(await fetch(withCursor(`${problem(id)}/comments`, cursor), read), SprayCommentsPageSchema);

export const postLog = async (id: string, b: SprayLogCreate): Promise<SprayLogAnswer> => body(await fetch(`${problem(id)}/logs`, json('POST', b)), SprayLogAnswerSchema);
export const patchLog = async (logId: string, b: SprayLogPatch): Promise<SprayLogAnswer> => body(await fetch(`/api/spray/logs/${encodeURIComponent(logId)}`, json('PATCH', b)), SprayLogAnswerSchema);
export async function deleteLog(logId: string): Promise<void> {
  const res = await fetch(`/api/spray/logs/${encodeURIComponent(logId)}`, { method: 'DELETE', credentials: 'same-origin' });
  if (!res.ok) return fail(res);
}

export const setLike = async (id: string, want: boolean): Promise<SprayLikeAnswer> => body(await fetch(`${problem(id)}/like`, { method: want ? 'PUT' : 'DELETE', credentials: 'same-origin' }), SprayLikeAnswerSchema);
/** `null` takes the vote back. */
export const putVote = async (id: string, grade: number | null): Promise<SprayVoteAnswer> => body(await fetch(`${problem(id)}/vote`, json('PUT', { grade })), SprayVoteAnswerSchema);

export const postComment = async (id: string, commentId: string, text: string): Promise<SprayComment> => body(await fetch(`${problem(id)}/comments`, json('POST', { id: commentId, body: text })), SprayCommentSchema);
export const patchComment = async (commentId: string, text: string): Promise<SprayComment> => body(await fetch(`/api/spray/comments/${encodeURIComponent(commentId)}`, json('PATCH', { body: text })), SprayCommentSchema);
export async function deleteComment(commentId: string): Promise<void> {
  const res = await fetch(`/api/spray/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE', credentials: 'same-origin' });
  if (!res.ok && res.status !== 404) return fail(res); // 404: already gone
}
