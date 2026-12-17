// The setter app's frame, in the glass kit (owner 2026-12-14: "liquid glass screens applied throughout"). On a phone the
// top mirrors the climber map's (owner 2026-12-16: "There's way too many buttons. It covers half the screen. I need
// minimalist."): the gym chip and the Climber chip float over the page, with no band behind them, in the climber HUD's
// glass and sizes (map/MapFirstHud.tsx). A pushed page has a round back arrow there instead, plus its own action if it
// has one, and its title large at the top of the page. The four sections sit in a glass tab bar at the bottom: Gym, Map,
// Setters, Assignment; the one you are in is pink (--select). The gym chip opens a menu: Notices (a dot on the chip while
// any are unread), Switch gym, Sign out. On a laptop the sections sit in a plain left rail instead, with Notices and the
// account at its foot. No drawer and no nested lists (owner 2026-12-14: "get rid of that nested UI"): a wall is reached
// from the Gym page or the map.
import { Link, Navigate, useNavigate, useRouterState, useSearch } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { gymInfo, isGymSlug } from '@vekt/shared';
import { Glass, GlassButton } from '../design/GlassButton';
import { GlassMenu, boxOf, type Box, type GlassMenuItem } from '../design/GlassMenu';
import { pressFeedback } from '../design/haptics';
import { RemixIcon, type RemixName } from '../design/remixIcons';
import { signOut } from '../session';
import { KEYS, useSetterMe } from './api';
import type { SetterGym } from '@vekt/shared';
import { badgeText, useNoticeWatch } from './live/Bell';
import { NoticesSheet } from './live/NoticesSheet';
import { preloadSetterScreens } from './routes';
import { ClimberSwitch } from './SideSwitch';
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
  /** No top padding: the screen runs edge to edge under the floating chips (the map). */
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
    // The team form (/users) is reached from Settings, as the rest of Settings is, so no tab is current on it.
    { id: 'setters', label: 'Setters', icon: 'group', to: `/setter/${slug}/setters`, active: pathname === `/setter/${slug}/setters` },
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

