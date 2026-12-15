// Notifications: Strava's list. Newest first, one row per event, everything marked seen on open.
import { Link, useRouter } from '@tanstack/react-router';
import type { InboxItem } from '@vekt/shared';
import { useEffect, useState, type ReactNode } from 'react';
import { Frame } from '../design/Frame';
import { RemixIcon } from '../design/remixIcons';
import { KIND_ICON, relativeTime } from '../inbox/copy';
import { useInbox, useMarkSeen } from '../inbox/useInbox';
import { useMe } from '../session';
import { Lede } from './Stage';

const action = 'vekt-press inline-flex min-h-11 items-center self-start text-[16px] font-semibold underline underline-offset-4';

function BackButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label="Back"
      onClick={() => (window.history.length > 1 ? router.history.back() : void router.navigate({ to: '/' }))}
      className="vekt-press grid size-11 place-items-center"
    >
      <RemixIcon name="arrowLeftS" className="size-6" />
    </button>
  );
}

function Row({ item, now }: { item: InboxItem; now: number }) {
  const router = useRouter();
  const inner = (
    <>
      <RemixIcon name={KIND_ICON[item.kind]} className="mt-0.5 size-6 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-[16px] leading-[1.3] font-semibold">{item.title}</p>
        {item.detail && <p className="text-[14px] leading-[1.3] text-fg-muted">{item.detail}</p>}
        {item.cta && item.href && (
          <span data-inbox-cta className="mt-2 inline-flex h-10 items-center rounded-full bg-indigo px-4 text-[15px] font-semibold text-on-accent">
            {item.cta}
          </span>
        )}
      </div>
      <time dateTime={new Date(item.at).toISOString()} className="shrink-0 pt-0.5 text-[12px] tabular-nums text-fg-muted">
        {relativeTime(item.at, now)}
      </time>
      {item.href && !item.cta && <RemixIcon name="arrowRightS" className="mt-0.5 size-5 shrink-0 text-fg-muted" />}
    </>
  );
  const row = 'flex min-h-14 items-start gap-3 px-4 py-3 lg:px-8';
  const href = item.href;
  return (
    <li data-inbox-item={item.kind} className="border-b border-hair">
      {href ? (
        // A real link (opens in a new tab too); a plain click stays in the app.
        <a
          href={href}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            void router.navigate({ href });
          }}
          className={`vekt-press ${row}`}
        >
          {inner}
        </a>
      ) : (
        <div className={row}>{inner}</div>
      )}
    </li>
  );
}

export function InboxScreen() {
  const me = useMe();
  const signedIn = me.data?.profileComplete === true;
  const inbox = useInbox(signedIn);
  const markSeen = useMarkSeen();
  const [now] = useState(() => Date.now());
  const unread = inbox.data?.unread ?? 0;

  // Opening the list is what marks it read.
  useEffect(() => {
    if (unread > 0) void markSeen();
  }, [unread]); // eslint-disable-line react-hooks/exhaustive-deps

  let body: ReactNode;
  if (me.isPending) body = <p className="p-4 text-[14px] text-fg-muted" aria-busy="true">Loading notifications</p>;
  else if (me.isError)
    body = <Retry onRetry={() => void me.refetch()} />;
  else if (!me.data)
    body = (
      <div className="flex flex-col gap-4 px-4 py-6 lg:px-8 lg:py-10">
        <Lede>Sign in to see the walls you lose, new sets, league results and crew sends.</Lede>
        <Link to="/onboarding" className={action}>
          Sign in
        </Link>
      </div>
    );
  else if (!signedIn)
    body = (
      <div className="flex flex-col gap-4 px-4 py-6 lg:px-8 lg:py-10">
        <Lede>Pick a name and finish setting up to see the walls you lose, new sets, league results and crew sends.</Lede>
        <Link to="/onboarding" className={action}>
          Finish setting up
        </Link>
      </div>
    );
  else if (inbox.isError) body = <Retry onRetry={() => void inbox.refetch()} />;
  else if (!inbox.data) body = <p className="p-4 text-[14px] text-fg-muted" aria-busy="true">Loading notifications</p>;
  else if (inbox.data.items.length === 0)
    body = (
      <div data-inbox-empty className="flex flex-col gap-3 px-4 py-6 lg:px-8 lg:py-10">
        <Lede>Nothing yet. Walls you lose, new sets, league results and crew sends show up here.</Lede>
      </div>
    );
  else
    body = (
      <ul data-inbox-list className="border-t border-hair lg:mx-8 lg:mt-6 lg:max-w-[720px]">
        {inbox.data.items.map((i) => (
          <Row key={i.id} item={i} now={now} />
        ))}
      </ul>
    );

  return (
    <Frame title="Notifications" back={<BackButton />}>
      <div className="absolute inset-0 overflow-y-auto">{body}</div>
    </Frame>
  );
}

function Retry({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" data-retry className="flex flex-col items-start gap-2 px-4 py-6 lg:px-8 lg:py-10">
      <p className="text-[20px] leading-[1.2] font-semibold">Could not load notifications.</p>
      <button type="button" onClick={onRetry} className={action}>
        Try again
      </button>
    </div>
  );
}
