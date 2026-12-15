// The inbox sheet, opened over the map (map-first): notifications and comments as rows, newest first, the new ones
// (unread when the sheet opened) in their own group with a dot. Opening the sheet marks everything read, as the old
// page did. A comment or reply pushes its thread inside the sheet; anything else with a place in the app goes there.
// Chrome and rows are the sheet kit's (design/sheetKit.tsx, from lab/halftone-map/R7.tsx).
import type { InboxItem } from '@vekt/shared';
import { useRouter } from '@tanstack/react-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { haptics } from '../../design/haptics';
import { RemixIcon } from '../../design/remixIcons';
import { GlassSheet, SheetRows, type Detent } from '../../design/sheetKit';
import { KIND_ICON, relativeTime } from '../../inbox/copy';
import { rowAction, splitNew, type ThreadTarget } from '../../inbox/sheetModel';
import { Thread } from '../../inbox/Thread';
import { useInbox, useMarkSeen } from '../../inbox/useInbox';
import { useMe } from '../../session';
import { FillButton, GroupLabel, PageText } from '../../settings/rows';
import { StackHeader, StackPage, usePageStack } from '../../settings/sheetStack';

type Page = { kind: 'list' } | { kind: 'thread'; target: ThreadTarget };
const pageId = (p: Page) => (p.kind === 'list' ? 'list' : `thread:${p.target.type}:${p.target.id}`);

/** The light under the finger, as the kit's rows do it (design/glass.css .vekt-glass-row). */
const rowLight = {
  onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--px', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--py', `${e.clientY - r.top}px`);
    e.currentTarget.dataset.pressed = '1';
  },
  onPointerUp: (e: React.PointerEvent<HTMLElement>) => delete e.currentTarget.dataset.pressed,
  onPointerLeave: (e: React.PointerEvent<HTMLElement>) => delete e.currentTarget.dataset.pressed,
  onPointerCancel: (e: React.PointerEvent<HTMLElement>) => delete e.currentTarget.dataset.pressed,
};

function InboxRow({ item, unread, now, onTap }: { item: InboxItem; unread: boolean; now: number; onTap?: () => void }) {
  const action = rowAction(item);
  const inner = (
    <>
      {unread && <span aria-hidden data-unread className="absolute top-[26px] left-[7px] size-[7px] rounded-full bg-[#79c1b4]" />}
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-white/[0.08]">
        <RemixIcon name={KIND_ICON[item.kind]} className="size-[18px] text-[#D9D8DE]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          {unread && <span className="sr-only">Unread. </span>}
          <span className={`min-w-0 flex-1 text-[16px] leading-[1.3] ${unread ? 'font-semibold' : ''}`}>{item.title}</span>
          <time dateTime={new Date(item.at).toISOString()} className="shrink-0 text-[13px] text-[#8E8D95] tabular-nums">
            {relativeTime(item.at, now)}
          </time>
        </span>
        {item.detail && <span className="mt-0.5 line-clamp-2 block text-[14px] leading-[1.35] text-[#9A99A2]">{item.detail}</span>}
        {item.cta && action.kind === 'link' && (
          <span data-inbox-cta className="mt-1 block text-[14px] font-semibold text-[#79c1b4]">
            {item.cta}
          </span>
        )}
      </span>
      {action.kind !== 'none' && <RemixIcon name="arrowRightS" className="mt-2 size-5 shrink-0 text-[#6F6E76]" />}
    </>
  );
  const row = 'relative flex w-full items-start gap-3 py-3 pr-3 pl-5 text-left';
  return action.kind === 'none' || !onTap ? (
    <div data-inbox-item={item.kind} data-inbox-unread={unread || undefined} className={row}>
      {inner}
    </div>
  ) : (
    <button
      type="button"
      data-inbox-item={item.kind}
      data-inbox-unread={unread || undefined}
      onClick={onTap}
      {...rowLight}
      className={`vekt-glass-row cursor-pointer active:bg-white/[0.05] ${row}`}
    >
      {inner}
    </button>
  );
}

