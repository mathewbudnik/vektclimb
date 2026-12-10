// Divisions: the gym's weekly league (spec 2026-11-25). The nine league floors are 3D slabs of the
// gym (Duolingo's league ladder); under them, the board for the floor in focus.
import { DEFAULT_LEAGUE } from '@vekt/engine';
import type { GymState, LayerStateDTO } from '@vekt/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate } from '@tanstack/react-router';
import { AnimatePresence } from 'motion/react';
import { useCallback, useMemo, useState } from 'react';
import { useCrew } from '../crew/useCrew';
import { Frame } from '../design/Frame';
import { useGym } from '../gym/GymContext';
import { useGameOn } from '../gym/useGameOn';
import { InboxBell } from '../inbox/InboxBell';
import { useMe } from '../session';
import { Board } from '../stack/Board';
import { DivisionsSheet } from '../stack/DivisionsSheet';
import { Planes } from '../stack/Planes';
import { LEAGUE_KEY, markLeagueSeen, useLeague, usePrefetchFloors } from '../stack/useLeague';
import { useWide } from '../stack/useWide';
import { WeekResult } from '../stack/WeekResult';
import { fetchGym } from './Map';

async function fetchGymState(slug: string): Promise<GymState> {
  const res = await fetch(`/api/gyms/${slug}/state`);
  if (!res.ok) throw new Error(`state → ${res.status}`);
  return (await res.json()) as GymState;
}

/** With the game off at this gym there are no Divisions: back to the map. */
export function StackScreen() {
  return useGameOn() ? <DivisionsBoard /> : <Navigate to="/" replace />;
}

function DivisionsBoard() {
  const me = useMe();
  const user = me.data ?? undefined;
  const { slug } = useGym();
  const gym = useQuery({ queryKey: ['gym', slug], queryFn: () => fetchGym(slug), retry: 1 });
  const gymState = useQuery({ queryKey: ['gym-state', slug], queryFn: () => fetchGymState(slug), retry: 1, staleTime: 30_000 });
  const crew = useCrew(Boolean(user?.crewId));
  const [picked, setPicked] = useState<number | null>(null);
  const [week, setWeek] = useState<'this' | 'last'>('this');
  const league = useLeague(picked, week);
  const data = league.data;
  // The header, stats and goal are always this week's board for the floor in focus, whichever tab is open.
  const current = useLeague(picked, 'this').data;
  // The ladder's up and down marks are about your own floor, whichever floor is picked.
  const own = useLeague(null, 'this').data;
  const moves = own?.me && own.floor === own.me.floor && own.rows.length > 1 ? { up: own.up, down: own.down } : undefined;

  const layers = useMemo(() => {
    const m = new Map<string, LayerStateDTO>();
    for (const l of gymState.data?.layers ?? []) m.set(l.unit, l);
    return m;
  }, [gymState.data]);
  const viewer = useMemo(
    () => ({
      userId: user?.id ?? null,
      crewUserIds: new Set([...(user ? [user.id] : []), ...(crew.data?.members.map((m) => m.userId) ?? [])]),
      sideId: user ? (user.crewId ?? user.id) : null,
      crewed: Boolean(user?.crewId),
    }),
    [user, crew.data],
  );
  const signedOut = !me.isPending && !user;
  const floors = data?.floors ?? DEFAULT_LEAGUE.floors;
  const focus = picked ?? current?.floor ?? data?.floor ?? 0;
  const mine = data?.me?.floor ?? null;
  const maxFloor = data?.me?.maxFloor ?? 0;
  const offlineSince = league.isError && data ? league.dataUpdatedAt : null;
  usePrefetchFloors(mine ?? focus, floors.length, data);
  // Tapped a floor whose board is still loading: the old board stays, dimmed, rather than a blank.
  const stale = league.isPlaceholderData && data != null && data.floor !== focus;
  const qc = useQueryClient();
  const [closed, setClosed] = useState(false);
  const result = !closed && user ? data?.lastResult : null;
  const onContinue = () => {
    setClosed(true);
    void markLeagueSeen(slug).then(() => qc.invalidateQueries({ queryKey: LEAGUE_KEY }));
  };
  const wide = useWide();
  const [divisions, setDivisions] = useState(false);
  const openDivisions = useCallback(() => setDivisions(true), []);
  const closeDivisions = useCallback(() => setDivisions(false), []);
  const onPick = useCallback((f: number) => {
    setPicked(f);
    setDivisions(false);
  }, []);
  const stack = gym.data ? (
    <Planes gym={gym.data} floors={floors} mine={mine} maxFloor={maxFloor} focus={focus} onFocus={setPicked} layers={layers} viewer={viewer} counts={current?.tierCounts} moves={moves} />
  ) : (
    <p className="absolute bottom-4 left-4 text-[15px] text-fg-muted" aria-busy={gym.isPending || undefined}>
      {gym.isError ? 'Signal lost. Retry from Map.' : 'Drawing the floors.'}
    </p>
  );

  return (
    <Frame title="Divisions" action={<InboxBell />}>
      <div inert={divisions || undefined} className="absolute inset-0 flex flex-col overflow-y-auto lg:grid lg:grid-cols-12 lg:overflow-hidden">
        {wide && <figure className="relative h-[320px] shrink-0 lg:order-2 lg:col-span-7 lg:col-start-6 lg:h-auto">{stack}</figure>}

        <div className="pb-8 lg:order-1 lg:col-span-5 lg:overflow-y-auto lg:border-r lg:border-hair lg:px-4 lg:pt-4">
          {data ? (
            <div className={stale ? 'opacity-50 transition-opacity' : 'transition-opacity'} aria-busy={stale || undefined}>
              <Board board={data} current={current ?? (week === 'this' ? data : undefined)} week={week} onWeek={setWeek} meId={user?.id ?? null} signedOut={signedOut} offlineSince={offlineSince} onDivisions={openDivisions} />
            </div>
          ) : (
            <p className="px-4 text-[15px] text-fg-muted" aria-busy={league.isPending || undefined}>
              {league.isError ? 'Signal lost. The board will load when you are back online.' : 'Loading the league.'}
            </p>
          )}
        </div>
      </div>
      <AnimatePresence>
        {divisions && <DivisionsSheet key="divisions" floors={floors} focus={focus} mine={mine} counts={current?.tierCounts} onPick={onPick} onClose={closeDivisions} />}
      </AnimatePresence>
      <AnimatePresence>{result && <WeekResult key="result" result={result} floors={floors} onContinue={onContinue} />}</AnimatePresence>
    </Frame>
  );
}
