// Who sees whose name: you and your crew see real names; everyone else sees what the server sent (A climber when private).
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
