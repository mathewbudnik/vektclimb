// Sign in with Apple, server side (spec 2026-12-06 §3): the ES256 client secret Apple wants instead of a
// fixed one, and the token exchange and revocation App Review requires for account deletion.
// The native app's authorization code was issued to the app, so exchange and revoke use the bundle ID
// as client_id; Better Auth's provider config uses the Services ID (APPLE_CLIENT_ID).
import type { Env } from './index';

const APPLE = 'https://appleid.apple.com';
const LIFETIME_S = 3600;
const REFRESH_MARGIN_MS = 5 * 60 * 1000;

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64urlJson = (v: unknown) => b64url(new TextEncoder().encode(JSON.stringify(v)));

/** The .p8 key as PKCS#8 bytes. Dashboard pastes often carry literal "\n" instead of line breaks. */
function pkcs8(pem: string): Uint8Array {
  const body = pem
    .replace(/\\n/g, '\n')
    .replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  return Uint8Array.from(atob(body), (ch) => ch.charCodeAt(0));
}

/** An ES256 JWT signed with an Apple .p8 key (PEM). Shared with the APNs sender (push/apns.ts). */
export async function signEs256Jwt(header: object, claims: object, pem: string): Promise<string> {
  const signingInput = `${b64urlJson(header)}.${b64urlJson(claims)}`;
  const signer = await crypto.subtle.importKey('pkcs8', pkcs8(pem), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  // WebCrypto's ECDSA signature is already the raw r||s form JWS wants.
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, signer, new TextEncoder().encode(signingInput)));
  return `${signingInput}.${b64url(sig)}`;
}

// Per isolate, keyed by everything that goes into the JWT (key included, so a rotated key re-signs), so the
// Services-ID and bundle-ID secrets never mix.
const cache = new Map<string, { jwt: string; expMs: number }>();
const cacheKey = (env: Env, clientId: string) => `${clientId}|${env.APPLE_TEAM_ID}|${env.APPLE_KEY_ID}|${env.APPLE_PRIVATE_KEY}`;
const fresh = (hit: { expMs: number } | undefined, now: number) => hit && hit.expMs - REFRESH_MARGIN_MS > now;

/** The cached client secret, if a fresh one exists. Sync, for building the Better Auth config. */
export function cachedAppleClientSecret(env: Env, now = Date.now(), clientId = env.APPLE_CLIENT_ID ?? ''): string | undefined {
  const hit = cache.get(cacheKey(env, clientId));
  return fresh(hit, now) ? hit!.jwt : undefined;
}

/** Apple's client secret: an ES256 JWT signed with the team's key, valid one hour, cached per isolate. */
export async function appleClientSecret(env: Env, now = Date.now(), clientId = env.APPLE_CLIENT_ID!): Promise<string> {
  const key = cacheKey(env, clientId);
  const hit = cache.get(key);
  if (fresh(hit, now)) return hit!.jwt;

  const iat = Math.floor(now / 1000);
  const jwt = await signEs256Jwt(
    { alg: 'ES256', kid: env.APPLE_KEY_ID },
    { iss: env.APPLE_TEAM_ID, iat, exp: iat + LIFETIME_S, aud: APPLE, sub: clientId },
    env.APPLE_PRIVATE_KEY!,
  );
  cache.set(key, { jwt, expMs: (iat + LIFETIME_S) * 1000 });
  return jwt;
}

async function postForm(path: string, fields: Record<string, string>): Promise<Response> {
  return fetch(`${APPLE}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields).toString(),
    signal: AbortSignal.timeout(10_000),
  });
}

/** The `sub` claim of Apple's id_token. Not signature-checked: it came straight from Apple's token endpoint over TLS. */
function idTokenSub(idToken: unknown): string | null {
  if (typeof idToken !== 'string') return null;
  try {
    const part = idToken.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(part), (ch) => ch.charCodeAt(0))));
    return typeof claims?.sub === 'string' ? claims.sub : null;
  } catch {
    return null;
  }
}

/**
 * Trade the native sheet's one-time authorization code for a refresh token and the Apple user it belongs to
 * (`sub`, null when the id_token can't be read); null when Apple refuses.
 */
export async function exchangeAppleCode(env: Env, code: string): Promise<{ refreshToken: string; sub: string | null } | null> {
  const clientId = env.APPLE_APP_BUNDLE_ID!;
  const res = await postForm('/auth/token', {
    client_id: clientId,
    client_secret: await appleClientSecret(env, Date.now(), clientId),
    code,
    grant_type: 'authorization_code',
  });
  if (!res.ok) return null;
  const body = (await res.json().catch(() => null)) as { refresh_token?: unknown; id_token?: unknown } | null;
  if (typeof body?.refresh_token !== 'string') return null;
  return { refreshToken: body.refresh_token, sub: idTokenSub(body.id_token) };
}

/** Revoke the user's Apple tokens (on account deletion). Throws when Apple refuses. */
export async function revokeApple(env: Env, refreshToken: string): Promise<void> {
  const clientId = env.APPLE_APP_BUNDLE_ID!;
  const res = await postForm('/auth/revoke', {
    client_id: clientId,
    client_secret: await appleClientSecret(env, Date.now(), clientId),
    token: refreshToken,
    token_type_hint: 'refresh_token',
  });
  if (!res.ok) throw new Error(`apple revoke failed: ${res.status}`);
}
