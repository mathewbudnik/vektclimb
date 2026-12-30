// The crew page's reads and its refresh: GET /api/crews/mine/month, and GET /api/crews/invite/:code for an invite link.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { CrewInvite, CrewMonth } from '@vekt/shared';
import { API_BASE, isNative } from '../native/platform';
import { ApiError, useMe, useRefreshMe } from '../session';
import { crewInviteUrl } from './copy';
import { CREW_KEY } from './useCrew';

export const CREW_MONTH_KEY = ['crew-month'] as const;
export const crewInviteKey = (code: string) => ['crew-invite', code] as const;

async function read(url: string): Promise<unknown> {
  const res = await fetch(url, { credentials: 'same-origin' });
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new ApiError(res.status, json.error ?? 'failed');
  return json;
}

/** null when the climber has no crew (404). */
async function fetchCrewMonth(): Promise<CrewMonth | null> {
  try {
    const json = await read('/api/crews/mine/month');
    return (await import('@vekt/shared')).CrewMonthSchema.parse(json);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

/** `crewId`: the crew to show, the climber's own unless the page holds the one just left. Another crew's month is not shown while the new one loads. */
export function useCrewMonth(crewId?: string | null) {
  const me = useMe();
  const id = crewId ?? me.data?.crewId ?? null;
  const q = useQuery({ networkMode: 'always', refetchOnReconnect: true, queryKey: CREW_MONTH_KEY, queryFn: fetchCrewMonth, enabled: id !== null, retry: false, staleTime: 15_000 });
  const data = id !== null && q.data && (q.data.id === id || !q.isFetching) ? q.data : undefined;
  return { data, none: q.data === null && !q.isFetching, isError: q.isError, refetch: q.refetch };
}

async function fetchCrewInvite(code: string): Promise<CrewInvite> {
  const json = await read(`/api/crews/invite/${code}`);
  return (await import('@vekt/shared')).CrewInviteSchema.parse(json);
}

/** Read once: each look at a wrong code counts toward the server's hourly limit. */
export const useCrewInvite = (code: string) => useQuery({ networkMode: 'always', refetchOnReconnect: true, queryKey: crewInviteKey(code), queryFn: () => fetchCrewInvite(code), retry: false, staleTime: Infinity, refetchOnWindowFocus: false });

/** After creating, joining, leaving or a goal: everything that shows the crew. */
export function useRefreshCrew(): () => Promise<unknown> {
  const qc = useQueryClient();
  const refreshMe = useRefreshMe();
  return () => Promise.all([...[CREW_MONTH_KEY, CREW_KEY, ['feed']].map((queryKey) => qc.invalidateQueries({ queryKey })), refreshMe()]);
}

/** The invite link for this device: the page's origin in a browser, the site in the apps. */
export const currentCrewInviteUrl = (code: string): string => crewInviteUrl(code, { native: isNative(), origin: location.origin, apiBase: API_BASE });
