import type { MissingClimbReport } from '@vekt/shared';
import { ApiError } from '../session';

/** Tell the gym team a climb on a wall isn't in the app. Online only; a failure throws and nothing is queued. */
export async function postMissingClimb(body: MissingClimbReport): Promise<void> {
  const res = await fetch('/api/missing-climbs', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
    throw new ApiError(res.status, json.error ?? 'failed', json.field);
  }
}
