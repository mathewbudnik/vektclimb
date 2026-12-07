// One session's page data (spec 2026-12-06-sessions-feed, call 4). A 404 is data, not an error: the worker answers
// the same 404 for a session that doesn't exist and one you may not open, and the page says "isn't available" for both.
import { useQuery } from '@tanstack/react-query';
import { parseSessionId, type SessionDetail } from '@vekt/shared';
import { ApiError } from '../session';

export const sessionDetailKey = (id: string) => ['session', id] as const;

/** The API path for a session id `{userId}:{gym}:{day}`, or null when the id isn't one. */
export function sessionApiPath(id: string): string | null {
  const parts = parseSessionId(id);
  if (!parts) return null;
  return `/api/sessions/${encodeURIComponent(parts.userId)}/${encodeURIComponent(parts.gym)}/${encodeURIComponent(parts.day)}`;
}

/** The route param as a session id. The router hands it back decoded; an address typed with `%3A` still works. */
export function idFromParam(param: string): string {
  if (!param.includes('%')) return param;
  try {
    return decodeURIComponent(param);
  } catch {
    return param;
  }
}

/** null for "not available" (404 or an id that isn't one). */
export async function fetchSessionDetail(id: string): Promise<SessionDetail | null> {
  const path = sessionApiPath(id);
  if (!path) return null;
  const res = await fetch(path, { credentials: 'same-origin' });
  if (res.status === 404) return null;
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    throw new ApiError(res.status, json.error ?? 'failed');
  }
  const { SessionDetailSchema } = await import('@vekt/shared');
  return SessionDetailSchema.parse(await res.json());
}

export function useSessionDetail(id: string) {
  return useQuery({ queryKey: sessionDetailKey(id), queryFn: () => fetchSessionDetail(id), retry: false, staleTime: 15_000 });
}
