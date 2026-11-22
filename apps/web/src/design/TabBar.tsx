import { Link, useRouterState } from '@tanstack/react-router';
import { motion } from 'motion/react';
import { pressFeedback } from './haptics';

export type Theme = 'paper' | 'obsidian';

/** Exactly four tabs (spec §4.2). Logging lives in the wall sheet, never here. */
export const TABS = [
  { to: '/', label: 'MAP', theme: 'paper' },
  { to: '/stack', label: 'STACK', theme: 'obsidian' },
  { to: '/crew', label: 'CREW', theme: 'paper' },
  { to: '/profile', label: 'PROFILE', theme: 'paper' },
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
 * Bottom bar on phones, left rail from `lg`. The active tab is a solid block of
 * the surface's ink that springs between cells, like a selector switch.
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
            <li key={tab.to} className="border-l border-hair first:border-l-0 lg:border-b lg:border-l-0 lg:first:border-t">
              <Link
                to={tab.to}
                aria-current={active ? 'page' : undefined}
                onPointerDown={() => pressFeedback('tick')}
                className={[
                  'vekt-press relative flex h-16 items-center justify-center lg:h-20 lg:justify-start lg:px-8',
                  active ? 'text-bg' : 'text-fg-muted hover:text-fg',
                ].join(' ')}
              >
                {active && (
                  <motion.span
                    layoutId="tab-active"
                    transition={SPRING}
                    aria-hidden="true"
                    className="absolute inset-0 bg-fg"
                  />
                )}
                <span className="vekt-display relative text-[17px] tracking-[0.04em] lg:text-[22px]">
                  {tab.label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
