// The reset calls: a wall's photo history, a photo's hold use (staff) and the removed-hold check (staff). Online only.
// A 404 on a read is data ("not available"); anything else throws ApiError(status, code).
import type { SprayHoldCheck, SprayHoldUse, SprayPhotoHistory } from '@vekt/shared';
import { ApiError } from '../session';

export const sprayPhotosKey = (wallId: string) => ['spray', 'photos', wallId] as const;
export const sprayHoldUseKey = (photoId: string) => ['spray', 'holdUse', photoId] as const;

const codeOf = (json: unknown): string => (typeof (json as { error?: unknown } | null)?.error === 'string' ? (json as { error: string }).error : 'failed');

async function fail(res: Response): Promise<never> {
  throw new ApiError(res.status, codeOf(await res.json().catch(() => ({}))));
}

/** The wall's published photos, newest first, with the problem count this player can see on each. null when the wall isn't there. */
export async function fetchPhotoHistory(wallId: string): Promise<SprayPhotoHistory | null> {
  const res = await fetch(`/api/spray/walls/${encodeURIComponent(wallId)}/photos`, { credentials: 'same-origin' });
  if (res.status === 404) return null;
  if (!res.ok) return fail(res);
  const { SprayPhotoHistorySchema } = await import('@vekt/shared');
  return SprayPhotoHistorySchema.parse(await res.json());
}

/** Staff only. null for a photo that isn't there, and for a player who isn't staff (the worker answers both alike). */
export async function fetchHoldUse(photoId: string): Promise<SprayHoldUse | null> {
  const res = await fetch(`/api/spray/photos/${encodeURIComponent(photoId)}/hold-use`, { credentials: 'same-origin' });
  if (res.status === 404) return null;
  if (!res.ok) return fail(res);
  const { SprayHoldUseSchema } = await import('@vekt/shared');
  return SprayHoldUseSchema.parse(await res.json());
}

/** Which problems use these holds. Advice only: nothing is written. */
export async function checkHolds(photoId: string, holds: string[]): Promise<SprayHoldCheck> {
  const res = await fetch(`/api/spray/photos/${encodeURIComponent(photoId)}/hold-check`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ holds }),
  });
  if (!res.ok) return fail(res);
  const { SprayHoldCheckSchema } = await import('@vekt/shared');
  return SprayHoldCheckSchema.parse(await res.json());
}
