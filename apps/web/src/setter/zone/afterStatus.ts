import type { QueryClient } from '@tanstack/react-query';
import type { SetterClimb } from '@vekt/shared';
import { KEYS } from '../api';

/** Which row of the climb page to open after a status change, as Plastic does: an unplaced climb moving past status 1 goes to Location, a finished one (status 5 and up) with no tags goes to Tags. */
export function afterStatus(c: { status: number; pin: unknown; tags: string[] }, next: number): 'location' | 'tags' | null {
  if (next > 1 && !c.pin) return 'location';
  if (next >= 5 && c.tags.length === 0) return 'tags';
  return null;
}

/** Gives the climb page the wall's copy of the climb, with the change just saved or queued, so it opens with no signal. A copy the page already has is left alone. The wall row and the climb endpoint share SetterClimbSchema, so nothing needs mapping. */
export function seedClimbPage(qc: QueryClient, c: SetterClimb, change: Partial<SetterClimb>): void {
  if (qc.getQueryData(KEYS.climb(c.id)) === undefined) qc.setQueryData(KEYS.climb(c.id), { ...c, ...change });
}
