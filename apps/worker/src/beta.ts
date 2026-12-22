// Beta clips: signed media URLs, the one visibility rule, and the R2 objects behind a clip.
import { BETA_CLIP_TYPES, betaTypeOf } from '@vekt/shared';
import type { Env } from './index';

export type MediaKind = 'video' | 'poster';

/** How long a signed media URL works. */
export const MEDIA_TTL_S = 3600;

const enc = new TextEncoder();

const hmacKey = (env: Env) =>
  crypto.subtle.importKey('raw', enc.encode(`beta-clip:${env.BETTER_AUTH_SECRET}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

// A review link (the clip's owner, or the moderator) is signed apart, so it alone keeps playing while the clip is held.
const signed = (clipId: string, kind: MediaKind, exp: string, review: boolean) => enc.encode(`${clipId}.${kind}${review ? '.review' : ''}.${exp}`);

const toBase64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const fromBase64url = (s: string): Uint8Array | null => {
  if (!/^[A-Za-z0-9_-]+$/.test(s)) return null;
  try {
    return Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (ch) => ch.charCodeAt(0));
  } catch {
    return null;
  }
};

const EXP_BUCKET_S = 600;

/**
 * The query string `exp=…&sig=…` (plus `&review=1` for a review link) for one clip's video or poster, good for MEDIA_TTL_S to MEDIA_TTL_S + 10 min from `now` (ms).
 * `exp` is rounded up to a 10-minute bucket so the url stays the same across list refetches (playback and the browser cache keep working).
 */
export async function signMedia(env: Env, clipId: string, kind: MediaKind, now: number, review = false): Promise<string> {
  const exp = String(Math.ceil((Math.floor(now / 1000) + MEDIA_TTL_S) / EXP_BUCKET_S) * EXP_BUCKET_S);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(env), signed(clipId, kind, exp, review)));
  return `exp=${exp}&sig=${toBase64url(sig)}${review ? '&review=1' : ''}`;
}

/** True when `sig` signs this clip and kind with an `exp` still in the future. The compare is crypto.subtle.verify, so constant time. */
export async function verifyMedia(env: Env, clipId: string, kind: MediaKind, exp: string | null, sig: string | null, now: number, review = false): Promise<boolean> {
  if (!exp || !sig || !/^\d{1,12}$/.test(exp) || Number(exp) * 1000 <= now) return false;
  const sigBytes = fromBase64url(sig);
  if (!sigBytes) return false;
  return crypto.subtle.verify('HMAC', await hmacKey(env), sigBytes, signed(clipId, kind, exp, review));
}

/**
 * Which clips a viewer may see, as a WHERE condition on `beta_clips b`. Params: `?1` the viewer's id, `?2` now (ms),
 * so a query binds those two first and numbers its own from `?3`. Your own clip always shows; anyone else's only when
 * neither of you blocked the other, the climber is neither deleted nor suspended, the clip isn't held for review, and
 * you haven't reported it yourself. Every visibility rule goes here.
 */
export const VISIBLE_CLIPS_SQL = `(b.user_id = ?1 OR (
  NOT EXISTS (SELECT 1 FROM blocks k WHERE (k.blocker_id = ?1 AND k.blocked_id = b.user_id) OR (k.blocker_id = b.user_id AND k.blocked_id = ?1))
  AND EXISTS (SELECT 1 FROM players p WHERE p.id = b.user_id AND p.deleted_at IS NULL AND (p.suspended_until IS NULL OR p.suspended_until <= ?2))
  AND NOT EXISTS (SELECT 1 FROM moderation_holds h WHERE h.target_type = 'clip' AND h.target_id = b.id AND h.resolved_at IS NULL)
  AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.target_type = 'clip' AND r.target_id = b.id AND r.reporter_id = ?1)
))`;

/** The file extension for a stored clip type; the type always came from the allow-list. */
export const extFor = (contentType: string) => {
  const type = betaTypeOf(contentType);
  return type ? BETA_CLIP_TYPES[type] : 'mp4';
};

export const videoKey = (clipId: string, ext: string) => `beta/${clipId}.${ext}`;
export const posterKey = (clipId: string) => `beta/${clipId}.jpg`;

/** Remove a clip's video (with extension `ext`) and its poster, if any. A no-op without the bucket. */
export async function deleteClipObjects(env: Env, clipId: string, ext: string): Promise<void> {
  await env.BETA?.delete([videoKey(clipId, ext), posterKey(clipId)]);
}

const DAY_MS = 86_400_000;
/** Days a removed climb's clips are kept before the sweep takes them. */
export const SWEEP_DAYS = 30;
const SWEEP_PER_RUN = 50;

/** Delete clips (objects first) whose climb was removed 30 or more days ago, at most 50 per run. A no-op without the bucket. */
export async function sweepBeta(env: Env, now: number): Promise<{ swept: number }> {
  if (!env.BETA) return { swept: 0 };
  const { results } = await env.DB
    .prepare(
      `SELECT b.id, b.content_type FROM beta_clips b JOIN climbs c ON c.id = b.climb_id
       WHERE c.removed_at IS NOT NULL AND c.removed_at <= ? ORDER BY c.removed_at, b.id LIMIT ?`,
    )
    .bind(now - SWEEP_DAYS * DAY_MS, SWEEP_PER_RUN)
    .all<{ id: string; content_type: string }>();
  let swept = 0;
  for (const { id, content_type } of results) {
    try {
      await deleteClipObjects(env, id, extFor(content_type)); // a failure leaves the row, so the next run retries
      await env.DB.prepare('DELETE FROM beta_clips WHERE id = ?').bind(id).run();
      swept++;
    } catch (err) {
      console.error(`beta sweep failed for clip ${id}`, err); // the other clips still go
    }
  }
  return { swept };
}
