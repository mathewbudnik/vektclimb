// The lists calls (/api/me/lists, /api/lists). Online only. A 404 on a read is data ("not available"); a write
// that fails throws ApiError(status, code) so the screens can word it (see copy.ts).
import type { ListPage, MyList } from '@vekt/shared';
import { API_BASE, isNative } from '../native/platform';
import { ApiError } from '../session';
import { listPath, listShareUrl as shareUrl } from './copy';

export { listPath };
export { signedOut } from '../climber/api';

export const MY_LISTS_KEY = ['lists', 'mine'] as const;
export const myListsForKey = (climbId: string) => ['lists', 'mine', climbId] as const;
export const listKey = (id: string) => ['lists', 'page', id] as const;

export const listShareUrl = (id: string): string => shareUrl(id, { native: isNative(), origin: location.origin, apiBase: API_BASE });

const codeOf = (json: unknown): string => (typeof (json as { error?: unknown } | null)?.error === 'string' ? (json as { error: string }).error : 'failed');

async function send(method: string, url: string, body?: unknown): Promise<unknown> {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const json: unknown = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, codeOf(json), (json as { field?: string } | null)?.field);
  return json;
}

const one = (id: string) => `/api/lists/${encodeURIComponent(id)}`;

export async function fetchMyLists(climbId?: string): Promise<{ lists: MyList[] }> {
  const res = await fetch(`/api/me/lists${climbId ? `?climb=${encodeURIComponent(climbId)}` : ''}`, { credentials: 'same-origin' });
  if (!res.ok) throw new ApiError(res.status, 'failed');
  const { MyListsSchema } = await import('@vekt/shared');
  return MyListsSchema.parse(await res.json());
}

/** null for "not available" (404): the worker answers one 404 for every reason a list isn't open to you. */
export async function fetchList(id: string): Promise<ListPage | null> {
  const res = await fetch(one(id), { credentials: 'same-origin' });
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status, 'failed');
  const { ListPageSchema } = await import('@vekt/shared');
  return ListPageSchema.parse(await res.json());
}

export async function createList(input: { name: string; public: boolean }): Promise<{ id: string }> {
  const json = await send('POST', '/api/lists', input);
  return { id: String((json as { id?: unknown }).id ?? '') };
}
export const patchList = async (id: string, patch: { name?: string; public?: boolean }): Promise<void> => void (await send('PATCH', one(id), patch));
export const deleteList = async (id: string): Promise<void> => void (await send('DELETE', one(id)));
export const addToList = async (id: string, climbId: string): Promise<void> => void (await send('PUT', `${one(id)}/climbs/${encodeURIComponent(climbId)}`));
export const removeFromList = async (id: string, climbId: string): Promise<void> => void (await send('DELETE', `${one(id)}/climbs/${encodeURIComponent(climbId)}`));
