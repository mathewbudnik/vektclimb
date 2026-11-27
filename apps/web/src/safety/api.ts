import { ApiError } from '../session';

/** Private mode: false hides your name from people outside your crew. */
export async function postPrivacy(showName: boolean): Promise<void> {
  const res = await fetch('/api/me/privacy', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ showName }),
  });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
    throw new ApiError(res.status, json.error ?? 'failed', json.field);
  }
}
