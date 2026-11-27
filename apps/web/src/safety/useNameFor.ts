// Who sees whose name: you and your crew see real names; everyone else sees what the server sent (A climber when private).
// A player you reported reads "A climber" for you at once, unless they're your crewmate (the roster shows them by name).
import type { TerritoryState } from '@vekt/shared';
import { useQuery } from '@tanstack/react-query';
import { useCrew } from '../crew/useCrew';
import { useMe } from '../session';
import { MY_REPORTS_KEY, fetchReportedPlayers } from './api';

export const HIDDEN_NAME = 'A climber';
const NONE: ReadonlySet<string> = new Set();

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
  const reported = useReportedPlayers(me !== null);
  return (userId, shown) => nameFor(userId, shown, me, crew, reported);
}

/** The players you reported; empty when signed out or while it loads. */
export function useReportedPlayers(enabled: boolean): ReadonlySet<string> {
  return useQuery({ queryKey: MY_REPORTS_KEY, queryFn: fetchReportedPlayers, enabled, retry: false, staleTime: 60_000 }).data ?? NONE;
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
