// The one GlassSheet behind the You, profile and session sheets, with a stack of pages inside it (Apple Maps: a place
// opened from a list takes over the card, Back returns). The You sheet's Sessions row pushes your sessions, grades and
// stats; a session row pushes the one session screen (feed/glass/SessionView.tsx); Report and Block on a session push
// their steps. A climber tapped on a session goes to /climber/$id, their profile as its own sheet, or Back down this
// stack when their profile is already under the session. Never a sheet opened over a sheet.
// Pages under the top one stay mounted, hidden, so each keeps what it was showing (the Climber DNA unravelled, a Show
// all) and Back puts it where it was scrolled. Escape steps back a page before the sheet closes, as the climb and feed
// sheets do. Scrolling a page down folds the header's second line away (adaptive chrome). Signed out (or with the
// profile not finished), each of these sheets opens at half height: it holds one line and one pill.
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { motion, useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { GlassSheet, SHEET_PAGE_SPRING, type Detent } from '../design/sheetKit';
import { PeoplePage } from '../climber/SocialPages';
import type { FollowSide } from '../climber/social';
import { PushedHead } from '../feed/glass/parts';
import { SafetyBody, safetyHead, type Safety } from '../feed/glass/SafetyPage';
import { SessionBody, SessionHead, type SessionLeave } from '../feed/glass/SessionView';
import { useMe } from '../session';
import { ProfileBody, ProfileHeader, SessionsBody, SessionsHeader } from './ProfilePage';
import { CrewGoalPage, CrewHead, CrewPage } from '../crew/CrewPage';
import { useOneTap } from '../design/oneTap';
import { PausePage, StreakPage } from '../streak/StreakPage';
import { TERRITORY_GAME } from '../territoryGame';
import { PageHeader } from './sheetParts';
import { fieldKeepsEscape } from '../design/escape';
import { keptPages, useBackLayers } from '../map/backLayers';

/** A page in the stack. A profile page remembers whether its session list was opened in full. */
export type SheetPage =
  | { kind: 'profile'; userId?: string; allSessions?: boolean; allSends?: boolean }
  | { kind: 'people'; userId: string; side: FollowSide }
  | { kind: 'sessions' }
  | { kind: 'streak' }
  | { kind: 'pause' }
  /** The climber's crew, or how to start or join one. `code`: an invite link was opened. */
  | { kind: 'crew'; code?: string }
  | { kind: 'crew-goal' }
  | { kind: 'session'; id: string }
  | { kind: 'safety'; safety: Safety };

/** A page's identity: a report's next step (report, then block) is the same page. */
function pageKey(p: SheetPage): string {
  if (p.kind === 'profile') return `profile:${p.userId ?? 'me'}`;
  if (p.kind === 'people') return `${p.side}:${p.userId}`;
  if (p.kind === 'session') return `session:${p.id}`;
  if (p.kind === 'safety') return `safety:${p.safety.kind}:${p.safety.id}`;
  return p.kind;
}

/** What Back on a session returns to, for its label. */
function backTo(under: SheetPage | undefined): string {
  if (under?.kind === 'profile') return under.userId === undefined ? 'Back to your profile' : 'Back to their profile';
  if (under?.kind === 'sessions') return 'Back to your sessions';
  return 'Back';
}

/** A page under the top one: laid out as it was (so its helix keeps its size), taking no room, not seen or read. */
const UNDER: CSSProperties = { position: 'absolute', top: 0, left: 0, right: 0, height: 0, overflow: 'hidden', visibility: 'hidden', pointerEvents: 'none' };
const ON_TOP: CSSProperties = { position: 'relative', height: 'auto', overflow: 'visible', visibility: 'visible', pointerEvents: 'auto' };

/** The box a GlassSheet scrolls its children in. */
function scrollerOf(el: HTMLElement | null): HTMLElement | null {
  for (let n = el?.parentElement ?? null; n; n = n.parentElement) {
    const y = getComputedStyle(n).overflowY;
    if (y === 'auto' || y === 'scroll') return n;
  }
  return null;
}

/** Signed out, or signed in with the profile not finished: the sheet (you, a climber, a session) has one line and a pill to show. */
const outside = (me: ReturnType<typeof useMe>) => me.isSuccess && me.data?.profileComplete !== true;

/** `then`: a page already pushed on the first one when the sheet opens (an invite link's crew page). */
export function SheetPages({ name, first, then, startDetent, onClose }: { name: string; first: SheetPage; then?: SheetPage; startDetent: Detent; onClose: () => void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe();
  useOneTap(TERRITORY_GAME);
  const reduced = useReducedMotion() ?? false;
  const [detent, setDetentNow] = useState<Detent>(() => (outside(me) ? 'half' : startDetent));
  // Once the climber has dragged the sheet, it stays where they put it.
  const dragged = useRef(false);
  const setDetent = useCallback((d: Detent) => {
    dragged.current = true;
    setDetentNow(d);
  }, []);
  const signedOutNow = outside(me);
  useEffect(() => {
    if (signedOutNow && !dragged.current) setDetentNow('half');
  }, [signedOutNow]);

  // Opened again on one of its page entries (Back from a climb opened off a pushed page), it opens on the pages it had.
  const [stack, setStack] = useState<SheetPage[]>(() => [first, ...(keptPages<SheetPage>(router.history.location.state, router.history.location.pathname) ?? (then ? [then] : []))]);
  const [collapsed, setCollapsed] = useState(false);
  // Scroll of each page under the top one, by depth, so Back lands where the climber left it.
  const saved = useRef<number[]>([]);
  const probe = useRef<HTMLSpanElement>(null);
  // The pages' box. The page in view is found in it by attribute: a motion.div keeps the ref it mounted with, so a ref
  // passed only to the top page would be left empty after a Back.
  const pages = useRef<HTMLDivElement>(null);
  const page = stack[stack.length - 1]!;
  const depth = stack.length;

  const push = (next: SheetPage) => {
    saved.current[depth - 1] = scrollerOf(probe.current)?.scrollTop ?? 0;
    // A second tap on the row while the page is coming in must not stack the same page twice.
    setStack((s) => (pageKey(s[s.length - 1]!) === pageKey(next) ? s : [...s, next]));
  };
  const pop = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);
  /** Done with a page that answered late: back from it only if it is still the one on top. */
  const popFrom = (kind: SheetPage['kind']) => setStack((s) => (s.length > 1 && s[s.length - 1]!.kind === kind ? s.slice(0, -1) : s));
  const replaceTop = (next: SheetPage) => setStack((s) => [...s.slice(0, -1), next]);
  const back = depth > 1 ? pop : undefined;
  // Each pushed page has its own history entry: the phone's or browser's Back goes one page back, then closes the sheet.
  useBackLayers(depth - 1, (n) => setStack((s) => s.slice(0, Math.max(1, s.length - n))), stack.slice(1));
  const show = (more: { allSessions: true } | { allSends: true }) => setStack((s) => s.map((p, i) => (i === s.length - 1 && p.kind === 'profile' ? { ...p, ...more } : p)));

  // A push starts the new page at the top; Back puts the page under it where it was.
  const lastDepth = useRef(depth);
  useLayoutEffect(() => {
    if (lastDepth.current === depth) return;
    const box = scrollerOf(probe.current);
    if (box) box.scrollTop = depth < lastDepth.current ? (saved.current[depth - 1] ?? 0) : 0;
    lastDepth.current = depth;
  }, [depth]);

  // Escape: with the Climber DNA unravelled on the page in view it is the DNA's (it winds the helix up) and the sheet
  // stays; on a pushed page it steps back, and goes no further (the DNA under it keeps its state). The shell's sheet host
  // closes the sheet on an Escape nobody took (it skips defaultPrevented), and this listener on the document runs before
  // the host's and the DNA's on the window. An open glass menu keeps Escape for itself.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('[data-menu-scrim]') || fieldKeepsEscape(e)) return;
      if (pages.current?.querySelector(':scope > [data-sheet-page]:not([data-page-under]) [data-dna-wind]')) e.preventDefault();
      else if (depth > 1) {
        e.preventDefault();
        e.stopPropagation();
        pop();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [depth, pop]);

  useLayoutEffect(() => {
    const box = scrollerOf(probe.current);
    if (!box) return;
    // Two thresholds, so a scroll resting near one does not flicker the header.
    const onScroll = () => setCollapsed((c) => (c ? box.scrollTop > 8 : box.scrollTop > 40));
    box.addEventListener('scroll', onScroll, { passive: true });
    return () => box.removeEventListener('scroll', onScroll);
  }, []);

  /** A climber on a session: Back down to their profile when it is under this session, else their own sheet. */
  const toPerson = (userId: string) => {
    const at = stack.findIndex((p) => p.kind === 'profile' && p.userId === userId);
    if (at >= 0) setStack((s) => s.slice(0, at + 1));
    else void router.navigate({ to: '/climber/$id', params: { id: userId } });
  };
  /** A send change emptied the session (Back, or close it when it is the sheet's first page) or moved it to a day. */
  const leave = (where: SessionLeave) => {
    if (where === 'back') {
      if (depth > 1) pop();
      else onClose();
    } else if (depth > 1) replaceTop({ kind: 'session', id: where.to });
    else void router.navigate({ to: '/session/$id', params: { id: where.to }, replace: true });
  };
  const toClimb = (id: string) => void router.navigate({ to: '/climb/$id', params: { id } });
  const toSafety = (safety: Safety) => push({ kind: 'safety', safety });

  const header =
    page.kind === 'profile' ? (
      <ProfileHeader userId={page.userId} collapsed={collapsed} onBack={back} onClose={onClose} />
    ) : page.kind === 'sessions' ? (
      <SessionsHeader onBack={pop} onClose={onClose} />
    ) : page.kind === 'streak' ? (
      <PageHeader title="Streak" onBack={pop} backLabel="Back to your profile" onClose={onClose} />
    ) : page.kind === 'pause' ? (
      <PageHeader title="Pause streak" onBack={pop} backLabel="Back to your streak" onClose={onClose} />
    ) : page.kind === 'crew' || page.kind === 'crew-goal' ? (
      <CrewHead goal={page.kind === 'crew-goal'} onBack={pop} onClose={onClose} />
    ) : page.kind === 'people' ? (
      <PushedHead title={page.side === 'followers' ? 'Followers' : 'Following'} backLabel="Back to their profile" onBack={pop} onClose={onClose} />
    ) : page.kind === 'session' ? (
      <SessionHead id={page.id} onBack={back} backLabel={backTo(stack[depth - 2])} onClose={onClose} onSafety={toSafety} />
    ) : (
      <PushedHead {...safetyHead(page.safety)} backLabel="Back to the session" onBack={pop} onClose={onClose} />
    );

  const body = (p: SheetPage): ReactNode => {
    if (p.kind === 'profile')
      return (
        <ProfileBody
          userId={p.userId}
          allSessions={p.allSessions === true}
          allSends={p.allSends === true}
          onShowAll={() => show({ allSessions: true })}
          onSession={(id) => push({ kind: 'session', id })}
          onSessions={() => push({ kind: 'sessions' })}
          onStreak={() => push({ kind: 'streak' })}
          onCrew={() => push({ kind: 'crew' })}
          social={p.userId === undefined ? undefined : { onPeople: (side) => push({ kind: 'people', userId: p.userId!, side }), onClimb: toClimb, onShowSends: () => show({ allSends: true }) }}
        />
      );
    if (p.kind === 'people') return <PeoplePage userId={p.userId} side={p.side} onPerson={(userId) => push({ kind: 'profile', userId })} />;
    if (p.kind === 'sessions') return <SessionsBody onSession={(id) => push({ kind: 'session', id })} />;
    if (p.kind === 'streak') return <StreakPage onPause={() => push({ kind: 'pause' })} />;
    if (p.kind === 'pause') return <PausePage onDone={() => popFrom('pause')} />;
    if (p.kind === 'crew') return <CrewPage code={p.code} onGoal={() => push({ kind: 'crew-goal' })} onPerson={(userId) => push({ kind: 'profile', userId })} onLeft={() => popFrom('crew')} />;
    if (p.kind === 'crew-goal') return <CrewGoalPage onDone={() => popFrom('crew-goal')} />;
    if (p.kind === 'session')
      return (
        <SessionBody
          id={p.id}
          onClimb={toClimb}
          onSafety={toSafety}
          onPerson={toPerson}
          onProblem={(href) => void router.navigate({ href })}
          onLeave={leave}
        />
      );
    return (
      <SafetyBody
        safety={p.safety}
        onStep={(s) => replaceTop({ kind: 'safety', safety: s })}
        onSent={() => {
          void qc.invalidateQueries({ queryKey: ['feed'] });
          void qc.invalidateQueries({ queryKey: ['session'] });
        }}
        onBack={pop}
      />
    );
  };

  const shift = reduced ? 0 : 28;
  return (
    <GlassSheet name={name} detent={detent} setDetent={setDetent} onClose={onClose} header={header}>
      <span ref={probe} aria-hidden className="block h-0" />
      <div ref={pages} className="relative">
        {stack.map((p, i) => {
          const onTop = i === depth - 1;
          return (
            <motion.div
              key={`${i}:${pageKey(p)}`}
              data-sheet-page={i + 1}
              data-page-under={onTop ? undefined : ''}
              aria-hidden={onTop ? undefined : true}
              style={onTop ? ON_TOP : UNDER}
              // A pushed page comes in from the right; Back brings the page under it in from the left. Reduced motion:
              // a fade only. The sheet's first page rides in with the sheet.
              initial={i === 0 ? false : { opacity: 0, x: shift }}
              animate={onTop ? { opacity: 1, x: 0, transition: reduced ? { duration: 0.12 } : SHEET_PAGE_SPRING } : { opacity: 0, x: -shift, transition: { duration: 0 } }}
            >
              {body(p)}
            </motion.div>
          );
        })}
      </div>
    </GlassSheet>
  );
}
