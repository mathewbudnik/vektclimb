// Divisions: the gym's weekly league (spec 2026-11-25). The nine league floors are 3D slabs of the
// gym (Duolingo's league ladder); under them, the board for the floor in focus.
import { DEFAULT_LEAGUE } from '@vekt/engine';
import { divisionMeta, type GymState, type LayerStateDTO } from '@vekt/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'motion/react';
import { startTransition, useCallback, useEffect, useMemo, useState } from 'react';
import { useCrew } from '../crew/useCrew';
import { ChipRow } from '../design/ChipRow';
import { Frame } from '../design/Frame';
import { useGym } from '../gym/GymContext';
import { InboxBell } from '../inbox/InboxBell';
import { useMe } from '../session';
import { Board } from '../stack/Board';
import { DivisionCrest } from '../stack/DivisionCrest';
import { materialOf, tagClip } from '../stack/divisionMaterial';
import { LadderSheet } from '../stack/LadderSheet';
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

export function StackScreen() {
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
  const focus = picked ?? data?.floor ?? 0;
  const mine = data?.me?.floor ?? null;
  const maxFloor = data?.me?.maxFloor ?? 0;
  const offlineSince = league.isError && data ? league.dataUpdatedAt : null;
  usePrefetchFloors(mine ?? focus, floors.length, data);
  // Tapped a floor whose board is still loading: the old board stays, dimmed, rather than a blank.
  const stale = data != null && data.floor !== focus;
  const qc = useQueryClient();
  const [closed, setClosed] = useState(false);
  const result = !closed && user ? data?.lastResult : null;
  const onContinue = () => {
    setClosed(true);
    void markLeagueSeen(slug).then(() => qc.invalidateQueries({ queryKey: LEAGUE_KEY }));
  };
  // Phones show the standings first; the stack opens in the ladder sheet. Desktop keeps it beside the board.
  const wide = useWide();
  const [ladder, setLadder] = useState(false);
  useEffect(() => void (wide && setLadder(false)), [wide]); // the sheet closes for good once the stack sits beside the board
  const sheetOpen = ladder && !wide; // the page behind the modal sheet is inert, so Tab stays inside it
  // A transition, so the tap's task only queues the sheet: React renders it and runs its effects in later tasks.
  const openLadder = useCallback(() => startTransition(() => setLadder(true)), []);
  const closeLadder = useCallback(() => setLadder(false), []);
  const stack = gym.data ? (
    <Planes gym={gym.data} floors={floors} mine={mine} maxFloor={maxFloor} focus={focus} onFocus={setPicked} layers={layers} viewer={viewer} counts={week === 'this' ? data?.tierCounts : undefined} moves={moves} />
  ) : (
    <p className="absolute bottom-4 left-4 text-[15px] text-fg-muted" aria-busy={gym.isPending || undefined}>
      {gym.isError ? 'Signal lost. Retry from Map.' : 'Drawing the floors.'}
    </p>
  );

  return (
    <Frame title="Divisions" action={<InboxBell />}>
      <div inert={sheetOpen || undefined} className="absolute inset-0 flex flex-col overflow-y-auto lg:grid lg:grid-cols-12 lg:overflow-hidden">
        {wide && <figure className="relative h-[320px] shrink-0 lg:order-2 lg:col-span-7 lg:col-start-6 lg:h-auto">{stack}</figure>}

        <div className="px-4 pt-4 pb-8 lg:order-1 lg:col-span-5 lg:overflow-y-auto lg:border-r lg:border-hair lg:px-8 lg:pt-8">
          <FloorPicker floors={floors} focus={focus} mine={mine} maxFloor={maxFloor} onPick={setPicked} />
          {data ? (
            <div className={stale ? 'opacity-50 transition-opacity' : 'transition-opacity'} aria-busy={stale || undefined}>
            <Board board={data} week={week} onWeek={setWeek} meId={user?.id ?? null} signedOut={signedOut} offlineSince={offlineSince} onLadder={wide ? undefined : openLadder} />
            </div>
          ) : (
            <p className="text-[15px] text-fg-muted" aria-busy={league.isPending || undefined}>
              {league.isError ? 'Signal lost. The board will load when you are back online.' : 'Loading the league.'}
            </p>
          )}
        </div>
      </div>
      {/* Outside AnimatePresence when wide, so going wide unmounts the sheet at once, not after its exit. */}
      {!wide && (
        <AnimatePresence>
          {ladder && (
            <LadderSheet key="ladder" onClose={closeLadder}>
              {stack}
            </LadderSheet>
          )}
        </AnimatePresence>
      )}
      <AnimatePresence>{result && <WeekResult key="result" result={result} floors={floors} onContinue={onContinue} />}</AnimatePresence>
    </Frame>
  );
}

/**
 * The league row under the slabs, as Duolingo's badge row: one button per floor, big enough to tap.
 * Yours carries a small diamond; floors you haven't reached are greyed, as locked leagues are.
 */
function FloorPicker({ floors, focus, mine, maxFloor, onPick }: { floors: string[]; focus: number; mine: number | null; maxFloor: number; onPick: (f: number) => void }) {
  return (
    <ChipRow role="group" label="League floors" activeIndex={focus} className="-mx-4 mb-4 border-b border-hair px-4 lg:mx-0 lg:gap-0 lg:px-0 @container">
      {floors.map((name, i) => {
        const on = i === focus;
        const meta = divisionMeta(i);
        const unlocked = i <= maxFloor;
        const m = materialOf(meta);
        return (
          <button
            key={name}
            type="button"
            data-floor-pick={i}
            data-crest-on={on ? (meta.dark ? 'dark' : 'light') : undefined}
            aria-pressed={on}
            onClick={() => onPick(i)}
            title={name}
            // The picked floor is a chip cut from its division's material: a rim at the accent, the face inside.
            style={on ? { clipPath: tagClip(10), background: m.rim } : undefined}
            className={`vekt-press relative flex min-h-[50px] shrink-0 p-[2px] text-[13px] leading-tight font-semibold whitespace-nowrap focus-visible:outline-offset-[-5px] lg:min-w-0 lg:flex-auto ${
              on ? '' : unlocked ? 'text-fg hover:bg-fg/5' : 'text-fg-muted'
            }`}
          >
            <span
              className="flex w-full flex-col items-center justify-center gap-0.5 px-3 py-1 lg:px-0.5"
              style={on ? { clipPath: tagClip(9), background: m.face, color: m.ink, fontWeight: 600 } : undefined}
            >
              <DivisionCrest floor={i} size={27} animated={on} locked={false} className={!unlocked && !on ? 'opacity-70' : undefined} />
              {/* Desktop rows too narrow for nine names show crests only; the stack art beside it labels every floor. */}
              <span className="max-w-full truncate lg:sr-only lg:@min-[480px]:not-sr-only">{name}</span>
            </span>
            {i === mine && (
              <span
                aria-label="Your floor"
                className="absolute top-1.5 right-1.5 size-1.5 rotate-45"
                style={{ background: on && meta.dark ? '#FFFFFF' : 'var(--indigo)' }}
              />
            )}
          </button>
        );
      })}
    </ChipRow>
  );
}
