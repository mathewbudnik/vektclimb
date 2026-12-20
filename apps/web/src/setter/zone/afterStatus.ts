import type { QueryClient, UseQueryResult } from '@tanstack/react-query';
import type { SetterClimb, SetterWall } from '@vekt/shared';
import { KEYS } from '../api';

/** Which row of the climb page to open after a status change, as Plastic does: an unplaced climb moving past status 1 goes to Location, a finished one (status 5 and up) with no tags goes to Tags. */
export function afterStatus(c: { status: number; pin: unknown; tags: string[] }, next: number): 'location' | 'tags' | null {
  if (next > 1 && !c.pin) return 'location';
  if (next >= 5 && c.tags.length === 0) return 'tags';
  return null;
}

/** Gives the climb page the wall's copy of the climb, with the change just saved or queued, so it opens with no signal. A copy the page already has is left alone. The wall row and the climb endpoint share SetterClimbSchema, so nothing needs mapping. `wall` is the wall as the wall page read it, for the Location row: that page may have read it under a planned set's name. */
export function seedClimbPage(qc: QueryClient, c: SetterClimb, change: Partial<SetterClimb>, wall?: SetterWall): void {
  if (wall && qc.getQueryData(KEYS.wall(c.wallId)) === undefined) qc.setQueryData(KEYS.wall(c.wallId), wall);
  if (qc.getQueryData(KEYS.climb(c.id)) === undefined) qc.setQueryData(KEYS.climb(c.id), { ...c, ...change });
}

/** Whether the climb page may fill its form from the copy it has: one read since the page opened, or, with no signal (the read is paused), the one it was given. */
export const canFill = (q: Pick<UseQueryResult, 'isFetchedAfterMount' | 'isFetching' | 'fetchStatus'>): boolean => (q.isFetchedAfterMount && !q.isFetching) || q.fetchStatus === 'paused';
