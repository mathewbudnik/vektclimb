// The gym page calls (/api/gyms/:slug/page and /posts). Online only. A 404 on the read is data ("not available");
// a failed write throws ApiError(status, code) so the screen can word it (see copy.ts).
import type { GymPage } from '@vekt/shared';
import { ApiError } from '../session';

export { signedOut } from '../climber/api';

export const gymPageKey = (slug: string) => ['gym-page', slug] as const;

const codeOf = (json: unknown): string => (typeof (json as { error?: unknown } | null)?.error === 'string' ? (json as { error: string }).error : 'failed');
const base = (slug: string) => `/api/gyms/${encodeURIComponent(slug)}`;

/** null for "not available" (404 gym_not_found: a known slug whose gym isn't seeded). */
export async function fetchGymPage(slug: string): Promise<GymPage | null> {
  const res = await fetch(`${base(slug)}/page`, { credentials: 'same-origin' });
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status, codeOf(await res.json().catch(() => ({}))));
  const { GymPageSchema } = await import('@vekt/shared');
  return GymPageSchema.parse(await res.json());
}

export async function postToGym(slug: string, body: { body: string }): Promise<void> {
  const res = await fetch(`${base(slug)}/posts`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new ApiError(res.status, codeOf(await res.json().catch(() => ({}))));
}

/** A 404 is done: the post is already gone. */
export async function deletePost(slug: string, id: string): Promise<void> {
  const res = await fetch(`${base(slug)}/posts/${encodeURIComponent(id)}`, { method: 'DELETE', credentials: 'same-origin' });
  if (!res.ok && res.status !== 404) throw new ApiError(res.status, codeOf(await res.json().catch(() => ({}))));
}

/** PUT follows, DELETE unfollows; the answer is the new state. 409 too_many at the 20-gym cap. */
export async function followGym(slug: string, on: boolean): Promise<boolean> {
  const res = await fetch(`${base(slug)}/follow`, { method: on ? 'PUT' : 'DELETE', credentials: 'same-origin' });
  if (!res.ok) throw new ApiError(res.status, codeOf(await res.json().catch(() => ({}))));
  const { GymFollowSchema } = await import('@vekt/shared');
  return GymFollowSchema.parse(await res.json()).following;
}
