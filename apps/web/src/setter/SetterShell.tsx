// The setter app's frame, in the glass kit (owner 2026-12-14: "liquid glass screens applied throughout"). On a phone:
// a row of glass controls at the top (the gym capsule, or a round back arrow, then the bell and the screen's own
// action), the screen's title large at the top of the page (it moves into the bar as the page scrolls, as iOS does),
// and the four sections in a glass tab bar at the bottom: Gym, Map, Setters, Assignment. The gym capsule opens the
// account menu (Back to VEKT, Switch gym, Sign out). On a laptop the sections sit in a plain left rail instead, with
// the account at its foot. No drawer and no nested lists (owner 2026-12-14: "get rid of that nested UI"): a wall is
// reached from the Gym page or the map.
import { Link, Navigate, useNavigate, useRouterState, useSearch } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Glass, GlassButton, GlassLens } from '../design/GlassButton';
import { GlassMenu, boxOf, type Box, type GlassMenuItem } from '../design/GlassMenu';
import { pressFeedback } from '../design/haptics';
import { RemixIcon, type RemixName } from '../design/remixIcons';
import { signOut } from '../session';
import { KEYS, useSetterMe } from './api';
import type { SetterGym } from '@vekt/shared';
import { Bell } from './live/Bell';
import { preloadSetterScreens } from './routes';
import { OfflineBar } from './live/OfflineBar';
import '../design/glass.css';
import '../design/sheet.css';
import './setter.css';