/** The phone's tab bar: a glass capsule, icon over label, the section you are in on the pink pill that slides between tabs. */
function TabBar({ sections }: { sections: Section[] }) {
  const reduced = useReducedMotion() ?? false;
  if (sections.length === 0) return null;
  return (
    <nav aria-label="Setter sections" className="shrink-0 px-4 pt-2 pb-[max(10px,env(safe-area-inset-bottom))] lg:hidden">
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
                onPointerDown={() => pressFeedback('tick')}
                className={`relative flex h-[50px] flex-col items-center justify-center gap-1 rounded-[24px] ${s.active ? 'font-semibold text-[var(--on-select)]' : 'font-medium text-fg-muted'}`}
              >
                {s.active && <motion.span layoutId="setter-tab" aria-hidden="true" className="absolute inset-0 rounded-[24px] bg-[var(--select)]" transition={reduced ? { duration: 0 } : TAB_SLIDE} />}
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

/** The gym's short name, as the climber map's gym chip says it ("Silver Street"); the setter API's full name otherwise. */
export const shortGymName = (gym: { slug: string; name: string } | undefined): string =>
  !gym ? 'VEKT setter' : isGymSlug(gym.slug) ? gymInfo(gym.slug).name : gym.name;

/**
 * The gym chip's menu: Notices first (with how many are unread; only on a gym's pages), then Switch gym (more than one
 * gym) and Sign out.
 */
export function gymMenu(unread: number, gyms: number, signedIn: boolean, inGym = true): GlassMenuItem[][] {
  const notices: GlassMenuItem[] = inGym ? [{ id: 'notices', label: 'Notices', icon: 'bell', ...(unread > 0 ? { detail: `${badgeText(unread)} new` } : {}) }] : [];
  const account: GlassMenuItem[] = [
    ...(gyms > 1 ? [{ id: 'switch', label: 'Switch gym', icon: 'gym' as const }] : []),
    ...(signedIn ? [{ id: 'out', label: 'Sign out', icon: 'logoutBoxR' as const }] : []),
  ];
  return [notices, account].filter((g) => g.length > 0);
}

/**
 * The gym chip, as the climber map's (gym/GymPicker.tsx glass): the gym's short name in a 44 px glass capsule, a small
 * dot while notices are unread, and the menu behind it. The way back to the climber side is the Climber chip beside it.
 * On the gym list (no gym yet) it says "VEKT setter" and holds Sign out.
 */
function GymChip({ gym, unread }: { gym: Props['gym']; unread: number }) {
  const me = useSetterMe();
  const navigate = useNavigate();
  const out = useSignOut();
  const button = useRef<HTMLButtonElement>(null);
  const [from, setFrom] = useState<Box | null>(null);
  const [notices, setNotices] = useState(false);
  const name = shortGymName(gym);
  const pick = (id: string) => {
    setFrom(null);
    if (id === 'notices') setNotices(true);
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
        aria-label={unread > 0 ? `${name}: menu, ${unread} unread ${unread === 1 ? 'notice' : 'notices'}` : `${name}: menu`}
        onClick={(e) => setFrom(boxOf(e.currentTarget))}
        className="h-11 min-w-0 shrink gap-1 px-4 text-[15px] font-semibold text-fg"
      >
        <span className="truncate">{name}</span>
        {unread > 0 && <span aria-hidden="true" data-unread-dot className="!absolute top-[6px] right-[8px] z-[2] size-2 rounded-full bg-vermilion" />}
      </GlassButton>
      <AnimatePresence>
        {from && (
          <GlassMenu
            from={from}
            label={name}
            groups={gymMenu(unread, me.data?.gyms.length ?? 0, !!me.data, !!gym)}
            onPick={pick}
            onClose={() => {
              setFrom(null);
              button.current?.focus();
            }}
          />
        )}
      </AnimatePresence>
      {gym && notices && <NoticesSheet slug={gym.slug} onClose={() => setNotices(false)} />}
    </>
  );
}

/** The laptop's left rail: back to the app, the gym, the four sections, and Notices and the account at the foot. */
function Rail({ gym, sections, unread }: { gym: Props['gym']; sections: Section[]; unread: number }) {
  const me = useSetterMe();
  const out = useSignOut();
  const [notices, setNotices] = useState(false);
  const row = 'flex min-h-11 items-center gap-3 rounded-[12px] px-3 text-left text-[15px] font-semibold hover:bg-white/[0.06]';
  return (
    <nav className="flex h-full flex-col overflow-y-auto overscroll-contain p-3" aria-label="Setter sections">
      <Link to="/" data-back-to-app className={`${row} text-fg-muted`}>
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
            className={`${row} ${s.active ? 'bg-[var(--select)] text-[var(--on-select)] hover:bg-[var(--select)]' : 'text-fg-muted'}`}
          >
            <RemixIcon name={s.icon} filled={s.active} className="size-5" />
            {s.label}
          </Link>
        ))}
      </div>
      {me.data && (
        <div className="mt-auto flex flex-col gap-1 border-t border-white/[0.08] pt-3">
          {gym && (
            <button type="button" data-rail-notices onClick={() => setNotices(true)} className={`${row} text-fg-muted`}>
              <RemixIcon name="bell" className="size-5" />
              <span className="flex-1">Notices</span>
              {unread > 0 && <span className="text-[13px] text-fg tabular-nums">{badgeText(unread)} new</span>}
            </button>
          )}
          {gym && notices && <NoticesSheet slug={gym.slug} onClose={() => setNotices(false)} />}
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
  const unread = useNoticeWatch(gym?.slug);
  // Signed out (or the session ran out) anywhere past the sign-in screen: back to sign-in.
  if (me.data === null && pathname !== '/setter') return <Navigate to="/setter" replace />;
  // The four tab pages leave their title to the tab bar (or the rail); every other page keeps its large title.
  const tabPage = !back && sections.some((s) => s.active);
  // Where the page starts under the floating row (12 px + 44 px, plus 12 px), unless it runs edge to edge under it. On a
  // laptop the row is empty unless the page has a back arrow or an action. A bar that sticks at top-0 as the page scrolls
  // (select mode, tag mode) sticks under the row: a sticky bar keeps clear of its scroller's padding.
  const pad = bare ? '' : back || action ? 'pt-[68px]' : 'pt-[68px] lg:pt-6';
  return (
    <div className="grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] bg-bg text-fg lg:grid-cols-[var(--setter-rail)_minmax(0,1fr)]">
      <aside data-setter-rail className="hidden min-h-0 border-r border-white/[0.06] lg:block">
        <Rail gym={gym} sections={sections} unread={unread} />
      </aside>
      <div className="relative flex min-h-0 flex-col pt-[env(safe-area-inset-top)]">
        {/* The row floats over the page with no band behind it, as the climber map's chips do; only the controls take taps,
            so the map under the row still pans. 12 px down, level with the map's whole-gym circle. */}
        <header data-setter-top className="pointer-events-none absolute inset-x-0 top-[env(safe-area-inset-top)] z-30 px-4 pt-3 lg:px-8">
          <div className="flex h-11 items-center gap-2">
            {back ? (
              <Glass className="pointer-events-auto grid size-11 shrink-0 place-items-center rounded-full">
                <Link to={back.to} aria-label={back.label} className="grid size-11 place-items-center rounded-full">
                  <RemixIcon name="arrowLeftS" className="size-5" />
                </Link>
              </Glass>
            ) : (
              <span className="flex min-w-0 items-center gap-2 lg:hidden">
                {(gym || me.data) && <GymChip gym={gym} unread={unread} />}
                <ClimberSwitch />
              </span>
            )}
            {action && <div className="pointer-events-auto ml-auto flex shrink-0 items-center gap-2">{action}</div>}
          </div>
          {/* Over a map the saves line floats under the row; on any other page it sits in the page, above the title. */}
          {bare && (
            <div className="pointer-events-auto">
              <OfflineBar />
            </div>
          )}
        </header>
        <main className={`min-h-0 flex-1 overflow-y-auto ${pad}`}>
          {!bare && <OfflineBar />}
          <h1 className={bare || tabPage ? 'sr-only' : 'type-title px-4 pt-1 pb-3 text-balance lg:px-8'}>{title}</h1>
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
  'vekt-press inline-flex min-h-12 shrink-0 items-center justify-center rounded-full bg-[var(--setter-fill)] px-6 text-[16px] font-medium text-white shadow-[inset_0_0.5px_0_rgb(255_255_255/0.55)] active:bg-[var(--setter-fill-press)] disabled:opacity-40';

/** A second action beside the main one (Clear, Cancel): a glass capsule (design/glass.css). */
export const secondary = 'vekt-glass setter-flat vekt-press inline-flex min-h-11 shrink-0 items-center justify-center rounded-full px-5 text-[15px] font-semibold disabled:opacity-40';
