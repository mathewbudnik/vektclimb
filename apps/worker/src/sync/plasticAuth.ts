// The worker's Plastic sign-in. The refresh token is the PLASTIC_REFRESH_TOKEN secret; the one-hour bearer it
// buys is cached in KV so the worker signs in about once an hour. Token values never reach a log or an error.
import type { Env } from '../index';
import { PlasticError, refreshBearer, type Fetch } from '../plastic/client';

const BEARER_KEY = 'plastic/bearer';
const ROTATED_KEY = 'plastic/refresh';
const BLOCK_KEY = 'plastic/auth-block';
const MINUTE = 60_000;
/** Plastic's bearer lasts an hour. */
const BEARER_KEEP_MS = 50 * MINUTE;
/** After a rejected sign-in, how long before the same secret is tried again. */
export const AUTH_BLOCK_MS = 6 * 60 * MINUTE;

/** Thrown instead of signing in while a rejected secret is waiting out its block. */
export class PlasticAuthBlocked extends Error {}

/** Ties a cached value to the secret it came from, so a new secret from the owner always starts clean. */
async function secretId(secret: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return [...new Uint8Array(digest).slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const readJson = async <T>(env: Env, key: string): Promise<T | null> => {
  const raw = await env.BLOBS.get(key);
  return raw ? (JSON.parse(raw) as T) : null;
};

export async function plasticBearer(env: Env, f: Fetch, at: number): Promise<string> {
  const secret = env.PLASTIC_REFRESH_TOKEN;
  if (!secret) throw new Error('PLASTIC_REFRESH_TOKEN is not set');
  const id = await secretId(secret);

  const cached = await readJson<{ token: string; until: number; secret: string }>(env, BEARER_KEY);
  if (cached && cached.secret === id && at < cached.until) return cached.token;

  const block = await readJson<{ until: number; secret: string }>(env, BLOCK_KEY);
  if (block && block.secret === id && at < block.until) throw new PlasticAuthBlocked('Plastic rejected the sign-in; waiting before trying again');

  // Plastic is not known to rotate refresh tokens. If it ever sends a new one, that one is used from then on.
  const rotated = await readJson<{ token: string; secret: string }>(env, ROTATED_KEY);
  const refreshToken = rotated && rotated.secret === id ? rotated.token : secret;
  try {
    const fresh = await refreshBearer(f, refreshToken);
    await env.BLOBS.put(BEARER_KEY, JSON.stringify({ token: fresh.bearer, until: at + BEARER_KEEP_MS, secret: id }), {
      expirationTtl: BEARER_KEEP_MS / 1000,
    });
    if (fresh.refreshToken) await env.BLOBS.put(ROTATED_KEY, JSON.stringify({ token: fresh.refreshToken, secret: id }));
    return fresh.bearer;
  } catch (e) {
    if (e instanceof PlasticError && (e.status === 401 || e.status === 403)) {
      await env.BLOBS.put(BLOCK_KEY, JSON.stringify({ until: at + AUTH_BLOCK_MS, secret: id }));
    }
    throw e;
  }
}

/** Drop the cached bearer, after Plastic refused it on a query. */
export const forgetBearer = (env: Env): Promise<void> => env.BLOBS.delete(BEARER_KEY);
