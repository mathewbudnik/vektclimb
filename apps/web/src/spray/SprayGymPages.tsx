// The gym-wide spray pages: Liked, Sent, Saved and My climbs (/spray/gym/$slug/climbs), Lists and Leaderboard. Each walks the
// gym's published walls. Game-free: the leaderboard is not the league. The views are router-free (tests render them).
import { useParams, useRouter, useSearch } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { browseKey, gradeLabelOf, gymInfo, isGymSlug, type SprayLeaderboard, type SprayLeaderboardPeriod, type SprayWallListItem } from '@vekt/shared';
import { useState, type ReactNode } from 'react';
import { SprayFrame, sprayTextButton, useSprayGlass } from './glass';
import { mapFirstOn } from '../map/mapFirst';
import { GlassNote } from '../settings/PlainPage';
import { GlassSegmented as Segmented } from '../design/GlassSegmented';
import { AvatarChip, SheetRows } from '../design/sheetKit';
import { GlassClimbRow } from './ProblemBrowser';
import { pill } from '../design/pill';
import { Avatar } from '../feed/cards/parts';
import { UnderlineTabs } from '../feed/Tabs';
import { TEXT_BUTTON } from '../lists/styles';
import { useMe } from '../session';
import { signedOut } from './api';
import { isCursorRefused, sprayBrowseKey } from './browseApi';
import * as copy from './browseCopy';
import { FOCUS_RING } from './chipStyle';
import { GLASS_GROUP } from './glassRows';
import { ClimbRow } from './ClimbRow';
import { parseShow, showEmpty, showState, showTitle, type GymShow } from './gymPages';
import { useSprayLeaderboard } from './leaderboardApi';
import { ListLink } from './ListLink';
import { problemHref } from './problemNav';
import { SprayBack } from './SprayBack';
import { useBrowse } from './useBrowse';
import { useSprayList } from './useSpray';
import { WallLists } from './WallLists';

const isOffline = (error?: unknown) => (typeof navigator !== 'undefined' && navigator.onLine === false) || error instanceof TypeError;

const Quiet = ({ children }: { children: ReactNode }) => <div className="flex flex-col items-start gap-3 px-4 py-6">{children}</div>;
const Loading = ({ children }: { children: ReactNode }) => (
  <Quiet>
    <p role="status" aria-busy="true" className="text-[15px] text-fg-muted">{children}</p>
  </Quiet>
);

function SignIn({ go, finish }: { go: (href: string) => void; finish: boolean }) {
  const label = finish ? 'Finish profile' : 'Sign in';
  // Map-first: the message on a glass note with the one main action as a fill, in the spray wall colour (audit row 37: a bare page with a
  // purple pill). The old look keeps its own.
  if (mapFirstOn())
    return (
      <div className="flex flex-col px-4 pt-4">
        <GlassNote
          action={
            <ListLink href="/onboarding" go={go} className="vekt-glass vekt-glass-fill inline-flex h-[50px] items-center rounded-full px-6 text-[16px] font-semibold no-underline">
              {label}
            </ListLink>
          }
        >
          <p>Sign in to see this page.</p>
        </GlassNote>
      </div>
    );
  return (
    <Quiet>
      <p className="text-[17px] leading-[1.4]">Sign in to see this page.</p>
      <ListLink href="/onboarding" go={go} className="vekt-cta text-[15px]">{label}</ListLink>
    </Quiet>
  );
}

function Failed({ line, retry }: { line: string; retry: () => unknown }) {
  return (
    <Quiet>
      <p role="alert" className="text-[17px] font-semibold">{line}</p>
      <button type="button" onClick={() => void retry()} className={sprayTextButton(TEXT_BUTTON)}>{copy.tryAgain}</button>
    </Quiet>
  );
}

/** The frame and the states every page shares: signed out and an unknown gym. `children` renders only for a player at a real gym. */
function GymShell({ slug, title, go, back, children }: { slug: string; title: string; go: (href: string) => void; back?: ReactNode; children: ReactNode }) {
  const me = useMe();
  const user = me.data ?? undefined;
  const ok = user?.profileComplete === true;
  let body: ReactNode;
  if (!me.isPending && !me.isError && !ok) body = <SignIn go={go} finish={user !== undefined} />;
  else if (!isGymSlug(slug))
    body = (
      <Quiet>
        <p data-gym-missing className="text-[17px] leading-[1.4]">This gym isn't available.</p>
        <ListLink href="/" go={go} className={sprayTextButton(TEXT_BUTTON)}>Back to the map</ListLink>
      </Quiet>
    );
  else if (me.isPending) body = <Loading>Loading</Loading>;
  else if (me.isError) body = <Failed line="Couldn't load this page." retry={() => me.refetch()} />;
  else body = children;
  return (
    <SprayFrame name="gym-pages" title={title} back={back}>
      <div className="absolute inset-0 flex flex-col overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-xl shrink-0 flex-col pb-6">{body}</div>
      </div>
    </SprayFrame>
  );
}