type Props = {
  /** The gym the screen belongs to; no gym on the sign-in and gym-pick screens. */
  gym?: { slug: string; name: string; role: 'admin' | 'setter' };
  title: string;
  /** Where the back arrow goes, when the screen has one. */
  back?: { to: string; label: string };
  /** A button on the right of the top bar. */
  action?: ReactNode;
  /** No large title: the screen runs edge to edge under the bar (the map). The title stays for screen readers. */
  bare?: boolean;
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

/** The phone's tab bar: a glass capsule, icon over label, the section you are in on a lighter pill that slides between tabs. */
function TabBar({ sections }: { sections: Section[] }) {
  const reduced = useReducedMotion() ?? false;
  if (sections.length === 0) return null;
  return (
    <nav aria-label="Setter sections" className="shrink-0 px-4 pt-2 pb-[max(10px,env(safe-area-inset-bottom))] lg:hidden">
      <LayoutGroup id="setter-tabs">
        {/* The lens glass the map's controls and this frame's top bar use, without their press-grow: a tab's own pill is its feedback. */}
        <div data-lens className="vekt-glass mx-auto max-w-[420px] rounded-[27px]">
        <GlassLens radius={27} pressed={false} />
        <ul className="grid grid-cols-4 p-[3px]">
          {sections.map((s) => (
            <li key={s.id}>
              <Link
                to={s.to}
                search={s.search ?? {}}
                activeOptions={{ exact: true, includeSearch: true }}
                data-setter-tab={s.id}
                aria-current={s.active ? 'page' : undefined}
                onPointerDown={() => pressFeedback('tick')}
                className={`relative flex h-[50px] flex-col items-center justify-center gap-1 rounded-[24px] ${s.active ? 'font-semibold text-fg' : 'font-medium text-[#A9A8B0]'}`}
              >
                {s.active && <motion.span layoutId="setter-tab" aria-hidden="true" className="absolute inset-0 rounded-[24px] bg-white/[0.13]" transition={reduced ? { duration: 0 } : TAB_SLIDE} />}
                <RemixIcon name={s.icon} filled={s.active} className="relative size-6" />
                <span className="relative text-[11px] leading-none">{s.label}</span>
              </Link>
            </li>
          ))}
        </ul>
        </div>
      </LayoutGroup>
    </nav>
  );
}

/** The gym capsule (the mock-up's gym control, lab/halftone-map/R7.tsx) and the account menu behind it. */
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
  const back: GlassMenuItem = { id: 'back', label: 'Back to VEKT', icon: 'arrowLeftS' };
  const groups: GlassMenuItem[][] = [[back], account].filter((g) => g.length > 0);
  const pick = (id: string) => {
    setFrom(null);
    // The way back to the climber app (owner, 2026-12-11): You, where the Setter tools row lives.
    if (id === 'back') void navigate({ to: '/profile' });
    if (id === 'switch') void navigate({ to: '/setter' });
    if (id === 'out') void out();
  };
  return (
    <>
      <GlassButton
        ref={button}
        shape="capsule"
        data-setter-account
        aria-haspopup="menu"
        aria-expanded={from !== null}
        aria-label={`${gym?.name ?? 'VEKT setter'}: account`}
        onClick={(e) => setFrom(boxOf(e.currentTarget))}
        className="h-11 min-w-0 max-w-[62vw] gap-1 pr-3 pl-4 text-[16px] font-semibold"
      >
        <span className="truncate">{gym?.name ?? 'VEKT setter'}</span>
        <RemixIcon name="caretDown" className="size-[18px] shrink-0 text-[#A9A8B0]" />
      </GlassButton>
      <AnimatePresence>
        {from && (
          <GlassMenu
            from={from}
            label="Account"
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

/** The laptop's left rail: back to the app, the gym, the four sections, and the account at the foot. */
function Rail({ gym, sections }: { gym: Props['gym']; sections: Section[] }) {
  const me = useSetterMe();
  const out = useSignOut();
  const row = 'flex min-h-11 items-center gap-3 rounded-[12px] px-3 text-left text-[15px] font-semibold hover:bg-white/[0.06]';
  return (
    <nav className="flex h-full flex-col overflow-y-auto overscroll-contain p-3" aria-label="Setter sections">
      <Link to="/profile" data-back-to-app className={`${row} text-fg-muted`}>
        <RemixIcon name="arrowLeftS" className="size-5" />
        Back to VEKT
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
            <RemixIcon name={s.icon} filled={s.active} className="size-5" />
            {s.label}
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

export function SetterShell({ gym: given, title, back, action, bare = false, children }: Props) {
  const me = useSetterMe();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const gym = useKnownGym(given, pathname);
  const sections = useSections(gym);
  // Once per visit, after the first screen has drawn: the other screens' code, so a tab tap never waits on it.
  useEffect(() => {
    if (preloaded) return;
    preloaded = true;
    setTimeout(preloadSetterScreens, 800);
  }, []);
  // The large title has scrolled under the bar: the bar shows the title small.
  const [scrolled, setScrolled] = useState(false);
  // Signed out (or the session ran out) anywhere past the sign-in screen: back to sign-in.
  if (me.data === null && pathname !== '/setter') return <Navigate to="/setter" replace />;
  return (
    <div className="grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] bg-bg text-fg lg:grid-cols-[var(--setter-rail)_minmax(0,1fr)]">
      <aside data-setter-rail className="hidden min-h-0 border-r border-white/[0.06] lg:block">
        <Rail gym={gym} sections={sections} />
      </aside>
      <div className="flex min-h-0 flex-col">
        <header className="shrink-0 px-4 pt-[max(10px,env(safe-area-inset-top))] pb-2 lg:px-8 lg:pt-4">
          <div className="flex h-11 items-center gap-2">
            {back ? (
              <Glass className="grid size-11 shrink-0 place-items-center rounded-full">
                <Link to={back.to} aria-label={back.label} className="grid size-11 place-items-center rounded-full">
                  <RemixIcon name="arrowLeftS" className="size-6" />
                </Link>
              </Glass>
            ) : (
              <span className="min-w-0 lg:hidden">
                <AccountMenu gym={gym} />
              </span>
            )}
            <p aria-hidden="true" className={`min-w-0 flex-1 truncate text-center text-[16px] font-semibold transition-opacity duration-200 ${scrolled || bare ? '' : 'opacity-0'} ${bare ? 'invisible' : ''}`}>
              {title}
            </p>
            <div className="flex shrink-0 items-center gap-2">
              {gym && (
                <Glass className="grid size-11 place-items-center rounded-full">
                  <Bell slug={gym.slug} />
                </Glass>
              )}
              {action}
            </div>
          </div>
        </header>
        <OfflineBar />
        <main className="min-h-0 flex-1 overflow-y-auto" onScroll={bare ? undefined : (e) => setScrolled(e.currentTarget.scrollTop > 30)}>
          <h1 className={bare ? 'sr-only' : 'type-title px-4 pt-1 pb-3 text-balance lg:px-8'}>{title}</h1>
          {children}
        </main>
        <TabBar sections={sections} />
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
  'vekt-press inline-flex min-h-12 shrink-0 items-center justify-center rounded-full bg-[var(--setter-fill)] px-6 text-[16px] font-semibold text-white shadow-[inset_0_0.5px_0_rgb(255_255_255/0.55)] active:bg-[var(--setter-fill-press)] disabled:opacity-40';

/** A second action beside the main one (Clear, Cancel): a glass capsule (design/glass.css). */
export const secondary = 'vekt-glass setter-flat vekt-press inline-flex min-h-11 shrink-0 items-center justify-center rounded-full px-5 text-[15px] font-semibold disabled:opacity-40';
