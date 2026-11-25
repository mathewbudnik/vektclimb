import type { LayerStateDTO } from '@vekt/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Frame } from '../design/Frame';
import { useGymLive } from '../live/useGymLive';
import type { TierName } from '../map/model';
import type { Viewer } from '../map/print';
import { useMe } from '../session';
import { focusSentence, sectorOf, tierTally } from '../stack/model';
import { Planes } from '../stack/Planes';
import { fetchGym } from './Map';
import { useMemo, useState } from 'react';
import { useCrew } from '../crew/useCrew';

const SLUG = 'sst';

export function StackScreen() {
  const me = useMe();
  const gym = useQuery({ queryKey: ['gym', SLUG], queryFn: fetchGym, retry: 1 });
  const { layers } = useGymLive(SLUG);
  const [picked, setPicked] = useState<TierName | null>(null);

  const user = me.data ?? undefined;
  const crew = useCrew(Boolean(user?.crewId));
  const viewer = useMemo<Viewer>(
    () => ({ userId: user?.id ?? null, crewUserIds: new Set([...(user ? [user.id] : []), ...(crew.data?.members.map((m) => m.userId) ?? [])]) }),
    [user, crew.data],
  );
  const myTier = user?.tier.tier;
  const focus = picked ?? myTier ?? 'BASE';
  const all: LayerStateDTO[] = [...layers.values()];
  const mine = user ? { ...sectorOf(all, user.id, focus, viewer.crewUserIds), crewed: Boolean(user.crewId) } : null;
  const signedOut = !me.isPending && !user;

  return (
    <Frame title="Divisions">
      <div className="absolute inset-0 grid grid-rows-[minmax(0,1fr)_auto] overflow-y-auto lg:grid-cols-12 lg:grid-rows-1 lg:overflow-hidden">
        <figure className="relative min-h-[300px] lg:order-2 lg:col-span-8 lg:col-start-5">
          {gym.data ? (
            <Planes gym={gym.data} layers={layers} viewer={viewer} myTier={myTier} focus={focus} onFocus={setPicked} />
          ) : (
            <p className="absolute bottom-4 left-4 text-[15px] text-fg-muted" aria-busy={gym.isPending || undefined}>
              {gym.isError ? 'Signal lost. Retry from Map.' : 'Drawing the planes.'}
            </p>
          )}
        </figure>

        <div className="flex flex-col justify-end gap-3 border-t border-hair px-4 pt-4 pb-5 lg:order-1 lg:col-span-4 lg:border-t-0 lg:px-8 lg:pb-10">
          <div className={`flex flex-col items-start gap-1 lg:min-h-0 ${signedOut ? 'min-h-[170px]' : 'min-h-[125px]'}`}>
            {!me.isPending && !gym.isError && (
              <p data-tally className="text-[20px] leading-[1.25] font-medium tabular-nums lg:max-w-[22ch] lg:text-[40px] lg:leading-[1.2]" aria-live="polite">
                {focusSentence(focus, tierTally(all, focus), mine)}
              </p>
            )}
            {signedOut && (
              <Link to="/onboarding" className="vekt-press inline-flex min-h-11 items-center text-[15px] font-medium underline underline-offset-4">
                Sign in to hold a wall
              </Link>
            )}
          </div>
        </div>
      </div>
    </Frame>
  );
}