/** The gym's published walls with a photo, once loaded. */
function Walls({ slug, go, children }: { slug: string; go: (href: string) => void; children: (walls: SprayWallListItem[]) => ReactNode }) {
  const q = useSprayList(slug);
  if (signedOut(q.error)) return <SignIn go={go} finish={false} />;
  if (q.data) {
    const walls = q.data.walls.filter((w) => w.status === 'published' && w.photo);
    if (walls.length === 0) return <Quiet><p className="text-[15px]">No spray walls at {gymInfo(slug as Parameters<typeof gymInfo>[0]).name} yet.</p></Quiet>;
    return <>{children(walls)}</>;
  }
  if (q.isPending) return <Loading>Loading spray walls</Loading>;
  return <Failed line="Couldn't load the spray walls." retry={() => q.refetch()} />;
}

const WallHeading = ({ id, wall, glass }: { id: string; wall: SprayWallListItem; glass: boolean }) => (
  // Map-first: the wall's name as the kit's group label over its card of rows.
  <h2 id={id} className={glass ? 'type-label px-8 pt-5 pb-2 text-fg-muted' : 'border-b border-hair px-4 pt-5 pb-2 text-[17px] font-semibold'}>{wall.name}</h2>
);

/** One wall's climbs under one fixed filter. The rows carry the list's key, so Previous and Next walk this wall's list. */
function WallClimbs({ wall, show, go }: { wall: SprayWallListItem; show: GymShow; go: (href: string) => void }) {
  const photoId = wall.photo!.id;
  const state = showState(show);
  const key = browseKey(photoId, state);
  const q = useBrowse(photoId, state);
  const qc = useQueryClient();
  const items = q.data?.pages.flatMap((p) => p.items) ?? [];
  const offline = isOffline(q.error);
  const glass = useSprayGlass();

  let body: ReactNode;
  if (q.data)
    body =
      items.length === 0 ? (
        <p className="px-4 py-3 text-[15px] text-fg-muted">{showEmpty[show]}</p>
      ) : glass ? (
        // Map-first: the climb sheet's rows, as on the wall's own list.
        <SheetRows className="mt-0!">
          {items.map((c) => <GlassClimbRow key={c.id} card={c} href={problemHref(c.id, key)} go={go} />)}
        </SheetRows>
      ) : (
        <ul>
          {items.map((c) => <ClimbRow key={c.id} card={c} href={problemHref(c.id, key)} go={go} />)}
        </ul>
      );
  else if (offline || q.isError || q.fetchStatus === 'paused')
    body = (
      <div className="flex flex-col items-start gap-1 px-4 py-2">
        <p role="alert" className="text-[15px]">{offline || q.fetchStatus === 'paused' ? copy.offlineMissing : copy.loadError}</p>
        <button type="button" onClick={() => void q.refetch()} className={sprayTextButton(TEXT_BUTTON)}>{copy.tryAgain}</button>
      </div>
    );
  else body = <p role="status" aria-busy="true" className="px-4 py-3 text-[15px] text-fg-muted">{copy.loading}</p>;

  const refused = q.isFetchNextPageError && isCursorRefused(q.error);
  return (
    <section data-gym-wall={wall.id} aria-labelledby={`wall-${wall.id}`} className="flex flex-col">
      <WallHeading id={`wall-${wall.id}`} wall={wall} glass={glass} />
      {q.data && offline && <p role="status" className="px-4 pt-2 text-[13px] text-fg-muted">{copy.offlineCached}</p>}
      {body}
      {q.data && q.hasNextPage && (
        <div className="flex flex-col items-start gap-1 px-4 pt-2">
          {q.isFetchNextPageError && <p role="alert" className="text-[15px]">{copy.moreError}</p>}
          <button
            type="button"
            disabled={q.isFetchingNextPage}
            // The list changed under the cursor: start again from page 1.
            onClick={() => void (refused ? qc.resetQueries({ queryKey: sprayBrowseKey(photoId, key) }) : q.fetchNextPage())}
            className={`${pill} ${FOCUS_RING}`}
          >
            {refused ? copy.tryAgain : copy.showMore}
          </button>
        </div>
      )}
    </section>
  );
}

