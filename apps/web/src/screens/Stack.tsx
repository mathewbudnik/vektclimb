// Divisions: the gym's weekly league (spec 2026-11-25). The nine league floors are 3D slabs of the
// gym (Duolingo's league ladder); under them, the board for the floor in focus.
import { DEFAULT_LEAGUE } from '@vekt/engine';
import { divisionFrameStyle, divisionMeta, type GymState, type LayerStateDTO } from '@vekt/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useCrew } from '../crew/useCrew';
import { Frame } from '../design/Frame';
import { useGym } from '../gym/GymContext';
import { InboxBell } from '../inbox/InboxBell';
import { useMe } from '../session';
import { Board } from '../stack/Board';
import { DivisionCrest } from '../stack/DivisionCrest';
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

  const layers = useMemo(() => {
    const m = new Map<string, LayerStateDTO>();
    for (const l of gymState.data?.layers ?? []) m.set(l.key, l);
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
  const openLadder = useCallback(() => setLadder(true), []);
  const closeLadder = useCallback(() => setLadder(false), []);
  const stack = gym.data ? (
    <Planes gym={gym.data} floors={floors} mine={mine} maxFloor={maxFloor} focus={focus} onFocus={setPicked} layers={layers} viewer={viewer} />
  ) : (
    <p className="absolute bottom-4 left-4 text-[15px] text-fg-muted" aria-busy={gym.isPending || undefined}>
      {gym.isError ? 'Signal lost. Retry from Map.' : 'Drawing the floors.'}
    </p>
  );

  return (
    <Frame title="Divisions" action={<InboxBell />}>
      <div className="absolute inset-0 flex flex-col overflow-y-auto lg:grid lg:grid-cols-12 lg:overflow-hidden">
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
      <AnimatePresence>
        {!wide && ladder && (
          <LadderSheet key="ladder" onClose={closeLadder}>
            {stack}
          </LadderSheet>
        )}
      </AnimatePresence>
      <AnimatePresence>{result && <WeekResult key="result" result={result} floors={floors} onContinue={onContinue} />}</AnimatePresence>
    </Frame>
  );
}

/**
 * The league row under the slabs, as Duolingo's badge row: one button per floor, big enough to tap.
 * Yours carries a dot; floors you haven't reached are greyed, as locked leagues are.
 */
function FloorPicker({ floors, focus, mine, maxFloor, onPick }: { floors: string[]; focus: number; mine: number | null; maxFloor: number; onPick: (f: number) => void }) {
  const row = useRef<HTMLDivElement>(null);
  // Keep the focused chip in view; scroll the row itself, never the page.
  useEffect(() => {
    const el = row.current?.querySelector<HTMLElement>(`[data-floor-pick="${focus}"]`);
    const r = row.current;
    if (!el || !r) return;
    const out = el.offsetLeft < r.scrollLeft || el.offsetLeft + el.offsetWidth > r.scrollLeft + r.clientWidth;
    if (out) r.scrollTo({ left: Math.max(0, el.offsetLeft - (r.clientWidth - el.offsetWidth) / 2), behavior: 'auto' });
  }, [focus]);
  return (
    <div ref={row} role="group" aria-label="League floors" className="@container -mx-4 mb-4 flex gap-1 overflow-x-auto border-b border-hair px-4 lg:mx-0 lg:gap-0 lg:px-0">
      {floors.map((name, i) => {
        const on = i === focus;
        const meta = divisionMeta(i);
        const unlocked = i <= maxFloor;
        return (
          <button
            key={name}
            type="button"
            data-floor-pick={i}
            aria-pressed={on}
            onClick={() => onPick(i)}
            title={name}
            style={
              on
                ? { ...divisionFrameStyle(meta, 2), color: meta.dark ? '#FFFFFF' : 'var(--fg)' }
                : undefined
            }
            className={`vekt-press relative flex min-h-[50px] shrink-0 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-2xl border px-3 py-1 text-[13px] leading-tight font-semibold lg:min-w-0 lg:flex-auto lg:px-0.5 lg:text-[13px] ${
              on ? 'border-2' : unlocked ? 'border-transparent text-fg hover:bg-fg/5' : 'border-transparent text-fg-muted'
            }`}
          >
            <DivisionCrest floor={i} size={27} animated={on} locked={false} className={!unlocked && !on ? 'opacity-70' : undefined} />
            {/* Desktop rows too narrow for nine names show crests only; the stack art beside it labels every floor. */}
            <span className="max-w-full truncate lg:sr-only lg:@min-[480px]:not-sr-only">{name}</span>
            {i === mine && (
              <span
                aria-label="Your floor"
                className="absolute top-1 right-1 size-1.5 rounded-full"
                style={{ background: on && meta.dark ? '#FFFFFF' : 'var(--indigo)' }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
