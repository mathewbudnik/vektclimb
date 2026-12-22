// The setter app's frame, in the glass kit. On a phone (owner 2026-12-17, the corner buttons: "clean, minimalist buttons,
// everything kind of tucked away in the screen ... not nesting things in a menu"): the gym chip top left, with the open
// wall's or zone's chip under it (`under`); the screen's main action top right as a pink pill (`action`), with a small
// glass stack of views or tools under it (`side`); and the four sections alone in a glass tab bar at the bottom: Gym, Map,
// Setters, Assignment. Nothing is stacked on the tab bar. On a map screen (`bare`) the corners float over the map, which
// takes the whole screen. The gym chip opens a short menu: Climber side, Switch gym, Sign out. There is no bell: notices
// sit at the top of the Gym tab, and its tab carries the app's small unread dot. On a laptop the sections sit in a plain
// left rail instead, with the account at its foot.
import { Link, Navigate, useNavigate, useRouterState, useSearch } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Glass, GlassButton } from '../design/GlassButton';
import { GlassMenu, boxOf, type Box, type GlassMenuItem } from '../design/GlassMenu';
import { pressFeedback } from '../design/haptics';
import { RemixIcon, type RemixName } from '../design/remixIcons';
import { SheetHeadButton } from '../design/sheetKit';
import { signOut } from '../session';
import { KEYS, useSetterMe } from './api';
import { gymInfo, isGymSlug, type SetterGym } from '@vekt/shared';
import { CornerSlotsContext, type CornerSlots } from './Corners';
import { FootContext } from '../design/foot';
import { HeadContext, SettingsContext } from './frame';
import { useNoticeWatch } from './live/Bell';
import { preloadSetterScreens } from './routes';
import { OfflineBar } from './live/OfflineBar';
import { safeNext } from './next';
import '../design/glass.css';
import '../design/sheet.css';
import './setter.css';

type Props = {
  /** The gym the screen belongs to; no gym on the sign-in and gym-pick screens. */
  gym?: { slug: string; name: string; role: 'admin' | 'setter' };
  title: string;
  /** Where the back arrow goes, when the screen has one. */
  back?: { to: string; search?: Record<string, string>; label: string };
  /** In its place, a round × that leaves a mode on this screen (the phone wall page's select mode). */
  close?: { label: string; onTap: () => void };
  /** Round buttons beside the title (+, ⋮). The main button goes at the foot (design/foot.tsx BottomAction). */
  action?: ReactNode;
  /** No large title: the screen runs edge to edge under the corners (the map). The title stays for screen readers. */
  bare?: boolean;
  /** The chip under the gym chip, top left: the wall or zone open, and the way to switch it. */
  under?: ReactNode;
  /** A bare screen's controls under the action, top right: one small glass stack of views or tools. */
  side?: ReactNode;
  /** The setting day: the tabs float over the map; `focus` (a wall is open) puts them and the gym chip away on a phone. */
  float?: { focus: boolean };
  /** A form page's width on a laptop (`lg:max-w-xl`): its header, content and foot share one column in the middle of the
   *  space beside the rail (D33). A phone is unchanged. */
  column?: string;
  children: ReactNode;
};

type Section = { id: 'gym' | 'map' | 'setters' | 'assignment'; label: string; icon: RemixName; to: string; search?: Record<string, string>; active: boolean };

/** The four sections and which one the page belongs to. Gym and Map share a path; `view=list` is the Gym page. */
function sectionsOf(slug: string, pathname: string, view: string | undefined): Section[] {
  const home = pathname === `/setter/${slug}`;
  return [
    { id: 'gym', label: 'Gym', icon: 'gym', to: `/setter/${slug}`, search: { view: 'list' }, active: home && view === 'list' },
    { id: 'map', label: 'Map', icon: 'map', to: `/setter/${slug}`, active: home && view !== 'list' },
    // The team form (/users) is reached from the Setters page, so it counts as Setters too.
    { id: 'setters', label: 'Setters', icon: 'group', to: `/setter/${slug}/setters`, active: [`/setter/${slug}/setters`, `/setter/${slug}/users`].includes(pathname) },
    // Assignment is the set-day list; the planning board behind it (/plan) counts as Assignment too.
    { id: 'assignment', label: 'Assignment', icon: 'calendar', to: `/setter/${slug}/assignment`, active: [`/setter/${slug}/assignment`, `/setter/${slug}/plan`].includes(pathname) },
  ];
}

