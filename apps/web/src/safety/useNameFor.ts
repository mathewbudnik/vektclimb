// Who sees whose name: you and your crew see real names; everyone else sees what the server sent (A climber when private).
// What you reported reads hidden for you at once: a player "A climber" (unless they're your crewmate, as the roster
// shows them by name), a crew "A crew", an FA no name.
import type { TerritoryState } from '@vekt/shared';
import { useQuery } from '@tanstack/react-query';
import { useCrew } from '../crew/useCrew';
import { useMe } from '../session';
import { MY_REPORTS_KEY, fetchMyReports, type MyReportIds } from './api';

export const HIDDEN_NAME = 'A climber';
export const HIDDEN_CREW = 'A crew';
const NONE: ReadonlySet<string> = new Set();
const NO_REPORTS: MyReportIds = { player: NONE, crew: NONE, fa: NONE };

export function nameFor(
  userId: string,
  shown: string,
  me: { id: string; displayName: string } | null,
  crew: { userId: string; displayName: string }[],
  reported: ReadonlySet<string> = NONE,
): string {
  if (me && userId === me.id) return me.displayName;
  const crewmate = crew.find((m) => m.userId === userId);
  if (crewmate) return crewmate.displayName;
  return reported.has(userId) ? HIDDEN_NAME : shown;
}

export function useNameFor(): (userId: string, shown: string) => string {
  const me = useMe().data ?? null;
  const crew = useCrew(me?.crewId != null).data?.members ?? [];
  const reported = useMyReports(me !== null).player;
  return (userId, shown) => nameFor(userId, shown, me, crew, reported);
}

/** What you reported, by kind; empty when signed out, while it loads, or if it fails. */
export function useMyReports(enabled: boolean): MyReportIds {
  return useQuery({ queryKey: MY_REPORTS_KEY, queryFn: fetchMyReports, enabled, retry: false, staleTime: 60_000 }).data ?? NO_REPORTS;
}

/** Map sides you reported read hidden for you: a crew "A crew", a player "A climber". Compose before withOwnCrew. */
export function withoutReported(sides: TerritoryState['sides'], reported: MyReportIds): TerritoryState['sides'] {
  let out = sides;
  for (const [id, side] of Object.entries(sides)) {
    const name = side.crew ? (reported.crew.has(id) ? HIDDEN_CREW : null) : reported.player.has(id) ? HIDDEN_NAME : null;
    if (name && side.name !== name) out = { ...out, [id]: { ...side, name } };
  }
  return out;
}

/**
 * The gym room broadcasts one territory to everyone, so a held crew reads "A crew" there. Its own members
 * see the real name (from /api/crews/mine), as private names show to crewmates; everyone else keeps "A crew".
 */
export function withOwnCrew(sides: TerritoryState['sides'], crew: { id: string; name: string } | null): TerritoryState['sides'] {
  const side = crew && sides[crew.id];
  if (!side || side.name === crew.name) return sides;
  return { ...sides, [crew.id]: { ...side, name: crew.name } };
}