export function InboxSheet({ onClose }: { onClose: () => void }) {
  const [detent, setDetent] = useState<Detent>('full');
  const stack = usePageStack<Page>({ kind: 'list' });
  const router = useRouter();
  const me = useMe();
  const ready = me.data?.profileComplete === true;
  const inbox = useInbox(ready);
  const markSeen = useMarkSeen();
  const [now] = useState(() => Date.now());
  // How many were unread when the sheet opened: they stay "new" while it is open, after the server marks them read.
  const [newCount, setNewCount] = useState<number | null>(null);
  const marked = useRef(false);

  useEffect(() => {
    if (!inbox.data || newCount !== null) return;
    setNewCount(inbox.data.unread);
    if (inbox.data.unread > 0 && !marked.current) {
      marked.current = true;
      void markSeen();
    }
  }, [inbox.data, newCount, markSeen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      if (stack.depth > 0) stack.pop();
      else onClose();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [stack, onClose]);

  /** The place an item points at (a wall, a session, a climber): the host swaps in that sheet, or the page opens; Back returns here. */
  const go = (href: string) => void router.navigate({ href });

  const tap = (item: InboxItem) => {
    const a = rowAction(item);
    if (a.kind === 'none') return undefined;
    return () => {
      haptics.selectionChanged();
      if (a.kind === 'thread') stack.push({ kind: 'thread', target: a.target });
      else go(a.href);
    };
  };

  let body: ReactNode;
  const page = stack.page;
  if (page.kind === 'thread') body = <Thread target={page.target} go={go} now={now} />;
  else if (me.isPending) body = <PageText muted>Loading notifications</PageText>;
  else if (me.isError) body = <Retry onTap={() => void me.refetch()} />;
  else if (!me.data)
    body = (
      <Prompt line="Sign in to see comments, follows, new sets and the walls you lose." action="Sign in" onTap={() => go('/onboarding')} />
    );
  else if (!ready) body = <Prompt line="Pick a name and finish setting up to see your notifications." action="Finish setting up" onTap={() => go('/onboarding')} />;
  else if (inbox.isError) body = <Retry onTap={() => void inbox.refetch()} />;
  else if (!inbox.data) body = <PageText muted>Loading notifications</PageText>;
  else if (inbox.data.items.length === 0)
    body = (
      <div data-inbox-empty>
        <div className="vekt-photo mx-4 mt-4 h-[168px] rounded-[20px]" data-photo="hand-edge">
          <i style={{ backgroundPosition: '50% 40%' }} />
        </div>
        <p className="mx-5 mt-4 text-[17px] font-semibold">Nothing yet</p>
        <p className="mx-5 mt-1 text-[15px] leading-[1.45] text-[#9A99A2]">Comments, follows, new sets and the walls you lose show up here.</p>
      </div>
    );
  else {
    const { fresh, earlier } = splitNew(inbox.data.items, newCount ?? inbox.data.unread);
    body = (
      <div data-inbox-sheet-list className="pb-4">
        {fresh.length > 0 && (
          <>
            <GroupLabel>New</GroupLabel>
            <SheetRows>
              {fresh.map((i) => (
                <InboxRow key={i.id} item={i} unread now={now} onTap={tap(i)} />
              ))}
            </SheetRows>
          </>
        )}
        {earlier.length > 0 && (
          <>
            <GroupLabel>{fresh.length > 0 ? 'Earlier' : 'Notifications'}</GroupLabel>
            <SheetRows>
              {earlier.map((i) => (
                <InboxRow key={i.id} item={i} unread={false} now={now} onTap={tap(i)} />
              ))}
            </SheetRows>
          </>
        )}
      </div>
    );
  }

  return (
    <GlassSheet
      name="inbox"
      detent={detent}
      setDetent={setDetent}
      onClose={onClose}
      header={<StackHeader title={page.kind === 'list' ? 'Inbox' : 'Comments'} onBack={stack.depth > 0 ? stack.pop : undefined} onClose={onClose} />}
    >
      <StackPage id={pageId(page)} dir={stack.dir}>
        {body}
      </StackPage>
    </GlassSheet>
  );
}

function Prompt({ line, action, onTap }: { line: string; action: string; onTap: () => void }) {
  return (
    <div className="mx-4 mt-5 flex flex-col gap-4">
      <p className="px-1 text-[16px] leading-[1.45]">{line}</p>
      <FillButton onTap={onTap} name="inbox-sign-in" className="w-full">
        {action}
      </FillButton>
    </div>
  );
}

function Retry({ onTap }: { onTap: () => void }) {
  return (
    <div role="alert" data-retry className="mx-4 mt-5 flex flex-col gap-3">
      <p className="px-1 text-[15px] font-semibold">Could not load notifications.</p>
      <FillButton plain onTap={onTap} name="retry" className="w-full">
        Try again
      </FillButton>
    </div>
  );
}
