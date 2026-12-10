import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { pressFeedback } from './haptics';
import { preloadHelix } from '../profile/preloadHelix';
import { RemixIcon, type RemixName } from './remixIcons';

/** Four route tabs; Log sits between Divisions and Crew as a plain tab (owner, 2026-12-02: territory first, log from anywhere). */
export const TABS = [
  { to: '/', label: 'Map', icon: 'map' },
  { to: '/stack', label: 'Divisions', icon: 'divisions' },
  // Feed replaces Crew (owner, 2026-12-04), in Crew's slot: Map, Divisions, Log, Feed, You.
  { to: '/feed', label: 'Feed', icon: 'home' },
  { to: '/profile', label: 'You', icon: 'you' },
] as const satisfies readonly { to: string; label: string; icon: RemixName }[];

/** `/feed/` and `/feed` are the same route. */
const normalize = (pathname: string) => pathname.replace(/\/+$/, '') || '/';

/** A session page belongs to Feed: the tab stays lit while you read one. */
export function isTabActive(pathname: string, to: string): boolean {
  const path = normalize(pathname);
  return path === to || (to === '/feed' && path.startsWith('/session/'));
}

const TAB_CLASS =
  'vekt-press flex h-16 w-full flex-col items-center justify-center gap-0.5 pt-1 lg:h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-lg lg:px-3 lg:pt-0';
/** The icon sits in a pill that fills with the accent tint on the current tab (design pass, 2026-12-09). */
const PILL_CLASS = 'grid h-8 w-14 place-items-center rounded-full transition-colors duration-200 lg:h-auto lg:w-auto';

/**
 * Strava's tab bar: icon over a small label, thin outline icons, the active tab filled in your
 * ink (indigo). Log is a plain tab like Strava's Record. Bottom bar on phones, left rail from `lg`.
 */
export function TabBar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  // Log goes to the map, which asks where you climbed: the gym itself is the picker.
  const startLog = () => void navigate({ to: '/', search: ((prev: { view?: string }) => ({ ...(prev.view ? { view: prev.view } : {}), log: true })) as never });
  const logTab = (
    <li key="log">
      <button
        type="button"
        data-log-anywhere
        aria-label="Log a climb"
        onPointerDown={() => pressFeedback('commit')}
        onClick={startLog}
        className={`${TAB_CLASS} text-fg-muted font-medium`}
      >
        <span className={PILL_CLASS}>
          <RemixIcon name="log" className="vekt-tab-icon size-6" />
        </span>
        <span className="text-caption lg:text-body">Log</span>
      </button>
    </li>
  );
  return (
    <nav
      aria-label="Main"
      className="border-t border-hair bg-tile pb-[env(safe-area-inset-bottom)] lg:h-full lg:border-t-0 lg:border-r lg:pt-6 lg:pb-0"
    >
      <ul className="grid grid-cols-5 lg:grid-cols-1 lg:gap-1 lg:px-3">
        {TABS.flatMap((tab, i) => {
          const active = isTabActive(pathname, tab.to);
          const item = (
            <li key={tab.to}>
              <Link
                to={tab.to}
                aria-current={active ? 'page' : undefined}
                onPointerEnter={tab.to === '/profile' ? preloadHelix : undefined}
                onPointerDown={() => {
                  pressFeedback('tick');
                  if (tab.to === '/profile') preloadHelix();
                }}
                className={`${TAB_CLASS} ${active ? 'text-fg font-semibold' : 'text-fg-muted font-medium'}`}
              >
                <span className={`${PILL_CLASS} ${active ? 'bg-yours-tint text-yours' : ''}`}>
                  <RemixIcon name={tab.icon} filled={active} className="vekt-tab-icon size-6" />
                </span>
                <span className="text-caption lg:text-body">{tab.label}</span>
              </Link>
            </li>
          );
          return i === 1 ? [item, logTab] : [item];
        })}
      </ul>
    </nav>
  );
}
