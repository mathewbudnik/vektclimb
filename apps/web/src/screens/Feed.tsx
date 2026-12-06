// The Feed (replaces Crew): Following, Crew or This gym, newest first, ending when you are caught up.
// Everything in it comes from climbing; nobody writes a post (spec, "The feed's one rule").
import { Link, useRouter, useRouterState, useSearch } from '@tanstack/react-router';
import { FEED_VIEWS, type FeedCard, type FeedView } from '@vekt/shared';
import { useState, type ReactNode } from 'react';
import { Frame } from '../design/Frame';
import { Segmented } from '../design/Segmented';
import { InboxBell } from '../inbox/InboxBell';
import { useMe } from '../session';
import { CrewJoin } from '../feed/CrewJoin';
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

const action = 'vekt-press inline-flex min-h-11 items-center self-start text-[16px] font-semibold underline underline-offset-4 disabled:no-underline disabled:opacity-40';
const quiet = 'text-[14px] text-fg-muted';

function Card({ card, view, now, meId, go }: { card: FeedCard; view: FeedView; now: number; meId: string | null; go: (href: string) => void }) {
  switch (card.type) {
    case 'session':
      return <SessionCard card={card} view={view} now={now} />;
    case 'together':
      return <TogetherCard card={card} view={view} now={now} meId={meId} />;
    case 'raid':
      return <RaidCard card={card} view={view} now={now} go={go} />;
    case 'milestone':
      return <MilestoneCard card={card} view={view} now={now} meId={meId} />;
    case 'night':
      return <NightCard card={card} view={view} now={now} />;
    case 'newSet':
      return <NewSetCard card={card} view={view} now={now} />;
    case 'week':
      return <WeekCard card={card} view={view} now={now} />;
  }
}

/** One view's cards, its paging and its ending. Router-free: links go through `go`. */
export function FeedList({ view, meId, go }: { view: FeedView; meId: string | null; go: (href: string) => void }) {
  const feed = useFeed(view);
  const [now] = useState(() => Date.now());

  if (feed.isPending) return <p className={quiet} aria-busy="true">Loading the feed</p>;
  if (feed.isError)
    return (
      <div role="alert" className="flex flex-col items-start gap-2">
        <p className="text-[17px] font-bold">Could not load the feed.</p>
        <button type="button" onClick={() => void feed.refetch()} className={action}>
          Try again
        </button>
      </div>
    );

  const pages = feed.data.pages;
  const last = pages[pages.length - 1];
  const suggestions = pages[0]?.suggestions ?? null;
  const cards = pages.flatMap((p) => p.cards);

  return (
    <>
      {suggestions !== null && (
        <section data-feed-empty className="flex flex-col gap-2">
          <h2 className="text-[17px] font-bold">You don't follow anyone yet</h2>
          <Suggestions people={suggestions} />
        </section>
      )}
      <ul data-feed-cards className="flex flex-col gap-4">
        {cards.map((c) => (
          <li key={c.id}>
            <Card card={c} view={view} now={now} meId={meId} go={go} />
          </li>
        ))}
      </ul>
      {last?.caughtUp ? (
        <p data-feed-end className="py-4 text-center text-[15px] font-semibold text-fg-muted">
          That's the last four weeks. Go climb.
        </p>
      ) : (
        feed.hasNextPage && (
          <button
            type="button"
            data-feed-older
            disabled={feed.isFetchingNextPage}
            onClick={() => void feed.fetchNextPage()}
            className="vekt-press min-h-11 self-center rounded-full border border-hair-strong px-5 text-[15px] font-semibold disabled:opacity-40"
          >
            Show older
          </button>
        )
      )}
    </>
  );
}

function Body({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-4 lg:py-8">{children}</div>;
}

export function FeedScreen() {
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
  else if (me.isError)
    body = (
      <div role="alert" className="flex flex-col items-start gap-2">
        <p className="text-[17px] font-bold">Could not load the feed.</p>
        <button type="button" onClick={() => void me.refetch()} className={action}>
          Try again
        </button>
      </div>
    );
  else if (!user || !user.profileComplete)
    body = (
      <Link to="/onboarding" className={action}>
        {user ? 'Finish profile' : 'Sign in'}
      </Link>
    );
  else
    body = (
      <>
        <Segmented label="Feed views" value={view} options={OPTIONS} onChange={setView} dataAttr={{ 'data-feed-view': view }} />
        {view === 'crew' && user.crewId === null ? <CrewJoin /> : <FeedList view={view} meId={user.id} go={go} />}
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
