// Who sees whose name: you and your crew see real names; everyone else sees what the server sent (A climber when private).
import type { TerritoryState } from '@vekt/shared';
import { useCrew } from '../crew/useCrew';
import { useMe } from '../session';

export function nameFor(
  userId: string,
  shown: string,
  me: { id: string; displayName: string } | null,
  crew: { userId: string; displayName: string }[],
): string {
  if (me && userId === me.id) return me.displayName;
  return crew.find((m) => m.userId === userId)?.displayName ?? shown;
}

export function useNameFor(): (userId: string, shown: string) => string {
  const me = useMe().data ?? null;
  const crew = useCrew(me?.crewId != null).data?.members ?? [];
  return (userId, shown) => nameFor(userId, shown, me, crew);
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