function useSections(gym: Props['gym']): Section[] {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { view } = useSearch({ strict: false }) as { view?: string };
  return gym ? sectionsOf(gym.slug, pathname, view) : [];
}

function useSignOut() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await signOut().catch(() => {});
    await qc.invalidateQueries({ queryKey: ['setter'] });
    void navigate({ to: '/setter' });
  };
}

/**
 * The pill's slide between tabs: quick and settled, with no bounce past the tab (owner 2026-12-15: the sway left and
 * right "feels kind of cheesy"). Critically damped, so it arrives in about 200 ms and stops.
 */
const TAB_SLIDE = { type: 'spring', stiffness: 700, damping: 53, mass: 1 } as const;

/** The app's small unread dot (you/YouView.tsx, inbox/InboxBell.tsx), on the Gym tab's icon while notices are unread. */
const UnreadDot = () => <span data-unread-dot aria-hidden="true" className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-bg bg-vermilion" />;

/** The phone's tab bar: a glass capsule, icon over label, the section you are in on a pink pill that slides between tabs. */
function TabBar({ sections, unread }: { sections: Section[]; unread: number }) {
  const reduced = useReducedMotion() ?? false;
  if (sections.length === 0) return null;
  return (
    <nav data-glass-layer aria-label="Setter sections" className="shrink-0 px-4 pt-2 pb-[max(10px,env(safe-area-inset-bottom))] lg:hidden">
      <LayoutGroup id="setter-tabs">
        {/* The glass the map's controls use, without their press-grow: a tab's own pill is its feedback. */}
        <div className="vekt-glass mx-auto max-w-[420px] rounded-[27px]">
        <ul className="grid grid-cols-4 p-[3px]">
          {sections.map((s) => (
            <li key={s.id}>
              <Link
                to={s.to}
                search={s.search ?? {}}
                activeOptions={{ exact: true, includeSearch: true }}
                data-setter-tab={s.id}
                aria-current={s.active ? 'page' : undefined}
                aria-label={s.id === 'gym' && unread > 0 ? `${s.label}, ${unread} unread ${unread === 1 ? 'notice' : 'notices'}` : undefined}
                onPointerDown={() => pressFeedback('tick')}
                className={`relative flex h-[50px] flex-col items-center justify-center gap-1 rounded-[24px] ${s.active ? 'font-semibold text-[var(--on-select)]' : 'font-medium text-fg-muted'}`}
              >
                {s.active && <motion.span layoutId="setter-tab" aria-hidden="true" className="absolute inset-0 rounded-[24px] bg-[var(--select)]" transition={reduced ? { duration: 0 } : TAB_SLIDE} />}
                <span className="relative">
                  <RemixIcon name={s.icon} filled={s.active} className="size-6" />
                  {s.id === 'gym' && unread > 0 && <UnreadDot />}
                </span>
                <span className="relative text-[12px] leading-none">{s.label}</span>
              </Link>
            </li>
          ))}
        </ul>
        </div>
      </LayoutGroup>
    </nav>
  );
}

/** The gym chip's words: the gym's short name ("Silver Street"), as the climber side's gym chip says it. */
const shortName = (gym: Props['gym']) => (gym ? (isGymSlug(gym.slug) ? gymInfo(gym.slug).name : gym.name) : 'VEKT setter');

/**
 * The gym chip, top left, and its menu: Climber side (the climber map, which the Climber chip beside it used to open),
 * Switch gym when there is more than one, Sign out. No dot on it (owner 2026-12-17): notices are on the Gym tab.
 */
