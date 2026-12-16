import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { pressFeedback } from './haptics';
import { useGym } from '../gym/GymContext';
import { preloadHelix } from '../profile/preloadHelix';
import { PARKED } from '../parked';
import { RemixIcon, type RemixName } from './remixIcons';

/**
 * Map, Gym, Log, Feed, You (owner, 2026-12-10: "connect all the pages"). Log is a plain tab between Gym and Feed.
 * Gym opens the selected gym's page. Divisions left the bar: on game-on gyms it opens from You's division row.
 */
export const TABS = [
  { to: '/', label: 'Map', icon: 'map' },
  { to: '/gym/$slug', label: 'Gym', icon: 'gym' },
  { to: '/feed', label: 'Feed', icon: 'home' },
  { to: '/profile', label: 'You', icon: 'you' },
] as const satisfies readonly { to: string; label: string; icon: RemixName }[];

/** `/feed/` and `/feed` are the same route. */
const normalize = (pathname: string) => pathname.replace(/\/+$/, '') || '/';

/** A session page belongs to Feed, a gym page or spray wall to Gym, Divisions to You: the tab stays lit while you read one. */
export function isTabActive(pathname: string, to: string): boolean {
  const path = normalize(pathname);
  if (to === '/gym/$slug') return path.startsWith('/gym/') || path.startsWith('/spray/');
  return path === to || (to === '/feed' && path.startsWith('/session/')) || (to === '/profile' && path === '/stack');
}

const TAB_CLASS =
  'vekt-press vekt-tab flex h-11 w-full flex-col items-center justify-center rounded-[22px] max-lg:leading-none lg:h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-lg lg:px-3';

/**
 * Icon over a small label, thin outline icons, the active tab filled in your ink. Log is a plain tab like Strava's Record.
 * On phones the bar is a glass capsule floating over the screen, after iOS 26's tab bar (halftone round 2, owner
 * 2026-12-13); the active tab sits in a lighter inner pill. From `lg` it is the plain left rail.
 */
export function TabBar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // The Log screen is the map route with `?log`: light Log there, not Map.
  const onLog = useRouterState({ select: (s) => normalize(s.location.pathname) === '/' && !!(s.location.search as { log?: unknown } | undefined)?.log });
  const navigate = useNavigate();
  const { slug } = useGym();
  // Log goes to the map, which asks where you climbed: the gym itself is the picker.
  const startLog = () => void navigate({ to: '/', search: ((prev: { view?: string }) => ({ ...(prev.view ? { view: prev.view } : {}), log: true })) as never });
  const logTab = (
    <li key="log">
      <button
        type="button"
        data-log-anywhere
        aria-label="Log a climb"
        aria-current={onLog ? 'page' : undefined}
        onPointerDown={() => pressFeedback('commit')}
        onClick={startLog}
        className={`${TAB_CLASS} ${onLog ? 'text-yours font-semibold' : 'text-fg font-medium'}`}
      >
        <RemixIcon name="log" filled={onLog} className="vekt-tab-icon size-6" />
        <span className="text-[11px] lg:text-[15px]">Log</span>
      </button>
    </li>
  );
  // The feed is paused (parked.ts): its tab leaves the bar and the grid takes one column fewer.
  const tabs = PARKED.feed ? TABS.filter((t) => t.to !== '/feed') : TABS;
  return (
    <nav
      aria-label="Main"
      className="vekt-tabbar lg:h-full lg:border-r lg:border-hair lg:bg-bg lg:pt-6"
    >
      <ul className={`grid ${tabs.length < TABS.length ? 'grid-cols-4' : 'grid-cols-5'} lg:grid-cols-1 lg:gap-1 lg:px-3`}>
        {tabs.flatMap((tab, i) => {
          const active = !(onLog && tab.to === '/') && isTabActive(pathname, tab.to);
          const item = (
            <li key={tab.to}>
              <Link
                to={tab.to}
                params={tab.to === '/gym/$slug' ? { slug } : undefined}
                state={tab.to === '/gym/$slug' ? ({ fromTab: true } as never) : undefined}
                // The router marks `/` current on `/?log` too; exact search keeps its own aria-current off the Log screen.
                activeOptions={tab.to === '/' ? { exact: true, includeSearch: true } : undefined}
                data-tab={tab.label.toLowerCase()}
                aria-current={active ? 'page' : undefined}
                onPointerEnter={tab.to === '/profile' ? preloadHelix : undefined}
                onPointerDown={() => {
                  pressFeedback('tick');
                  if (tab.to === '/profile') preloadHelix();
                }}
                className={`${TAB_CLASS} ${active ? 'text-yours font-semibold' : 'text-fg font-medium'}`}
              >
                <RemixIcon name={tab.icon} filled={active} className="vekt-tab-icon size-6" />
                <span className="text-[11px] lg:text-[15px]">{tab.label}</span>
              </Link>
            </li>
          );
          return i === 1 ? [item, logTab] : [item];
        })}
      </ul>
    </nav>
  );
}
