// The Feed's worker calls. Each response is parsed with the shared schemas (loaded as their own chunk).
import type { Following, FeedReactionBody, FeedResponse, FeedView, GymSlug, SessionPrivacyList } from '@vekt/shared';
import { ApiError } from '../session';

const schemas = () => import('@vekt/shared');

const refuse = async (res: Response): Promise<never> => {
  const json = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
  throw new ApiError(res.status, json.error ?? 'failed', json.field);
};

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok) await refuse(res);
  return res.json();
}

async function send(url: string, method: 'POST' | 'PUT' | 'DELETE', body?: unknown): Promise<void> {
  const res = await fetch(url, { method, credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) });
  if (!res.ok) await refuse(res);
}

export async function fetchFeed(view: FeedView, before?: string | null): Promise<FeedResponse> {
  const q = new URLSearchParams({ view });
  if (before) q.set('before', before);
  const [body, api] = await Promise.all([getJson(`/api/feed?${q}`), schemas()]);
  return api.FeedResponseSchema.parse(body);
}

export const follow = (id: string) => send(`/api/follows/${encodeURIComponent(id)}`, 'POST');
export const unfollow = (id: string) => send(`/api/follows/${encodeURIComponent(id)}`, 'DELETE');

export const setSessionPrivate = (gym: GymSlug, day: string, isPrivate: boolean) =>
  send(`/api/sessions/${encodeURIComponent(gym)}/${encodeURIComponent(day)}/privacy`, 'PUT', { private: isPrivate });

export async function fetchFollowing(): Promise<Following> {
  const [body, api] = await Promise.all([getJson('/api/me/following'), schemas()]);
  return api.FollowingSchema.parse(body);
}

export async function fetchSessionPrivacy(): Promise<SessionPrivacyList> {
  const [body, api] = await Promise.all([getJson('/api/me/session-privacy'), schemas()]);
  return api.SessionPrivacyListSchema.parse(body);
}

export const reactFeed = (body: FeedReactionBody) => send('/api/feed/reactions', 'POST', body);
