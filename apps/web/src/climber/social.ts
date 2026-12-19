// Who sent a climb, who follows whom, and the climbs two climbers share. MOCK-UP (2026-12-18, branch claude/who-sent): the
// worker doesn't answer these yet; the mock-up's own server does. The shapes are what it would send.
import { useQuery } from '@tanstack/react-query';
import { ApiError } from '../session';

export type Sender = { userId: string; name: string; own: boolean; at: number; flash: boolean; stars: number | null; feels: string | null };
/** `hidden`: climbers who sent it but keep their name or that day private. They are counted, never named. */
export type Senders = { people: Sender[]; hidden: number };
export type PersonLine = { userId: string; name: string; own: boolean; hardest: string | null; gym: string };
export type SharedClimb = { climbId: string; grade: string; holdColor: string; wall: string; at: number; flash: boolean };
export type ClimbSet = 'up' | 'both' | 'theirs';
/** What the fuller climber page adds to GET /api/climbers/:id. */
export type ClimberMore = { gym: string; height: string | null; reach: string | null; followers: number; following: number; up: SharedClimb[]; both: SharedClimb[]; theirs: SharedClimb[]; style: string[]; lists: { id: string; name: string; climbs: number }[] };

async function read<T>(path: string): Promise<T> {
  const res = await fetch(path, { credentials: 'same-origin' });
  if (!res.ok) throw new ApiError(res.status, 'failed');
  return (await res.json()) as T;
}
const opts = { retry: false, staleTime: 30_000 } as const;
const enc = encodeURIComponent;

export const useSenders = (climbId: string, on = true) => useQuery({ queryKey: ['senders', climbId], queryFn: () => read<Senders>(`/api/climbs/${enc(climbId)}/senders`), enabled: on, ...opts });
export const useFollows = (userId: string, which: 'followers' | 'following') => useQuery({ queryKey: ['follows-of', userId, which], queryFn: () => read<{ people: PersonLine[] }>(`/api/climbers/${enc(userId)}/${which}`), ...opts });
export const useClimberMore = (userId: string) => useQuery({ queryKey: ['climber-more', userId], queryFn: () => read<ClimberMore>(`/api/climbers/${enc(userId)}/more`), ...opts });

/** The mock-up's two open questions, from the address (?sent=a|b&page=a|b), kept for the visit. */
export type Pick = 'a' | 'b';
export function mockPick(key: 'sent' | 'page'): Pick {
  const asked = new URLSearchParams(window.location.search).get(key);
  if (asked === 'a' || asked === 'b') window.sessionStorage.setItem(`mock.${key}`, asked);
  return window.sessionStorage.getItem(`mock.${key}`) === 'b' ? 'b' : 'a';
}
