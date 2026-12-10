// The problem list calls (/api/spray/photos/:id/problems, the gym's foot-rule presets). Online only: what was loaded stays in the
// query cache for the session. An error carries what the worker said (`code`, `reason`) for browseCopy.ts.
import { browseParams, type SprayFootPresets, type SprayProblemPage } from '@vekt/shared';
import { ApiError } from '../session';
import type { BrowseState } from './browseFilter';

export { signedOut } from '../climber/api';

/** Spray queries keep what they loaded for a day, so a list opened once reads again with no connection while the app stays open. */
export const SPRAY_GC_MS = 86_400_000;

/** Problem lists are the biggest thing kept, so 30 minutes; the wall, holds and problems keep a day. */
export const SPRAY_BROWSE_GC_MS = 1_800_000;

export const sprayBrowseKey = (photoId: string, key: string) => ['spray', 'browse', photoId, key] as const;
/** The sheet's count asks under its own key: counting must never refetch a list that is already loaded (a refetch keeps only its first pages). */
export const sprayBrowseCountKey = (photoId: string, key: string) => ['spray', 'browseCount', photoId, key] as const;
export const sprayFootRulesKey = (wallId: string) => ['spray', 'footRules', wallId] as const;

export type BrowseError = ApiError & { reason?: string };

async function fail(res: Response): Promise<never> {
  const j: unknown = await res.json().catch(() => ({}));
  const o = (typeof j === 'object' && j !== null ? j : {}) as Record<string, unknown>;
  const err: BrowseError = new ApiError(res.status, typeof o.error === 'string' ? o.error : 'failed');
  if (typeof o.reason === 'string') err.reason = o.reason;
  throw err;
}

/** The worker refused the cursor of a next page (the list changed under it): only a fresh start from page 1 helps. */
export const isCursorRefused = (e: unknown): boolean => e instanceof ApiError && e.status === 400 && e.code === 'invalid' && (e as BrowseError).reason === 'cursor';

/** One page of a photo's problems. A photo that isn't there (404) throws like any other refusal. */
export async function fetchBrowsePage(photoId: string, query: BrowseState, cursor: string | null): Promise<SprayProblemPage> {
  const res = await fetch(`/api/spray/photos/${encodeURIComponent(photoId)}/problems?${browseParams(query, cursor)}`, { credentials: 'same-origin' });
  if (!res.ok) return fail(res);
  const { SprayProblemPageSchema } = await import('@vekt/shared');
  return SprayProblemPageSchema.parse(await res.json());
}

const wallBase = (wallId: string) => `/api/spray/walls/${encodeURIComponent(wallId)}/foot-rules`;

/** A wall that isn't there reads as no presets. */
export async function fetchFootRules(wallId: string): Promise<SprayFootPresets> {
  const res = await fetch(wallBase(wallId), { credentials: 'same-origin' });
  if (res.status === 404) return { canEdit: false, presets: [] };
  if (!res.ok) return fail(res);
  const { SprayFootPresetsSchema } = await import('@vekt/shared');
  return SprayFootPresetsSchema.parse(await res.json());
}

export async function addFootRule(wallId: string, label: string): Promise<{ id: string; label: string }> {
  const res = await fetch(wallBase(wallId), { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ label }) });
  if (!res.ok) return fail(res);
  const o = (await res.json()) as { id?: unknown; label?: unknown };
  return { id: String(o.id), label: String(o.label) };
}

export async function removeFootRule(id: string): Promise<void> {
  const res = await fetch(`/api/spray/foot-rules/${encodeURIComponent(id)}`, { method: 'DELETE', credentials: 'same-origin' });
  if (!res.ok) return fail(res);
}
