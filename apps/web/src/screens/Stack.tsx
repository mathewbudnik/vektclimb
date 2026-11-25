// Divisions: the gym's weekly league (spec 2026-11-25). The five league floors are 3D slabs of the
// gym (Duolingo's league ladder); under them, the board for the floor in focus.
import { DEFAULT_LEAGUE } from '@vekt/engine';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'motion/react';
import { useState } from 'react';
import { Frame } from '../design/Frame';
import { useMe } from '../session';
import { Board } from '../stack/Board';
import { Planes } from '../stack/Planes';
import { LEAGUE_KEY, markLeagueSeen, useLeague, usePrefetchFloors } from '../stack/useLeague';
import { WeekResult } from '../stack/WeekResult';
import { fetchGym } from './Map';

const SLUG = 'sst';

export function StackScreen() {
  const me = useMe();
  const gym = useQuery({ queryKey: ['gym', SLUG], queryFn: fetchGym, retry: 1 });
  const [picked, setPicked] = useState<number | null>(null);
  const [week, setWeek] = useState<'this' | 'last'>('this');
  const league = useLeague(picked, week);
  const data = league.data;

  const user = me.data ?? undefined;
  const signedOut = !me.isPending && !user;
  const floors = data?.floors ?? DEFAULT_LEAGUE.floors;
  const focus = picked ?? data?.floor ?? 0;
  const mine = data?.me?.floor ?? null;
  const maxFloor = data?.me?.maxFloor ?? 0;
  const offlineSince = league.isError && data ? league.dataUpdatedAt : null;
  usePrefetchFloors(floors.length, Boolean(data));
  // Tapped a floor whose board is still loading: the old board stays, dimmed, rather than a blank.
  const stale = data != null && data.floor !== focus;
  const qc = useQueryClient();
  const [closed, setClosed] = useState(false);
  const result = !closed && user ? data?.lastResult : null;
  const onContinue = () => {
    setClosed(true);
    void markLeagueSeen().then(() => qc.invalidateQueries({ queryKey: LEAGUE_KEY }));
  };

  return (
    <Frame title="Divisions">
      <div className="absolute inset-0 flex flex-col overflow-y-auto lg:grid lg:grid-cols-12 lg:overflow-hidden">
        <figure className="relative h-[320px] shrink-0 lg:order-2 lg:col-span-7 lg:col-start-6 lg:h-auto">
          {gym.data ? (
            <Planes gym={gym.data} floors={floors} mine={mine} maxFloor={maxFloor} focus={focus} onFocus={setPicked} />
          ) : (
            <p className="absolute bottom-4 left-4 text-[15px] text-fg-muted" aria-busy={gym.isPending || undefined}>
              {gym.isError ? 'Signal lost. Retry from Map.' : 'Drawing the floors.'}
            </p>
          )}
        </figure>

        <div className="border-t border-hair px-4 pt-4 pb-8 lg:order-1 lg:col-span-5 lg:overflow-y-auto lg:border-t-0 lg:border-r lg:px-8 lg:pt-8">
          <FloorPicker floors={floors} focus={focus} mine={mine} maxFloor={maxFloor} onPick={setPicked} />
          {data ? (
            <div className={stale ? 'opacity-50 transition-opacity' : 'transition-opacity'} aria-busy={stale || undefined}>
            <Board board={data} week={week} onWeek={setWeek} meId={user?.id ?? null} signedOut={signedOut} offlineSince={offlineSince} />
            </div>
          ) : (
            <p className="text-[15px] text-fg-muted" aria-busy={league.isPending || undefined}>
              {league.isError ? 'Signal lost. The board will load when you are back online.' : 'Loading the league.'}
            </p>
          )}
        </div>
      </div>
      <AnimatePresence>{result && <WeekResult key="result" result={result} floors={floors} onContinue={onContinue} />}</AnimatePresence>
    </Frame>
  );
}

/**
 * The league row under the slabs, as Duolingo's badge row: one button per floor, big enough to tap.
 * Yours carries a dot; floors you haven't reached are greyed, as locked leagues are.
 */
function FloorPicker({ floors, focus, mine, maxFloor, onPick }: { floors: string[]; focus: number; mine: number | null; maxFloor: number; onPick: (f: number) => void }) {
  return (
    <div role="group" aria-label="League floors" className="-mx-1 mb-4 grid gap-1" style={{ gridTemplateColumns: `repeat(${floors.length}, minmax(0, 1fr))` }}>
      {floors.map((name, i) => {
        const on = i === focus;
        return (
          <button
            key={name}
            type="button"
            data-floor-pick={i}
            aria-pressed={on}
            onClick={() => onPick(i)}
            className={`vekt-press relative flex min-h-11 flex-col items-center justify-center rounded-md px-0.5 text-[13px] font-semibold ${
              on ? 'bg-fg text-bg' : i <= maxFloor ? 'text-fg' : 'text-fg-muted'
            }`}
          >
            <span className="truncate">{name}</span>
            {i === mine && <span aria-label="Your floor" className={`mt-0.5 size-1.5 rounded-full ${on ? 'bg-bg' : 'bg-indigo'}`} />}
          </button>
        );
      })}
    </div>
  );
}
