import { ApiError } from '../session';

/** The server's VAPID public key (base64url), or null when push isn't set up on this server. */
export async function fetchPushKey(): Promise<string | null> {
  const res = await fetch('/api/push/key', { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/push/key → ${res.status}`);
  return ((await res.json()) as { publicKey: string | null }).publicKey;
}

async function post(url: string, body: unknown): Promise<void> {
  const res = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
    throw new ApiError(res.status, json.error ?? 'failed', json.field);
  }
}

export const postSubscribe = (sub: { endpoint: string; keys: { p256dh: string; auth: string } }) => post('/api/push/subscribe', sub);
export const postUnsubscribe = (endpoint: string) => post('/api/push/unsubscribe', { endpoint });