function AccountMenu({ gym }: { gym: Props['gym'] }) {
  const me = useSetterMe();
  const navigate = useNavigate();
  const out = useSignOut();
  const button = useRef<HTMLButtonElement>(null);
  const [from, setFrom] = useState<Box | null>(null);
  const account: GlassMenuItem[] = [
    ...(me.data && me.data.gyms.length > 1 ? [{ id: 'switch', label: 'Switch gym', icon: 'gym' as const }] : []),
    ...(me.data ? [{ id: 'out', label: 'Sign out', icon: 'logoutBoxR' as const }] : []),
  ];
  const climber: GlassMenuItem = { id: 'climber', label: 'Climber side', icon: 'map' };
  const groups: GlassMenuItem[][] = [[climber], account].filter((g) => g.length > 0);
  const pick = (id: string) => {
    setFrom(null);
    if (id === 'climber') void navigate({ to: '/' });
    if (id === 'switch') void navigate({ to: '/setter' });
    if (id === 'out') void out();
  };
  return (
    <>
      <GlassButton
        ref={button}
        shape="capsule"
        data-setter-account
        data-glass-layer
        aria-haspopup="menu"
        aria-expanded={from !== null}
        aria-label={`${gym?.name ?? 'VEKT setter'}: menu`}
        onClick={(e) => setFrom(boxOf(e.currentTarget))}
        className="h-11 min-w-0 max-w-[62vw] px-4 text-[16px] font-semibold"
      >
        <span className="truncate">{shortName(gym)}</span>
      </GlassButton>
      <AnimatePresence>
        {from && (
          <GlassMenu
            from={from}
            label="Gym"
            groups={groups}
            onPick={pick}
            onClose={() => {
              setFrom(null);
              button.current?.focus();
            }}
          />
        )}
      </AnimatePresence>
    </>
  );
}

/** The laptop's left rail: the climber side, the gym, the four sections, and the account at the foot. */
function Rail({ gym, sections, unread }: { gym: Props['gym']; sections: Section[]; unread: number }) {
  const me = useSetterMe();
  const out = useSignOut();
  const row = 'flex min-h-11 items-center gap-3 rounded-[12px] px-3 text-left text-[15px] font-semibold hover:bg-white/[0.06]';
  return (
    <nav className="flex h-full flex-col overflow-y-auto overscroll-contain p-3" aria-label="Setter sections">
      <Link to="/" data-back-to-app className={`${row} text-fg-muted`}>
        <RemixIcon name="map" className="size-5" />
        Climber side
      </Link>
      <div className="px-3 pt-2 pb-4">
        <p className="type-caption text-fg-muted">VEKT setter</p>
        {gym && <p className="mt-1 text-[17px] font-semibold">{gym.name}</p>}
      </div>
      <div className="flex flex-col gap-1">
        {sections.map((s) => (
          <Link
            key={s.id}
            to={s.to}
            search={s.search ?? {}}
            activeOptions={{ exact: true, includeSearch: true }}
            aria-current={s.active ? 'page' : undefined}
            className={`${row} ${s.active ? 'bg-white/[0.08] text-fg' : 'text-fg-muted'}`}
          >
            <span className="relative">
              <RemixIcon name={s.icon} filled={s.active} className="size-5" />
              {s.id === 'gym' && unread > 0 && <UnreadDot />}
            </span>
            {s.label}
            {s.id === 'gym' && unread > 0 && <span className="ml-auto text-[13px] font-normal text-fg-muted tabular-nums">{unread} new</span>}
          </Link>
        ))}
      </div>
      {me.data && (
        <div className="mt-auto flex flex-col gap-1 border-t border-white/[0.08] pt-3">
          <p className="truncate px-3 pb-1 text-[13px] text-fg-muted">{me.data.email}</p>
          {me.data.gyms.length > 1 && (
            <Link to="/setter" className={`${row} text-fg-muted`}>
              <RemixIcon name="gym" className="size-5" />
              Switch gym
            </Link>
          )}
          <button type="button" onClick={() => void out()} className={`${row} text-fg-muted`}>
            <RemixIcon name="logoutBoxR" className="size-5" />
            Sign out
          </button>
        </div>
      )}
    </nav>
  );
}

/**
 * The gym a screen still loading belongs to, from what is already read: a screen passes no gym while its own reads are
 * out, and without this the tab bar, bell and gym name vanished for that moment and came back (owner 2026-12-15:
 * "a lot of chop from screen to screen").
 */
