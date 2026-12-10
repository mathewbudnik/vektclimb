import { Capacitor } from '@capacitor/core';
import type { PushPrefs } from '@vekt/shared';
import { ApiError } from '../session';

/** The server's VAPID public key (base64url), or null when push isn't set up on this server. */
export async function fetchPushKey(): Promise<string | null> {
  const res = await fetch('/api/push/key', { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/push/key → ${res.status}`);
  return ((await res.json()) as { publicKey: string | null }).publicKey;
}

async function post(url: string, body: unknown): Promise<Response> {
  const res = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) {
    const json = (await res.json().catch(() => ({}))) as { error?: string; field?: string };
    throw new ApiError(res.status, json.error ?? 'failed', json.field);
  }
  return res;
}

export const postSubscribe = async (sub: { endpoint: string; keys: { p256dh: string; auth: string } }) => void (await post('/api/push/subscribe', sub));
export const postUnsubscribe = async (endpoint: string) => void (await post('/api/push/unsubscribe', { endpoint }));
/** The app's device token (APNs on iOS), for whoever is signed in; release drops it (sign-out, or push switched off). */
export const postNativeToken = async (token: string) => void (await post('/api/push/native', { token, platform: Capacitor.getPlatform() }));
export const postNativeRelease = async (token: string) => void (await post('/api/push/native/release', { token }));

/** Saves the switches you changed; answers with all of them. */
export const postPushPrefs = async (changed: Partial<PushPrefs>): Promise<PushPrefs> => (await (await post('/api/push/prefs', changed)).json()) as PushPrefs;
