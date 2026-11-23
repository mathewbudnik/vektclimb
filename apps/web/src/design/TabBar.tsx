import { Link, useRouterState } from '@tanstack/react-router';
import { motion } from 'motion/react';
import { pressFeedback } from './haptics';

export type Theme = 'paper' | 'obsidian';

/** Exactly four tabs (spec §4.2). Logging lives in the wall sheet, never here. */
export const TABS = [
  { to: '/', label: 'Map', theme: 'paper' },
  { to: '/stack', label: 'Stack', theme: 'obsidian' },
  { to: '/crew', label: 'Crew', theme: 'paper' },
  { to: '/profile', label: 'Profile', theme: 'paper' },
] as const satisfies readonly { to: string; label: string; theme: Theme }[];

/** `/crew/` and `/crew` are the same route. */
const normalize = (pathname: string) => pathname.replace(/\/+$/, '') || '/';

export function isTabActive(pathname: string, to: string): boolean {
  return normalize(pathname) === to;
}

export function themeForPath(pathname: string): Theme {
  if (pathname === '/tv' || pathname.startsWith('/tv/')) return 'obsidian';
  return TABS.find((t) => isTabActive(pathname, t.to))?.theme ?? 'paper';
}

const SPRING = { type: 'spring', stiffness: 1000, damping: 42 } as const;

/**
 * Bottom bar on phones, left rail from `lg`. The active tab is set in ink with a
 * 2 px underline that springs between tabs, the same slide as the tier selector.
 */
export function TabBar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav
      aria-label="Main"
      className="border-t border-hair bg-bg pb-[env(safe-area-inset-bottom)] lg:border-t-0 lg:bg-transparent lg:pt-6 lg:pb-0"
    >
      <ul className="grid grid-cols-4 lg:grid-cols-1">
        {TABS.map((tab) => {
          const active = isTabActive(pathname, tab.to);
          return (
            <li key={tab.to}>
              <Link
                to={tab.to}
                aria-current={active ? 'page' : undefined}
                onPointerDown={() => pressFeedback('tick')}
                className={[
                  'vekt-press flex h-14 items-center justify-center lg:h-14 lg:justify-start lg:px-8',
                  active ? 'text-fg' : 'text-fg-muted hover:text-fg',
                ].join(' ')}
              >
                <span className="relative py-2 text-[15px] font-semibold">
                  {tab.label}
                  {active && (
                    <motion.span
                      layoutId="tab-active"
                      transition={SPRING}
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-0.5 bg-fg"
                    />
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
