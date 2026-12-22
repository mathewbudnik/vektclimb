// The spray wall calls (/api/gyms/:slug/spray-walls, /api/spray/...). Online only. A 404 on a read is data ("not available");
// a failed write throws ApiError(status, code) so the screens can word it (see copy.ts).
import type { SprayHold, SprayHoldSet, SprayPhoto, SprayWall, SprayWallList, SprayWallPage } from '@vekt/shared';
import { ApiError } from '../session';

export { signedOut } from '../climber/api';

export const sprayListKey = (slug: string) => ['spray', 'walls', slug] as const;
export const sprayWallKey = (id: string) => ['spray', 'wall', id] as const;
export const sprayHoldsKey = (photoId: string) => ['spray', 'holds', photoId] as const;
export const SPRAY_KEY = ['spray'] as const;

const codeOf = (json: unknown): string => (typeof (json as { error?: unknown } | null)?.error === 'string' ? (json as { error: string }).error : 'failed');
const gymBase = (slug: string) => `/api/gyms/${encodeURIComponent(slug)}/spray-walls`;
const wallBase = (id: string) => `/api/spray/walls/${encodeURIComponent(id)}`;

async function fail(res: Response): Promise<never> {
  throw new ApiError(res.status, codeOf(await res.json().catch(() => ({}))));
}

const json = (method: string, body: unknown): RequestInit => ({ method, credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

export async function fetchSprayWalls(slug: string): Promise<SprayWallList> {
  const res = await fetch(gymBase(slug), { credentials: 'same-origin' });
  if (!res.ok) return fail(res);
  const { SprayWallListSchema } = await import('@vekt/shared');
  return SprayWallListSchema.parse(await res.json());
}

/** null for "not available" (404): a draft, a retired wall and an unknown id all answer the same. */
export async function fetchSprayWall(id: string): Promise<SprayWallPage | null> {
  const res = await fetch(wallBase(id), { credentials: 'same-origin' });
  if (res.status === 404) return null;
  if (!res.ok) return fail(res);
  const { SprayWallPageSchema } = await import('@vekt/shared');
  return SprayWallPageSchema.parse(await res.json());
}

export type WallBody = { name: string; angleDeg: number; symmetric: boolean };

export async function createSprayWall(slug: string, body: WallBody): Promise<SprayWall> {
  const res = await fetch(gymBase(slug), json('POST', body));
  if (!res.ok) return fail(res);
  const { SprayWallSchema } = await import('@vekt/shared');
  return SprayWallSchema.parse(await res.json());
}

export async function patchSprayWall(id: string, body: Partial<WallBody>): Promise<SprayWall> {
  const res = await fetch(wallBase(id), json('PATCH', body));
  if (!res.ok) return fail(res);
  const { SprayWallSchema } = await import('@vekt/shared');
  return SprayWallSchema.parse(await res.json());
}

/** The raw image is the body, with its own Content-Type. */
export const UPLOAD_TIMEOUT_MS = 60_000;

/** `signal` is the caller's (unmount); a 60 s timeout throws ApiError(0, 'timeout'). */
export async function uploadSprayPhoto(id: string, blob: Blob, signal?: AbortSignal): Promise<SprayPhoto> {
  const timeout = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    timeout.abort();
  }, UPLOAD_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${wallBase(id)}/photo`, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'content-type': blob.type },
      body: blob,
      signal: signal ? AbortSignal.any([signal, timeout.signal]) : timeout.signal,
    });
  } catch (e) {
    if (timedOut) throw new ApiError(0, 'timeout');
    throw e;
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) return fail(res);
  const { SprayPhotoSchema } = await import('@vekt/shared');
  return SprayPhotoSchema.parse(await res.json());
}

export async function publishSprayPhoto(id: string, photoId: string): Promise<SprayWall> {
  const res = await fetch(`${wallBase(id)}/publish`, json('POST', { photoId }));
  if (!res.ok) return fail(res);
  const { SprayWallSchema } = await import('@vekt/shared');
  return SprayWallSchema.parse(await res.json());
}

export async function retireSprayWall(id: string): Promise<void> {
  const res = await fetch(`${wallBase(id)}/retire`, { method: 'POST', credentials: 'same-origin' });
  if (!res.ok) return fail(res);
}

/** The photo bytes, fetched with the same credentials as every call (the app's bearer token rides on fetch). */
export async function fetchSprayPhotoBlob(photoId: string): Promise<Blob> {
  const res = await fetch(`/api/spray/photos/${encodeURIComponent(photoId)}`, { credentials: 'same-origin' });
  if (!res.ok) return fail(res);
  return res.blob();
}

/** A refused hold save: the code plus what the worker says about it (which hold and why, or the version someone else saved). */
export type HoldSaveError = ApiError & { index?: number; reason?: string; version?: number };

/** null for "not available" (404): a draft photo, a retired wall and an unknown id all answer the same. */
export async function fetchHolds(photoId: string): Promise<SprayHoldSet | null> {
  const res = await fetch(`/api/spray/photos/${encodeURIComponent(photoId)}/holds`, { credentials: 'same-origin' });
  if (res.status === 404) return null;
  if (!res.ok) return fail(res);
  const { SprayHoldSetSchema } = await import('@vekt/shared');
  return SprayHoldSetSchema.parse(await res.json());
}

/** The whole set replaces the photo's holds. `baseVersion` is the version it was opened at (or the one someone else saved, to save over it). */
export async function saveHolds(photoId: string, body: { baseVersion: number; holds: SprayHold[] }): Promise<SprayHoldSet> {
  const res = await fetch(`/api/spray/photos/${encodeURIComponent(photoId)}/holds`, json('PUT', body));
  if (!res.ok) {
    const j: unknown = await res.json().catch(() => ({}));
    const o = (typeof j === 'object' && j !== null ? j : {}) as Record<string, unknown>;
    const err: HoldSaveError = new ApiError(res.status, codeOf(j));
    if (typeof o.index === 'number') err.index = o.index;
    if (typeof o.reason === 'string') err.reason = o.reason;
    if (typeof o.version === 'number') err.version = o.version;
    throw err;
  }
  const { SprayHoldSetSchema } = await import('@vekt/shared');
  return SprayHoldSetSchema.parse(await res.json());
}
