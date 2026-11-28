import type { InkId } from '@vekt/shared';
import { ApiError } from '../session';

/** The ink other climbers see you in on the map's Individual view. */
export async function postInk(ink: InkId): Promise<void> {
  const res = await fetch('/api/me/ink', {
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
