import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { pressFeedback } from './haptics';
import { useGym } from '../gym/GymContext';
import { preloadHelix } from '../profile/preloadHelix';
import { PARKED } from '../parked';
import { LensTrack } from './LensTrack';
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

type Item = { key: string; label: string; icon: RemixName; to?: (typeof TABS)[number]['to'] };

/**
 * Icon over a small label, thin outline icons, the active tab filled in your ink. Log is a plain tab like Strava's Record.
 * On phones the bar is a glass capsule floating over the screen, after iOS 26's tab bar (halftone round 2, owner
 * 2026-12-13), and the picked tab sits under the liquid glass lens (2026-12-18, design/LensTrack.tsx): press a tab and
 * the lens lifts and magnifies it, slide along the bar and it rides your finger, let go and that tab opens. From `lg` it
 * is the plain left rail, with no lens.
 */
export function TabBar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // The Log screen is the map route with `?log`: light Log there, not Map.
  const onLog = useRouterState({ select: (s) => normalize(s.location.pathname) === '/' && !!(s.location.search as { log?: unknown } | undefined)?.log });
  const navigate = useNavigate();
  const { slug } = useGym();
  // Log goes to the map, which asks where you climbed: the gym itself is the picker.
  const startLog = () => void navigate({ to: '/', search: ((prev: { view?: string }) => ({ ...(prev.view ? { view: prev.view } : {}), log: true })) as never });
  // The feed is paused (parked.ts): its tab leaves the bar and the grid takes one column fewer.
  const tabs = PARKED.feed ? TABS.filter((t) => t.to !== '/feed') : TABS;
  const items: Item[] = tabs.flatMap((t, i) => {
    const tab: Item = { key: t.to, label: t.label, icon: t.icon, to: t.to };
    return i === 1 ? [tab, { key: 'log', label: 'Log', icon: 'log' }] : [tab];
  });
  const activeOf = (it: Item) => (it.to ? !(onLog && it.to === '/') && isTabActive(pathname, it.to) : onLog);
  const selected = items.findIndex(activeOf);
  // A slide let go on a tab opens it (a tap is the tab's own link or button).
  const open = (i: number) => {
    const it = items[i];
    if (!it) return;
    pressFeedback('tick');
    if (!it.to) return startLog();
    if (it.to === '/profile') preloadHelix();
    void navigate({ to: it.to, params: it.to === '/gym/$slug' ? { slug } : undefined, state: it.to === '/gym/$slug' ? ({ fromTab: true } as never) : undefined } as never);
  };
  return (
    <nav aria-label="Main" className="vekt-tabbar lg:h-full lg:border-r lg:border-hair lg:bg-bg lg:pt-6">
      <LensTrack
        as="ul"
        items={items}
        selected={selected}
        onSlide={open}
        touchAction="none"
        radius={22}
        lensClassName="lg:hidden"
        rowClassName={`grid ${items.length < 5 ? 'grid-cols-4' : 'grid-cols-5'} lg:grid-cols-1 lg:gap-1 lg:px-3`}
        renderItem={(it, _i, mirror) => {
          const active = activeOf(it);
          const look = `${TAB_CLASS} ${active ? 'text-yours font-semibold' : 'text-fg font-medium'}`;
          const face = (
            <>
              <RemixIcon name={it.icon} filled={active} className="vekt-tab-icon size-6" />
              {mirror ? <span aria-hidden="true" data-mirror-label={it.label} className="text-[11px] lg:text-[15px]" /> : <span className="text-[11px] lg:text-[15px]">{it.label}</span>}
            </>
          );
          // Inside the lens: a plain copy, no link and nothing the tests read (design/LensTrack.tsx).
          if (mirror) return <div key={it.key} className={look}>{face}</div>;
          if (!it.to)
            return (
              <li key="log">
                <button type="button" data-log-anywhere aria-label="Log a climb" aria-current={active ? 'page' : undefined} onPointerDown={() => pressFeedback('commit')} onClick={startLog} className={look}>
                  {face}
                </button>
              </li>
            );
          const to = it.to;
          return (
            <li key={to}>
              <Link
                to={to}
                params={to === '/gym/$slug' ? { slug } : undefined}
                state={to === '/gym/$slug' ? ({ fromTab: true } as never) : undefined}
                // The router marks `/` current on `/?log` too; exact search keeps its own aria-current off the Log screen.
                activeOptions={to === '/' ? { exact: true, includeSearch: true } : undefined}
                data-tab={it.label.toLowerCase()}
                // A slide along the bar is the lens's, not a link drag (which would cancel the pointer).
                draggable={false}
                aria-current={active ? 'page' : undefined}
                onPointerEnter={to === '/profile' ? preloadHelix : undefined}
                onPointerDown={() => {
                  pressFeedback('tick');
                  if (to === '/profile') preloadHelix();
                }}
                className={look}
              >
                {face}
              </Link>
            </li>
          );
        }}
      />
    </nav>
  );
}
