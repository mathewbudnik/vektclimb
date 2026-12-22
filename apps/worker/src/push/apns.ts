// APNs sender (spec 2026-12-06 §4): token-based auth (an ES256 JWT from the team's .p8 key) and one POST per device.
// Off until all five APNS_* secrets exist; then APNS_ENV picks the sandbox or production host.
import { signEs256Jwt } from '../apple';
import type { Env } from '../index';

type ApnsEnv = { APNS_KEY_ID: string; APNS_TEAM_ID: string; APNS_PRIVATE_KEY: string; APNS_TOPIC: string; APNS_ENV: 'development' | 'production' };
export type ApnsPayload = { title: string; body: string; url: string };

const HOSTS = { development: 'https://api.sandbox.push.apple.com', production: 'https://api.push.apple.com' } as const;
/** Apple refuses a provider token older than 60 minutes and one refreshed more often than every 20. */
const JWT_REUSE_MS = 50 * 60 * 1000;

/** The APNs settings when every secret is set, else null (native sends are skipped). */
export function apnsConfig(env: Env): ApnsEnv | null {
  const { APNS_KEY_ID, APNS_TEAM_ID, APNS_PRIVATE_KEY, APNS_TOPIC, APNS_ENV } = env;
  if (!APNS_KEY_ID || !APNS_TEAM_ID || !APNS_PRIVATE_KEY || !APNS_TOPIC) return null;
  if (APNS_ENV !== 'development' && APNS_ENV !== 'production') return null;
  return { APNS_KEY_ID, APNS_TEAM_ID, APNS_PRIVATE_KEY, APNS_TOPIC, APNS_ENV };
}

// Per isolate, keyed by everything that goes into the token, so a rotated key signs afresh. The promise is cached,
// so sends that start together on a cold isolate share one token (ECDSA signatures differ every time).
const cache = new Map<string, { jwt: Promise<string>; at: number }>();
const cacheKey = (c: ApnsEnv) => `${c.APNS_TEAM_ID}|${c.APNS_KEY_ID}|${c.APNS_PRIVATE_KEY}`;

/** The provider token: header {alg: ES256, kid}, claims {iss: team, iat}. Reused for 50 minutes. */
export async function apnsJwt(env: Env, now: number): Promise<string> {
  const config = apnsConfig(env);
  if (!config) throw new Error('apns is not configured');
  const key = cacheKey(config);
  const hit = cache.get(key);
  if (hit && now - hit.at < JWT_REUSE_MS && now >= hit.at) return hit.jwt;
  const jwt = signEs256Jwt({ alg: 'ES256', kid: config.APNS_KEY_ID }, { iss: config.APNS_TEAM_ID, iat: Math.floor(now / 1000) }, config.APNS_PRIVATE_KEY);
  cache.set(key, { jwt, at: now });
  jwt.catch(() => cache.get(key)?.jwt === jwt && cache.delete(key)); // a key that won't import is tried again next time
  return jwt;
}

/** Sends one alert. 'gone' means APNs dropped the device (410, or 400 BadDeviceToken). Never throws. */
export async function sendApns(env: Env, token: string, payload: ApnsPayload, now = Date.now()): Promise<'ok' | 'gone' | 'error'> {
  const config = apnsConfig(env);
  if (!config) return 'error';
  try {
    const res = await fetch(`${HOSTS[config.APNS_ENV]}/3/device/${token}`, {
      method: 'POST',
      headers: {
        'apns-topic': config.APNS_TOPIC,
        'apns-push-type': 'alert',
        'apns-priority': '10',
        authorization: `bearer ${await apnsJwt(env, now)}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ aps: { alert: { title: payload.title, body: payload.body }, sound: 'default' }, url: payload.url }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 200) return 'ok';
    if (res.status === 410) return 'gone';
    const reason = ((await res.json().catch(() => null)) as { reason?: unknown } | null)?.reason;
    if (res.status === 400 && reason === 'BadDeviceToken') return 'gone';
    if (res.status === 403) cache.delete(cacheKey(config)); // ExpiredProviderToken or InvalidProviderToken: sign afresh next time
    console.error(`apns send failed: ${res.status} ${typeof reason === 'string' ? reason : ''}`);
    return 'error';
  } catch (err) {
    // A network or protocol failure (an APNs connection that isn't HTTP/2 would land here) or a key that won't import.
    console.warn(`apns send threw: ${describeError(err, token)}`);
    return 'error';
  }
}

/** Name and message only, with the device path and any long hex (the token) taken out. Never the URL or key. */
const describeError = (err: unknown, token: string): string => {
  const text = err instanceof Error ? `${err.name}: ${err.message}` : 'unknown error';
  return text
    .split(token)
    .join('<token>')
    .replace(/\/3\/device\/\S*/g, '/<device>')
    .replace(/[0-9a-fA-F]{32,}/g, '<hex>')
    .slice(0, 300);
};