function useKnownGym(gym: Props['gym'], pathname: string): Props['gym'] {
  const qc = useQueryClient();
  const slug = /^\/setter\/([^/]+)/.exec(pathname)?.[1];
  if (gym || !slug) return gym;
  const known = qc.getQueryData<SetterGym>(KEYS.gym(slug));
  return known ? { slug: known.slug, name: known.name, role: known.role } : undefined;
}

let preloaded = false;

export function SetterShell({ gym: given, title, back: ownBack, close, action, bare = false, under, side, float, column, children }: Props) {
  const me = useSetterMe();
  const navigate = useNavigate();
  const settings = useContext(SettingsContext);
  const back: Props['back'] = settings ? settings.back : ownBack;
  const [foot, setFoot] = useState<HTMLDivElement | null>(null);
  const [headEnd, setHeadEnd] = useState<HTMLDivElement | null>(null);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const href = useRouterState({ select: (s) => s.location.href });
  const gym = useKnownGym(given, pathname);
  const sections = useSections(gym);
  const unread = useNoticeWatch(gym?.slug);
  // Once per visit, after the first screen has drawn: the other screens' code, so a tab tap never waits on it.
  useEffect(() => {
    if (preloaded) return;
    preloaded = true;
    setTimeout(preloadSetterScreens, 800);
  }, []);
  // The large title has scrolled under the bar: the bar shows the title small.
  const [scrolled, setScrolled] = useState(false);
  // The corner places a bare screen fills from inside (Corners.tsx Corner).
  const [slots, setSlots] = useState<CornerSlots>({ under: null, action: null, side: null });
  // Stable refs: a new ref each render would be called with null and the element again, and set the slots in a loop.
  const slotRef = useMemo(() => {
    const at = (k: keyof CornerSlots) => (el: HTMLDivElement | null) => setSlots((s) => (s[k] === el ? s : { ...s, [k]: el }));
    return { under: at('under'), action: at('action'), side: at('side') };
  }, []);
  // Signed out (or the session ran out) anywhere past the sign-in screen: back to sign-in.
  // The page asked for goes along, so sign-in comes back to it.
  if (me.data === null && pathname !== '/setter') return <Navigate to="/setter" search={safeNext(href) ? { next: href } : {}} replace />;
  // A Settings page on a phone: its title, Back and button go in the sheet's head, and its content is the sheet's.
  if (settings?.sheet)
    return (
      <>
        {settings.head &&
          createPortal(
            <div className="flex min-h-11 items-center gap-2">
              {back && <SheetHeadButton name="back" icon="arrowLeftS" label={back.label} onTap={() => void navigate({ to: back.to, search: back.search })} />}
              <h1 className="type-title min-w-0 flex-1 truncate">{title}</h1>
              {action}
              <div ref={setHeadEnd} className="contents" />
            </div>,
            settings.head,
          )}
        <OfflineBar />
        <HeadContext.Provider value={headEnd}>{children}</HeadContext.Provider>
      </>
    );
  const col = column ? `lg:mx-auto lg:w-full ${column}` : '';
  const lead = close ? (
    <Glass className="grid size-11 shrink-0 place-items-center rounded-full">
      <button type="button" onClick={close.onTap} aria-label={close.label} className="grid size-11 place-items-center rounded-full">
        <RemixIcon name="close" className="size-5" />
      </button>
    </Glass>
  ) : back ? (
    <Glass className="grid size-11 shrink-0 place-items-center rounded-full">
      <Link to={back.to} search={back.search} aria-label={back.label} className="grid size-11 place-items-center rounded-full">
        <RemixIcon name="arrowLeftS" className="size-6" />
      </Link>
    </Glass>
  ) : (
    <span className="flex min-w-0 lg:hidden">
      <AccountMenu gym={gym} />
    </span>
  );
  return (
    <div className="grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] bg-bg text-fg lg:grid-cols-[var(--setter-rail)_minmax(0,1fr)]">
      <aside data-setter-rail className="hidden min-h-0 border-r border-white/[0.06] lg:block">
        <Rail gym={gym} sections={sections} unread={unread} />
      </aside>
      <div className="relative flex min-h-0 flex-col">
        {bare ? (
          // The corners float over the map; only their own controls take taps, so the map between them still pans.
          <header data-corners className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-2 px-4 pt-[max(10px,env(safe-area-inset-top))] lg:px-8 lg:pt-4">
            <div className="flex min-w-0 flex-col items-start gap-2 [&>*]:pointer-events-auto">
              {!float?.focus && lead}
              {under}
              <div ref={slotRef.under} className="contents" />
            </div>
            <div className="flex shrink-0 flex-col items-end gap-2 [&>*]:pointer-events-auto">
              {action}
              <div ref={slotRef.action} className="contents" />
              {side}
              <div ref={slotRef.side} className="contents" />
            </div>
          </header>
        ) : (
          <header className={`shrink-0 px-4 pt-[max(10px,env(safe-area-inset-top))] pb-2 lg:px-8 lg:pt-4 ${col}`}>
            <div className="flex h-11 items-center gap-2">
              {lead}
              {back || close ? (
                <h1 className="type-title min-w-0 flex-1 truncate">{title}</h1>
              ) : (
                <p aria-hidden="true" className={`min-w-0 flex-1 truncate text-center text-[16px] font-semibold transition-opacity duration-200 ${scrolled ? '' : 'opacity-0'}`}>
                  {title}
                </p>
              )}
              <div className="flex shrink-0 items-center gap-2 empty:hidden">
                {action}
                <div ref={setHeadEnd} className="contents" />
              </div>
            </div>
            {under && <div className="pt-2">{under}</div>}
          </header>
        )}
        {/* The setting day says so itself, in its own line on the map. */}
        <div hidden={!!float}><OfflineBar /></div>
        <main className="relative min-h-0 flex-1 overflow-y-auto" onScroll={bare ? undefined : (e) => setScrolled(e.currentTarget.scrollTop > 30)}>
          {(bare || !back) && <h1 className={bare ? 'sr-only' : `type-title px-4 pt-1 pb-3 text-balance lg:px-8 ${col}`}>{title}</h1>}
          <FootContext.Provider value={foot}>
            {bare ? <CornerSlotsContext.Provider value={slots}>{children}</CornerSlotsContext.Provider> : <HeadContext.Provider value={headEnd}>{column ? <div className={col}>{children}</div> : children}</HeadContext.Provider>}
          </FootContext.Provider>
        </main>
        <div ref={setFoot} data-screen-foot className={`shrink-0 px-4 pt-2 empty:hidden lg:px-8 lg:pb-4 lg:[&>*]:w-auto ${col}`} />
        {float ? (
          <div inert={float.focus} className={`absolute inset-x-0 bottom-0 z-30 transition-[translate,opacity] duration-200 motion-reduce:transition-none lg:hidden ${float.focus ? 'pointer-events-none translate-y-full opacity-0' : ''}`}>
            <TabBar sections={sections} unread={unread} />
          </div>
        ) : (
          <TabBar sections={sections} unread={unread} />
        )}
      </div>
    </div>
  );
}

