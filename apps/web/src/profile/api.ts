import type { InkId } from '@vekt/shared';
import { ApiError } from '../session';

/** The ink other climbers see you in on the map's Individual view. */
export const postInk = (ink: InkId): Promise<void> => postTo('/api/me/ink', ink);

/** The ink your crew's sections take on the Crew Map. Any member may set it. */
export const postCrewInk = (ink: InkId): Promise<void> => postTo('/api/crews/ink', ink);

async function postTo(url: string, ink: InkId): Promise<void> {
  const res = await fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ink }),
  });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
    throw new ApiError(res.status, json.error ?? 'failed', json.field);
  }
}
