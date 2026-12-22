// Client side of sign-in: who is signed in, which providers are on, and the auth calls.
import type { GymSlug, Me, Providers, ReactionKind } from '@vekt/shared';
import { keepPreviousData, notifyManager, useQuery, useQueryClient, type Query, type QueryClient } from '@tanstack/react-query';
import { useGym } from './gym/GymContext';
import { MY_CLIMBS_KEY } from './projects/useClimbState';
import { PROJECTS_KEY } from './projects/useProjects';

const schemas = () => import('@vekt/shared');

/** The player each cache last saw (null: signed out), and the queries that are nobody's: they stay on a change of player. */
const lastPlayer = new WeakMap<QueryClient, string | null>();
const NOBODYS = new Set<unknown>(['me', 'gym', 'auth-providers']);

/**
 * Sign-out, deletion, expiry or another sign-in: every query but the gym's is reset, so nothing the last player saw
 * (their sent marks, profile, sessions, inbox) shows for the next. Reset, not removed, so a screen still watching one
 * (the map's sent marks) lets go of it too.
 */
function onPlayer(qc: QueryClient, id: string | null): void {
  if (lastPlayer.has(qc) && lastPlayer.get(qc) !== id) {
    const predicate = (q: Query) => !NOBODYS.has(q.queryKey[0]);
    if (id === null) resetSignedOut(qc, predicate);
    else void qc.resetQueries({ predicate });
  }
  lastPlayer.set(qc, id);
}

/**
 * Signed out: the data goes now, with no refetch, since the screens still think someone is signed in and each fetch
 * would answer 401. Once the signed-out answer has landed and the screens have turned their own queries off, the
 * ones still on (public: popularity, a climb's page) load again.
 */
function resetSignedOut(qc: QueryClient, predicate: (q: Query) => boolean): void {
  const cache = qc.getQueryCache();
  const reset = new Set(cache.findAll({ predicate }));
  notifyManager.batch(() => reset.forEach((q) => q.reset()));
  const stop = cache.subscribe((e) => {
    if (e.type !== 'updated' || e.query.queryKey[0] !== ME_KEY[0] || e.action.type !== 'success') return;
    stop();
    // Queued behind the observers' notice of it, then a task later, once React has rendered nobody signed in.
    notifyManager.schedule(() => setTimeout(() => void qc.refetchQueries({ type: 'active', predicate: (q) => reset.has(q) }), 0));
  });
}

/** null when signed out; then the last player's tries and projects leave the cache (sign-out, deletion, expiry). */
export async function fetchMe(gym: GymSlug, qc: QueryClient): Promise<Me | null> {
  const res = await fetch(`/api/me?gym=${gym}`, { credentials: 'same-origin' });
  if (res.status === 401) {
    qc.removeQueries({ queryKey: [MY_CLIMBS_KEY] });
    qc.removeQueries({ queryKey: PROJECTS_KEY });
    void import('./spray/sessionReset').then((m) => m.clearSpraySession(qc));
    onPlayer(qc, null);
    return null;
  }
  if (!res.ok) throw Object.assign(new Error(`/api/me → ${res.status}`), { status: res.status });
  const [body, api] = await Promise.all([res.json(), schemas()]);
  const me = api.MeSchema.parse(body);
  onPlayer(qc, me.id);
  return me;
}

async function fetchProviders(): Promise<Providers> {
  const res = await fetch('/api/auth/providers');
  if (!res.ok) throw new Error(`/api/auth/providers → ${res.status}`);
  const [body, api] = await Promise.all([res.json(), schemas()]);
  return api.ProvidersSchema.parse(body);
}

/** Prefix of every gym's /api/me query: invalidating it refreshes the tier of each gym. */
export const ME_KEY = ['me'] as const;

/** Weak gym signal: a dropped or 5xx /api/me is tried twice more before the player reads as signed out. Never a 4xx or a bad body. */
export const retryMe = (failures: number, e: unknown): boolean => failures < 2 && (e instanceof TypeError || ((e as { status?: number }).status ?? 0) >= 500);

export function useMe() {
  const { slug } = useGym();
  return useQuery({ queryKey: [...ME_KEY, slug], queryFn: ({ client }) => fetchMe(slug, client), retry: retryMe, staleTime: 30_000, placeholderData: keepPreviousData }); // keep the player while another gym's tier loads
}

export function useProviders() {
  return useQuery({ queryKey: ['auth-providers'], queryFn: fetchProviders, staleTime: Infinity });
}

export function useRefreshMe() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ME_KEY });
}

/** A field-level error from the API (`{error, field}`), or a generic failure. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly field?: string,
  ) {
    super(code);
  }
}

export async function post(url: string, body: unknown): Promise<unknown> {
  const res = await fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
  if (!res.ok) throw new ApiError(res.status, json.error ?? 'failed', json.field);
  return json;
}

/** Test servers only: sign in by email with no code (the staging test site also wants its passcode). */
export const devSignIn = (email: string, passcode?: string) => post('/api/auth/dev', passcode ? { email, passcode } : { email });

export const previewSignIn = (key: string, name: string) => post('/api/auth/preview', { key, name });

/** Remembers the gym the player climbs at, for their notifications. */
export const postHomeGym = (gym: string) => post('/api/me/home-gym', { gym });

/** Saves the name and birth year; `acceptTerms` records agreement to the current terms (the onboarding checkbox). */
export const saveProfile = (displayName: string, birthYear: number, acceptTerms?: boolean) =>
  post('/api/me/profile', acceptTerms ? { displayName, birthYear, acceptTerms } : { displayName, birthYear });

/** The one-time agree screen: agree to the current terms and privacy policy. */
export const acceptTerms = () => post('/api/me/terms', { accept: true });

export async function signOut(): Promise<unknown> {
  // This device stops getting this player's pushes. Best effort: it never holds up or blocks signing out.
  await import('./push/usePush').then((m) => m.releasePush()).catch(() => {});
  return post('/api/auth/sign-out', {});
}

/** Starts Google sign-in; Better Auth answers with the provider URL to go to. `callbackURL` is where Google sends the player back. */
export async function googleSignIn(callbackURL = '/onboarding'): Promise<void> {
  const { url } = (await post('/api/auth/sign-in/social', { provider: 'google', callbackURL })) as {
    url?: string;
  };
  if (url) window.location.assign(url);
}

/** Emails a 6-digit sign-in code. */
export const sendEmailCode = (email: string) => post('/api/auth/email-otp/send-verification-otp', { email, type: 'sign-in' });

/** Signs in with the emailed code. */
export const signInWithCode = (email: string, code: string) => post('/api/auth/sign-in/email-otp', { email, otp: code });

/** The app's native Apple or Google sheet. Resolves quietly when the player cancels. */
export const nativeSocialSignIn = (provider: 'apple' | 'google'): Promise<void> =>
  import('./native/social').then((m) => m.nativeSocialSignIn(provider));

/** Names a Feature the player holds FA rights to. Errors carry the API code (`name_not_allowed`, `not_fa_holder`, ...). */
export const postFaName = (climbId: string, name: string) => post('/api/fa-name', { climbId, name });

export const createCrew = (name: string) => post('/api/crews', { name }) as Promise<{ id: string; inviteCode: string }>;
export const joinCrew = (inviteCode: string) => post('/api/crews/join', { inviteCode });
export const leaveCrew = () => post('/api/crews/leave', {});
export const postReaction = (targetType: 'ascent' | 'banner' | 'fa', targetId: string, kind: ReactionKind) =>
  post('/api/reactions', { targetType, targetId, kind }) as Promise<{ on: boolean }>;
