// Saves the viewer's stars and grade vote for one climb (PUT /api/climbs/:id/rating) and writes the answer into the
// climb page's cache, so the panel and the page update without a refetch. A failed save leaves the cache alone.
import { useQueryClient } from '@tanstack/react-query';
import { ClimbRatingSchema, type ClimbPage, type ClimbRating, type RatingBody } from '@vekt/shared';
import { useState } from 'react';
import { ApiError } from '../session';
import { climbPageKey } from './useClimbPage';

export const SAVE_FAILED = "Couldn't save. Check your connection and try again.";

export async function putRating(climbId: string, body: RatingBody): Promise<ClimbRating> {
  const res = await fetch(`/api/climbs/${encodeURIComponent(climbId)}/rating`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json: unknown = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, (json as { error?: string }).error ?? 'failed');
  return ClimbRatingSchema.parse(json);
}

/** The cached page with the server's answer in it; a missing page stays missing. */
export const withRating = (page: ClimbPage | null | undefined, rating: ClimbRating) => (page ? { ...page, rating } : page);

export function useRating(climbId: string) {
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  /** Resolves true when saved. */
  const save = async (body: RatingBody): Promise<boolean> => {
    setError(null);
    try {
      const rating = await putRating(climbId, body);
      qc.setQueryData<ClimbPage | null>(climbPageKey(climbId), (old) => withRating(old, rating));
      return true;
    } catch {
      setError(SAVE_FAILED);
      return false;
    }
  };
  return { save, error };
}
