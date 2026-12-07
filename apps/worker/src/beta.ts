// Beta clips: signed media URLs, the one visibility rule, and the R2 objects behind a clip.
import type { Env } from './index';

export type MediaKind = 'video' | 'poster';

/** How long a signed media URL works. */
export const MEDIA_TTL_S = 3600;

const enc = new TextEncoder();

const hmacKey = (env: Env) =>
  crypto.subtle.importKey('raw', enc.encode(`beta-clip:${env.BETTER_AUTH_SECRET}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

const signed = (clipId: string, kind: MediaKind, exp: string) => enc.encode(`${clipId}.${kind}.${exp}`);

const toBase64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const fromBase64url = (s: string): Uint8Array | null => {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) return null;
  try {
    return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0));
  } catch {
    return null;
  }
};

/** The query string `exp=…&sig=…` for one clip's video or poster, good for MEDIA_TTL_S from `now` (ms). */
export async function signMedia(env: Env, clipId: string, kind: MediaKind, now: number): Promise<string> {
  const exp = String(Math.floor(now / 1000) + MEDIA_TTL_S);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(env), signed(clipId, kind, exp)));
  return `exp=${exp}&sig=${toBase64url(sig)}`;
}

/** True when `sig` signs this clip and kind with an `exp` still in the future. The compare is crypto.subtle.verify, so constant time. */
export async function verifyMedia(env: Env, clipId: string, kind: MediaKind, exp: string | null, sig: string | null, now: number): Promise<boolean> {
  if (!exp || !sig || !/^\d{1,12}$/.test(exp) || Number(exp) * 1000 <= now) return false;
  const sigBytes = fromBase64url(sig);
  if (!sigBytes) return false;
  return crypto.subtle.verify('HMAC', await hmacKey(env), sigBytes, signed(clipId, kind, exp));
}

/**
 * Which clips a viewer may see, as a WHERE condition on `beta_clips b`. Params: `?1` the viewer's id, `?2` now (ms),
 * so a query binds those two first and numbers its own from `?3`. Your own clip always shows; anyone else's only when
 * neither of you blocked the other and the climber is neither deleted nor suspended. Every visibility rule goes here.
 */
export const VISIBLE_CLIPS_SQL = `(b.user_id = ?1 OR (
  NOT EXISTS (SELECT 1 FROM blocks k WHERE (k.blocker_id = ?1 AND k.blocked_id = b.user_id) OR (k.blocker_id = b.user_id AND k.blocked_id = ?1))
  AND EXISTS (SELECT 1 FROM players p WHERE p.id = b.user_id AND p.deleted_at IS NULL AND (p.suspended_until IS NULL OR p.suspended_until <= ?2))
))`;

export const videoKey = (clipId: string, ext: string) => `beta/${clipId}.${ext}`;
export const posterKey = (clipId: string) => `beta/${clipId}.jpg`;

/** Remove a clip's video (with extension `ext`) and its poster, if any. A no-op without the bucket. */
export async function deleteClipObjects(env: Env, clipId: string, ext: string): Promise<void> {
  await env.BETA?.delete([videoKey(clipId, ext), posterKey(clipId)]);
}
