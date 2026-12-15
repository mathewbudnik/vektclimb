// The feed as a glass sheet over the map (map-first, 2026-12-14). Sends from you and the people you follow, by day,
// with Respect (the fist bump), Congratulate on milestones and the comment counts. A post pushes its session inside
// this sheet (the one session screen, feed/glass/SessionView.tsx; no page, no tab bar), and Report or Block push from
// the session; a send in it opens its climb at /climb/$id, which the shell shows as the climb sheet. A climber's initial
// on a post, or their row on a session, goes to /climber/$id: the shell opens their profile sheet.
// Chrome and rows are the kit's (design/sheetKit.tsx), from the halftone-map mock-up (lab/halftone-map/R7.tsx).
// Crew items are parked (parked.ts), so the sheet has the Following view only.
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate, useRouter } from '@tanstack/react-router';
import { useState } from 'react';
import { GlassSheet, SheetHeadButton, type Detent } from '../../design/sheetKit';
import { FeedPosts } from '../../feed/glass/FeedPosts';
import { ACCENT, PushedHead, PushIn, Quiet, Retry, SmallTile, TuckLine, useEscape, useSheetScroll } from '../../feed/glass/parts';
import { SafetyBody, safetyHead, type Safety } from '../../feed/glass/SafetyPage';
import { SessionBody, SessionHead } from '../../feed/glass/SessionView';
import { onboardingHref } from '../../screens/Onboarding';
import { useMe } from '../../session';
import { sessionDetailKey } from '../../sessions/useSessionDetail';

/** /feed with the switch on, until the shell's router opens the sheet itself: closing goes to the map. */
export function FeedSheetPage() {
  const navigate = useNavigate();
  return <FeedSheet onClose={() => void navigate({ to: '/' })} />;
}

export function FeedSheet({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe();
  const user = me.data ?? null;
  const [detent, setDetent] = useState<Detent>('full');
  // The session pushed inside the sheet (null shows the feed), and a report or block pushed from it.
  const [open, setOpen] = useState<string | null>(null);
  const [safety, setSafety] = useState<Safety | null>(null);
  const [pushed, setPushed] = useState(false);
  const [dir, setDir] = useState<1 | -1>(1);
  const push = (id: string) => {
    setPushed(true);
    setDir(1);
    setOpen(id);
  };
  const report = (s: Safety) => {
    setDir(1);
    setSafety(s);
  };
  const back = () => {
    setDir(-1);
    if (safety) setSafety(null);
    else setOpen(null);
  };
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['feed'] });
    if (open) void qc.invalidateQueries({ queryKey: sessionDetailKey(open) });
  };
  const toPerson = (id: string) => void navigate({ to: '/climber/$id', params: { id } });
  const { anchor, tucked } = useSheetScroll(open ? (safety ? `${open}/safety` : open) : '');
  useEscape(() => (open ? back() : onClose()));

  const header = safety ? (
    <PushedHead {...safetyHead(safety)} backLabel="Back to the session" onBack={back} onClose={onClose} />
  ) : open ? (
    <SessionHead id={open} onBack={back} backLabel="Back to the feed" onClose={onClose} onSafety={report} />
  ) : (
    <div className="flex items-start gap-3 px-5 pt-3 pb-1">
      <div className="min-w-0 flex-1">
        <h2 className="type-title">Feed</h2>
        <TuckLine tucked={tucked}>Sends from you and the people you follow</TuckLine>
      </div>
      <div className="flex gap-2 pt-1">
        <SheetHeadButton name="close" icon="close" label="Close" onTap={onClose} />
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
          <SmallTile name="feed-signin" icon={user ? 'edit' : 'you'} onTap={() => void navigate({ href: onboardingHref(`${router.state.location.pathname}${router.state.location.searchStr}`) })}>
            {user ? 'Finish profile' : 'Sign in'}
          </SmallTile>
        </div>
      </div>
    );
  else if (open && safety)
    body = (
      <PushIn key="safety" dir={1}>
        <SafetyBody safety={safety} onStep={setSafety} onSent={refresh} onBack={back} />
      </PushIn>
    );
  else if (open)
    body = (
      <PushIn key={open} dir={dir}>
        <SessionBody
          id={open}
          onClimb={(id) => void navigate({ to: '/climb/$id', params: { id } })}
          onSafety={report}
          onPerson={toPerson}
          onProblem={(href) => void navigate({ href })}
          // A send change that empties the session goes back to the feed; one that moves its only send opens that day.
          onLeave={(where) => (where === 'back' ? back() : setOpen(where.to))}
        />
      </PushIn>
    );
  else
    body = (
      <PushIn key="feed" dir={-1} skip={!pushed}>
        <FeedPosts meId={user.id} onOpen={push} onPerson={toPerson} />
      </PushIn>
    );

  return (
    <GlassSheet name="feed" detent={detent} setDetent={setDetent} onClose={onClose} header={header} accent={ACCENT}>
      <div ref={anchor} data-feed-sheet={safety ? 'safety' : open ? 'session' : 'feed'}>
        {body}
      </div>
    </GlassSheet>
  );
}
