// /setter/$gym/setters: the sidebar's Setters page, as in Plastic. One card per setter with the climbs they are
// credited on at this gym, all time. A gym with boulders and routes gets a Boulders / Routes switch, as Plastic does. Admins get a link to the team form (add, remove, change role) at /users.
import { Link, useParams } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { SetterCardsSchema, type SetterCards, type WallKind } from '@vekt/shared';
import { KEYS, call, useSetterGym } from '../api';
import { useSetterRopes } from '../apiRopes';
import { chip } from '../fields';
import { Note, SetterShell } from '../SetterShell';
import { SetterCard } from './SetterCard';
import { anyCredited, setterCardViews } from './setterCards';

const KINDS: { kind: WallKind; label: string }[] = [
  { kind: 'boulder', label: 'Boulders' },
  { kind: 'rope', label: 'Routes' },
];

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
  const ropes = useSetterRopes(slug);
  const [picked, setPicked] = useState<WallKind | null>(null);

  if (gym.isPending) return <SetterShell title="Setters"><Note>Loading…</Note></SetterShell>;
  if (gym.isError || !gym.data) return <SetterShell title="Setters"><Note>You don’t have access to this gym.</Note></SetterShell>;
  const g = gym.data;
  // The kinds the gym has walls of; a gym with one kind shows it without a switch.
  const has = KINDS.filter((k) => ropes.data?.walls.some((w) => w.kind === k.kind));
  const kind = picked ?? has[0]?.kind ?? 'boulder';
  const setters = cards.data ? setterCardViews(cards.data, g.colors, kind) : [];
  return (
    <SetterShell gym={{ slug: g.slug, name: g.name, role: g.role }} title="Setters">
      {cards.isPending && <Note>Loading…</Note>}
      {cards.isError && <Note>The setters didn’t load. Reload and try again.</Note>}
      {cards.data && (
        <>
          <p className="px-4 pt-4 text-[15px] text-fg-muted lg:px-8">
            {anyCredited(cards.data)
              ? 'Every climb each setter is credited on at this gym, including climbs that have come down.'
              : 'No climb at this gym has a setter on it yet. A card fills in when its setter is picked on a climb.'}
          </p>
          {g.role === 'admin' && (
            <Link to="/setter/$gym/users" params={{ gym: g.slug }} className="mx-4 mt-1 inline-flex min-h-11 items-center text-[15px] font-semibold text-indigo lg:mx-8">
              Add or remove setters
            </Link>
          )}
          {has.length > 1 && (
            <div role="group" aria-label="Climb type" className="flex gap-1 px-4 pt-3 lg:px-8">
              {has.map((k) => (
                <button key={k.kind} type="button" className={chip} aria-pressed={kind === k.kind} onClick={() => setPicked(k.kind)}>
                  {k.label}
                </button>
              ))}
            </div>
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
