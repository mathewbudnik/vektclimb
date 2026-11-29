import { Link, useRouterState } from '@tanstack/react-router';
import { pressFeedback } from './haptics';
import { preloadHelix } from '../profile/preloadHelix';
import { Icon, type IconName } from './icons';

export type Theme = 'paper' | 'obsidian';

/** Exactly four tabs (spec §4.2). Logging lives in the wall sheet, never here. */
export const TABS = [
  { to: '/', label: 'Map', icon: 'map', theme: 'paper' },
  { to: '/stack', label: 'Divisions', icon: 'ranking', theme: 'paper' },
  { to: '/crew', label: 'Crew', icon: 'crew', theme: 'paper' },
  { to: '/profile', label: 'You', icon: 'you', theme: 'paper' },
] as const satisfies readonly { to: string; label: string; icon: IconName; theme: Theme }[];

/** `/crew/` and `/crew` are the same route. */
const normalize = (pathname: string) => pathname.replace(/\/+$/, '') || '/';

export function isTabActive(pathname: string, to: string): boolean {
  return normalize(pathname) === to;
}

export function themeForPath(pathname: string): Theme {
  if (pathname === '/tv' || pathname.startsWith('/tv/')) return 'obsidian';
  return TABS.find((t) => isTabActive(pathname, t.to))?.theme ?? 'paper';
}

/**
 * Strava's tab bar: icon over a small label, the active tab in your ink (indigo), the rest
 * muted. Bottom bar on phones, left rail from `lg`.
 */
export function TabBar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav
      aria-label="Main"
      className="border-t border-hair bg-bg pb-[env(safe-area-inset-bottom)] lg:h-full lg:border-t-0 lg:border-r lg:pt-6 lg:pb-0"
    >
      <ul className="grid grid-cols-4 lg:grid-cols-1 lg:gap-1 lg:px-3">
        {TABS.map((tab) => {
          const active = isTabActive(pathname, tab.to);
          return (
            <li key={tab.to}>
              <Link
                to={tab.to}
                aria-current={active ? 'page' : undefined}
                onPointerEnter={tab.to === '/profile' ? preloadHelix : undefined}
                onPointerDown={() => {
                  pressFeedback('tick');
                  if (tab.to === '/profile') preloadHelix();
                }}
                className={[
                  'vekt-press flex h-14 flex-col items-center justify-center gap-0.5 lg:h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-lg lg:px-3',
                  active ? 'text-indigo' : 'text-fg-muted hover:text-fg',
                ].join(' ')}
              >
                <Icon name={tab.icon} className="size-6" fillOpacity={active ? 0.35 : 0.2} />
                <span className={`text-[11px] lg:text-[15px] ${active ? 'font-bold' : 'font-medium'}`}>{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