export function GymClimbsView({ slug, show, go, back }: { slug: string; show: GymShow; go: (href: string) => void; back?: ReactNode }) {
  return (
    <GymShell slug={slug} title={showTitle[show]} go={go} back={back}>
      <Walls slug={slug} go={go}>{(walls) => walls.map((w) => <WallClimbs key={`${w.id}-${show}`} wall={w} show={show} go={go} />)}</Walls>
    </GymShell>
  );
}

export function GymListsView({ slug, go, back }: { slug: string; go: (href: string) => void; back?: ReactNode }) {
  return (
    <GymShell slug={slug} title="Lists" go={go} back={back}>
      <Walls slug={slug} go={go}>
        {(walls) => walls.map((w) => <WallLists key={w.id} wallId={w.id} title={w.name} offline={isOffline()} go={go} />)}
      </Walls>
    </GymShell>
  );
}

const PERIODS = [
  { value: 'month', label: 'This month' },
  { value: 'all', label: 'All time' },
] as const;

function BoardRow({ row, glass }: { row: SprayLeaderboard['rows'][number]; glass: boolean }) {
  // Map-first: a row of the kit's card with the kit's avatar; your row reads "You" (as your comments do), not a purple band.
  const look = glass ? 'px-4' : `border-b border-hair px-4 ${row.you ? 'bg-yours-tint' : ''}`;
  return (
    <li data-board-row={row.rank} data-you={row.you ? '' : undefined} className={`flex min-h-[60px] items-center gap-3 py-2.5 leading-tight ${look}`}>
      <span className="w-7 shrink-0 text-[15px] text-fg-muted tabular-nums">{row.rank}</span>
      {glass ? <AvatarChip name={row.name} size="md" /> : <Avatar name={row.name} you={false} size={36} />}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[16px] font-semibold">{row.you ? 'You' : row.name}</span>
        {row.hardest !== null && <span className="text-[13px] text-fg-muted">Hardest {gradeLabelOf(row.hardest, 'boulder')}</span>}
      </span>
      <span className="shrink-0 text-[16px] font-semibold tabular-nums">
        {row.sends} <span className="sr-only">{row.sends === 1 ? 'send' : 'sends'}</span>
      </span>
    </li>
  );
}

function Board({ slug, period, go }: { slug: string; period: SprayLeaderboardPeriod; go: (href: string) => void }) {
  const q = useSprayLeaderboard(slug, period);
  const glass = useSprayGlass();
  if (signedOut(q.error)) return <SignIn go={go} finish={false} />;
  if (q.data)
    return q.data.rows.length === 0 ? (
      <Quiet><p className="text-[15px] text-fg-muted">{period === 'month' ? 'No sends this month yet.' : 'No spray wall sends yet.'}</p></Quiet>
    ) : (
      <ol className={glass ? `${GLASS_GROUP} mt-3` : undefined}>
        {q.data.rows.map((r) => <BoardRow key={r.rank} row={r} glass={glass} />)}
      </ol>
    );
  if (q.isPending) return <Loading>Loading the leaderboard</Loading>;
  return <Failed line="Couldn't load the leaderboard." retry={() => q.refetch()} />;
}

export function GymLeaderboardView({ slug, go, back }: { slug: string; go: (href: string) => void; back?: ReactNode }) {
  const [period, setPeriod] = useState<SprayLeaderboardPeriod>('month');
  const glass = useSprayGlass();
  return (
    <GymShell slug={slug} title="Leaderboard" go={go} back={back}>
      {glass ? (
        // Map-first: the app's one segmented control (design/Segmented), not underlined tabs.
        <div className="flex px-4 pt-2">
          <Segmented label="Period" value={period} options={PERIODS} onChange={setPeriod} />
        </div>
      ) : (
      <UnderlineTabs label="Period" value={period} options={PERIODS} onChange={setPeriod} />
      )}
      <Board slug={slug} period={period} go={go} />
    </GymShell>
  );
}

function useGymRoute(from: '/spray/gym/$slug/climbs' | '/spray/gym/$slug/lists' | '/spray/gym/$slug/leaderboard') {
  const router = useRouter();
  const { slug } = useParams({ from });
  const go = (href: string) => void router.navigate({ href });
  return { slug, go, back: <SprayBack go={go} fallback={`/gym/${encodeURIComponent(slug)}`} /> };
}

export function GymClimbsScreen() {
  const show = parseShow(useSearch({ from: '/spray/gym/$slug/climbs' }).show);
  return <GymClimbsView {...useGymRoute('/spray/gym/$slug/climbs')} show={show} />;
}

export function GymListsScreen() {
  return <GymListsView {...useGymRoute('/spray/gym/$slug/lists')} />;
}

export function GymLeaderboardScreen() {
  return <GymLeaderboardView {...useGymRoute('/spray/gym/$slug/leaderboard')} />;
}
