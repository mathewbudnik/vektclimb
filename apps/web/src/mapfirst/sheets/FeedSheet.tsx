// The feed as a glass sheet over the map (map-first, 2026-12-14). Sends from you and the people you follow, by day,
// with Respect (the fist bump), Congratulate on milestones and the comment counts. A post pushes its session inside
// this sheet (no page, no tab bar); a send in it opens its climb at /climb/$id, which the shell shows as the climb sheet.
// Chrome and rows are the kit's (design/sheetKit.tsx), from the halftone-map mock-up (lab/halftone-map/R7.tsx).
// Crew items are parked (parked.ts), so the sheet has the Following view only.
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { GlassSheet, SheetHeadButton, type Detent } from '../../design/sheetKit';
import { FeedPosts } from '../../feed/glass/FeedPosts';
import { ACCENT, PushIn, Quiet, Retry, SmallTile, TuckLine, useEscape, useSheetScroll } from '../../feed/glass/parts';
import { SessionBody, SessionHead } from '../../feed/glass/SessionView';
import { useMe } from '../../session';

/** /feed with the switch on, until the shell's router opens the sheet itself: closing goes to the map. */
export function FeedSheetPage() {
  const navigate = useNavigate();
  return <FeedSheet onClose={() => void navigate({ to: '/' })} />;
}

export function FeedSheet({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const me = useMe();
  const user = me.data ?? null;
  const [detent, setDetent] = useState<Detent>('full');
  // The session pushed inside the sheet; null shows the feed.
  const [open, setOpen] = useState<string | null>(null);
  const [pushed, setPushed] = useState(false);
  const push = (id: string) => {
    setPushed(true);
    setOpen(id);
  };
  const { anchor, tucked } = useSheetScroll(open);
  useEscape(() => (open ? setOpen(null) : onClose()));

  const header = open ? (
    <SessionHead id={open} onBack={() => setOpen(null)} onClose={onClose} />
  ) : (
    <div className="flex items-start gap-3 px-5 pt-3 pb-1">
      <div className="min-w-0 flex-1">
        <h2 className="type-title">Feed</h2>
        <TuckLine tucked={tucked}>Sends from you and the people you follow</TuckLine>
      </div>
      <div className="flex gap-2 pt-1">
        <SheetHeadButton name="feed-close" icon="close" label="Close" onTap={onClose} />
      </div>
    </div>
  );

  let body;
  if (me.isPending) body = <Quiet busy>Loading the feed</Quiet>;
  else if (me.isError) body = <Retry text="The feed didn't load." onRetry={() => void me.refetch()} />;
  else if (!user || !user.profileComplete)
    body = (
      <div data-feed-signin className="flex flex-col items-start">
        <Quiet>{user ? 'Finish your profile to see sends from people you follow.' : 'Sign in to see sends from people you follow.'}</Quiet>
        <div className="px-5 pt-4">
          <SmallTile name="feed-signin" icon={user ? 'edit' : 'you'} onTap={() => void navigate({ to: '/onboarding' })}>
            {user ? 'Finish profile' : 'Sign in'}
          </SmallTile>
        </div>
      </div>
    );
  else if (open)
    body = (
      <PushIn key={open} dir={1}>
        <SessionBody id={open} onClimb={(id) => void navigate({ to: '/climb/$id', params: { id } })} />
      </PushIn>
    );
  else
    body = (
      <PushIn key="feed" dir={-1} skip={!pushed}>
        <FeedPosts meId={user.id} onOpen={push} />
      </PushIn>
    );

  return (
    <GlassSheet name="feed" detent={detent} setDetent={setDetent} onClose={onClose} header={header} accent={ACCENT}>
      <div ref={anchor} data-feed-sheet={open ? 'session' : 'feed'}>
        {body}
      </div>
    </GlassSheet>
  );
}
