// The climber's filter for one gym: read when the gym is shown, written only when they change it.
import { useCallback, useState } from 'react';
import type { GymClimb } from '@vekt/shared';
import { pruneFilter, readFilter, writeFilter, type ClimbFilter } from './climbFilter';

export function useClimbFilter(gym: string): [ClimbFilter, (f: ClimbFilter) => void] {
  const [state, setState] = useState(() => ({ gym, filter: readFilter(gym) }));
  const set = useCallback(
    (filter: ClimbFilter) => {
      writeFilter(gym, filter);
      setState({ gym, filter });
    },
    [gym],
  );
  if (state.gym !== gym) {
    const next = { gym, filter: readFilter(gym) };
    setState(next);
    return [next.filter, set];
  }
  return [state.filter, set];
}

/**
 * The filter to match with: stale colours and tags dropped, in memory only (never written back). With no
 * climbs loaded yet there is nothing to compare, so the saved choice stands.
 */
export const effectiveFilter = (f: ClimbFilter, climbs: GymClimb[]): ClimbFilter => (climbs.length === 0 ? f : pruneFilter(f, climbs));
