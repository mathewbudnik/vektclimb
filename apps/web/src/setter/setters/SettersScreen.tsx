// /setter/$gym/setters: the sidebar's Setters page, as in Plastic. One card per setter with the climbs they are
// credited on at this gym, all time. Admins get a link to the team form (add, remove, change role) at /users.
import { Link, useParams } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { SetterCardsSchema, type SetterCards } from '@vekt/shared';
import { KEYS, call, useSetterGym } from '../api';
import { Note, SetterShell } from '../SetterShell';
import { SetterCard } from './SetterCard';
import { setterCardViews } from './setterCards';

const useSetterCards = (slug: string) =>
  useQuery({
    queryKey: [...KEYS.gym(slug), 'setters'] as const,
    queryFn: async (): Promise<SetterCards> => SetterCardsSchema.parse(await call('GET', `/gyms/${slug}/setters`)),
    retry: false,
  });

export function SettersScreen() {
  const { gym: slug } = useParams({ strict: false }) as { gym: string };
  const gym = useSetterGym(slug);
  const cards = useSetterCards(slug);

  if (gym.isPending) return <SetterShell title="Setters"><Note>Loading…</Note></SetterShell>;
  if (gym.isError || !gym.data) return <SetterShell title="Setters"><Note>You don’t have access to this gym.</Note></SetterShell>;
  const g = gym.data;
  const setters = cards.data ? setterCardViews(cards.data, g.colors) : [];
  return (
    <SetterShell gym={{ slug: g.slug, name: g.name, role: g.role }} title="Setters">
      {cards.isPending && <Note>Loading…</Note>}
      {cards.isError && <Note>The setters didn’t load. Reload and try again.</Note>}
      {cards.data && (
        <>
          <p className="px-4 pt-4 text-[15px] text-fg-muted lg:px-8">
            {setters.some((s) => s.total > 0)
              ? 'Every climb each setter is credited on at this gym, including climbs that have come down.'
              : 'No climb at this gym has a setter on it yet. A card fills in when its setter is picked on a climb.'}
          </p>
          {g.role === 'admin' && (
            <Link to="/setter/$gym/users" params={{ gym: g.slug }} className="mx-4 mt-1 inline-flex min-h-11 items-center text-[15px] font-semibold text-indigo lg:mx-8">
              Add or remove setters
            </Link>
          )}
          <ul className="grid grid-cols-1 gap-3 px-4 py-4 md:grid-cols-2 lg:px-8 2xl:grid-cols-3">
            {setters.map((s) => (
              <SetterCard key={s.staffId} setter={s} />
            ))}
          </ul>
        </>
      )}
    </SetterShell>
  );
}
