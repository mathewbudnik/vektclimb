// The Feed (replaces Crew): Following, Crew or This gym, newest first, ending when you are caught up.
// Everything in it comes from climbing; nobody writes a post (spec, "The feed's one rule").
import { Link, useRouter, useRouterState, useSearch } from '@tanstack/react-router';
import { FEED_VIEWS, type FeedCard, type FeedView } from '@vekt/shared';
import { useState, type ReactNode } from 'react';
import { Frame } from '../design/Frame';
import { PhotoHeader } from '../design/Photo';
import { InboxBell } from '../inbox/InboxBell';
import { mapFirstOn } from '../map/mapFirst';
import { FeedSheetPage } from '../mapfirst/sheets/FeedSheet';
import { useMe } from '../session';
import { Checklist } from '../feed/Checklist';
import { CrewJoin } from '../feed/CrewJoin';
import { UnderlineTabs } from '../feed/Tabs';
import { pill } from '../feed/cards/parts';
import { MilestoneCard } from '../feed/cards/MilestoneCard';
import { NewSetCard } from '../feed/cards/NewSetCard';
import { NightCard } from '../feed/cards/NightCard';
import { RaidCard } from '../feed/cards/RaidCard';
import { SessionCard } from '../feed/cards/SessionCard';
import { TogetherCard } from '../feed/cards/TogetherCard';
import { WeekCard } from '../feed/cards/WeekCard';
import { Suggestions } from '../feed/Suggestions';
import { useFeed } from '../feed/useFeed';

const VIEW_KEY = 'vekt.feedView';
const OPTIONS: readonly { value: FeedView; label: string }[] = [
  { value: 'following', label: 'Following' },
  { value: 'crew', label: 'Crew' },
  { value: 'gym', label: 'This gym' },
];
const isFeedView = (v: unknown): v is FeedView => (FEED_VIEWS as readonly unknown[]).includes(v);

/** The remembered view. Storage can be blocked, so every access is wrapped; the first visit opens Following. */
export function readFeedView(): FeedView {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    return isFeedView(v) ? v : 'following';
  } catch {
    return 'following';
  }
}

function writeFeedView(view: FeedView): void {
  try {
    localStorage.setItem(VIEW_KEY, view);
  } catch {
    // Not remembered; the view still holds for this visit.
  }
}

const quiet = 'px-4 py-4 text-[15px] text-fg-muted';
/** The 8 px tile band between cards and sections (Strava pass). */
const band = 'border-b-8 border-tile';

function Card({ card, view, now, meId, meName, go }: { card: FeedCard; view: FeedView; now: number; meId: string | null; meName: string; go: (href: string) => void }) {
  switch (card.type) {
    case 'session':
      return <SessionCard card={card} view={view} now={now} go={go} />;
    case 'together':
      return <TogetherCard card={card} view={view} now={now} meId={meId} go={go} />;
    case 'raid':
      return <RaidCard card={card} view={view} now={now} go={go} />;
    case 'milestone':
      return <MilestoneCard card={card} view={view} now={now} meId={meId} go={go} />;
    case 'night':
      return <NightCard card={card} view={view} now={now} />;
    case 'newSet':
      return <NewSetCard card={card} view={view} now={now} />;
    case 'week':
      return <WeekCard card={card} view={view} now={now} meName={meName} />;
  }
}

function LoadError({ retry }: { retry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-3 px-4 py-6">
      <p className="text-[17px] font-semibold">Could not load the feed.</p>
      <button type="button" onClick={retry} className={pill}>
        Try again
      </button>
    </div>
  );
}

/** One view's cards, its paging and its ending. Router-free: links go through `go`. */
export function FeedList({ view, meId, meName = 'You', go }: { view: FeedView; meId: string | null; meName?: string; go: (href: string) => void }) {
  const feed = useFeed(view);
  const [now] = useState(() => Date.now());

  if (feed.isPending) return <p className={quiet} aria-busy="true">Loading the feed</p>;
  if (feed.isError) return <LoadError retry={() => void feed.refetch()} />;

  const pages = feed.data.pages;
  const last = pages[pages.length - 1];
  const suggestions = pages[0]?.suggestions ?? null;
  const cards = pages.flatMap((p) => p.cards);

  return (
    <>
      {suggestions !== null && (
        <section data-feed-empty className={`flex flex-col ${band}`}>
          <PhotoHeader photo="hand-edge" className="h-[220px]" />
          <h2 className="px-4 pt-4 pb-1 text-[15px] font-semibold">You don't follow anyone yet</h2>
          <Suggestions people={suggestions} />
        </section>
      )}
      <ul data-feed-cards className="flex flex-col">
        {cards.map((c) => (
          <li key={c.id} className={band}>
            <Card card={c} view={view} now={now} meId={meId} meName={meName} go={go} />
          </li>
        ))}
      </ul>
      {last?.caughtUp ? (
        <p data-feed-end className="px-4 py-6 text-center text-[15px] text-fg-muted">
          That's the last four weeks. Go climb.
        </p>
      ) : (
        feed.hasNextPage && (
          <button
            type="button"
            data-feed-older
            disabled={feed.isFetchingNextPage}
            onClick={() => void feed.fetchNextPage()}
            className={`${pill} my-5 self-center px-5`}
          >
            Show older
          </button>
        )
      )}
    </>
  );
}

function Body({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex w-full max-w-xl flex-col lg:py-4">{children}</div>;
}

/**
 * Map-first (switch on): the Following feed is a sheet over the map, shown in place here. Crew and This gym keep the
 * page (crews are parked; nothing in map-first links there). Switch off: the page as before.
 */
export function FeedScreen() {
  const search = useSearch({ strict: false }) as { view?: unknown };
  if (mapFirstOn() && (search.view === undefined || search.view === 'following')) return <FeedSheetPage />;
  return <FeedPage />;
}

function FeedPage() {
  const me = useMe();
  const user = me.data ?? undefined;
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // The URL wins; without one the remembered view holds.
  const search = useSearch({ strict: false }) as { view?: unknown };
  const [remembered, setRemembered] = useState(readFeedView);
  const view: FeedView = isFeedView(search.view) ? search.view : remembered;
  const setView = (next: FeedView) => {
    writeFeedView(next);
    setRemembered(next);
    void router.navigate({ href: `${pathname}?view=${next}`, replace: true });
  };
  const go = (href: string) => void router.navigate({ href });

  let body: ReactNode;
  if (me.isPending) body = <p className={quiet} aria-busy="true">Loading the feed</p>;
  else if (me.isError) body = <LoadError retry={() => void me.refetch()} />;
  else if (!user || !user.profileComplete)
    body = (
      <div className="flex flex-col items-start gap-3 px-4 py-6">
        <Link to="/onboarding" className="vekt-cta text-[15px]">
          {user ? 'Finish profile' : 'Sign in'}
        </Link>
      </div>
    );
  else
    body = (
      <>
        <Checklist meId={user.id} showName={user.showName} onFollow={() => setView('following')} go={go} />
        <UnderlineTabs label="Feed views" value={view} options={OPTIONS} onChange={setView} dataAttr={{ 'data-feed-view': view }} />
        {view === 'crew' && user.crewId === null ? <CrewJoin /> : <FeedList view={view} meId={user.id} meName={user.displayName} go={go} />}
      </>
    );

  return (
    <Frame title="Feed" action={<InboxBell />}>
      <div className="absolute inset-0 overflow-y-auto">
        <Body>{body}</Body>
      </div>
    </Frame>
  );
}
