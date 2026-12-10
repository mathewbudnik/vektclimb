// The climber page's worker call. A 404 is data (the worker answers one 404 for every reason the page isn't open to you).
import type { ClimberProfile } from '@vekt/shared';
import { ApiError } from '../session';

export const climberKey = (id: string) => ['climber', id] as const;

/** null for "not available" (404). */
export async function fetchClimber(id: string): Promise<ClimberProfile | null> {
  const res = await fetch(`/api/climbers/${encodeURIComponent(id)}`, { credentials: 'same-origin' });
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status, 'failed');
  const { ClimberProfileSchema } = await import('@vekt/shared');
  return ClimberProfileSchema.parse(await res.json());
}

/** A 401 means the session ended: the page shows the sign-in prompt, not a load error. */
export const signedOut = (e: unknown): boolean => e instanceof ApiError && e.status === 401;