/**
 * A full-width message in the content area: loading, errors, empty lists. "Loading…" waits 400 ms before it shows, so a
 * screen whose reads are already cached or quick goes straight to its content instead of flashing the word first.
 */
export function Note({ children }: { children: ReactNode }) {
  const loading = children === 'Loading…';
  const [shown, setShown] = useState(!loading);
  useEffect(() => {
    if (!loading) return;
    const t = setTimeout(() => setShown(true), 400);
    return () => clearTimeout(t);
  }, [loading]);
  return <p className={`px-4 py-6 text-[15px] text-fg-muted lg:px-8 ${shown ? '' : 'invisible'}`}>{children}</p>;
}

/**
 * A screen's one main action: the glass kit's filled capsule (design/sheet.css .vekt-glass-fill, the map's accent),
 * written as utilities so a caller's own size, place or colour classes still win.
 */
export const primary =
  'vekt-press inline-flex min-h-12 shrink-0 items-center justify-center rounded-full bg-[var(--setter-fill)] px-6 text-[16px] font-semibold text-[var(--on-select)] active:bg-[var(--setter-fill-press)] disabled:opacity-40';

/** A second action beside the main one (Clear, Cancel): a glass capsule (design/glass.css). */
export const secondary = 'vekt-glass setter-flat vekt-press inline-flex min-h-11 shrink-0 items-center justify-center rounded-full px-5 text-[15px] font-semibold disabled:opacity-40';
