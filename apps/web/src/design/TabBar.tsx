import { Link, useNavigate, useRouterState } from '@tanstack/react-router';
import { Fragment } from 'react';
import { pressFeedback } from './haptics';
import { preloadHelix } from '../profile/preloadHelix';
import { Icon, VektGlyph, type IconName } from './icons';

/** Four tabs, plus a Log button in the centre of the bar (owner, 2026-12-02: territory first, log from anywhere). */
export const TABS = [
  { to: '/', label: 'Map', icon: 'map' },
  { to: '/stack', label: 'Divisions', icon: 'ranking' },
  { to: '/crew', label: 'Crew', icon: 'crew' },
  { to: '/profile', label: 'You', icon: 'you' },
] as const satisfies readonly { to: string; label: string; icon: IconName }[];

/** `/crew/` and `/crew` are the same route. */
const normalize = (pathname: string) => pathname.replace(/\/+$/, '') || '/';

export function isTabActive(pathname: string, to: string): boolean {
  return normalize(pathname) === to;
}

/**
 * Strava's tab bar: icon over a small label, the active tab in your ink (indigo), the rest
 * muted. Bottom bar on phones, left rail from `lg`.
 */
export function TabBar() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  // Log goes to the map, which asks where you climbed: the gym itself is the picker.
  // The Log button takes the middle column, so tabs 2 and 3 sit one column further along.
  const activeIndex = TABS.findIndex((tab) => isTabActive(pathname, tab.to));
  const activeCol = activeIndex < 2 ? activeIndex : activeIndex + 1;
  const startLog = () => void navigate({ to: '/', search: ((prev: { view?: string }) => ({ ...(prev.view ? { view: prev.view } : {}), log: true })) as never });
  return (
      <nav
        aria-label="Main"
        className="relative border-t border-hair bg-bg pb-[env(safe-area-inset-bottom)] lg:h-full lg:border-t-0 lg:border-r lg:pt-6 lg:pb-0"
      >
        {activeIndex >= 0 && (
          <span
            aria-hidden="true"
            data-tab-notch
            className="vekt-tab-notch pointer-events-none absolute -top-px left-0 flex w-1/5 justify-center text-yours lg:hidden"
            style={{ transform: `translateX(${activeCol * 100}%)` }}
          >
            <span className="h-[7px] w-[14px] bg-current [clip-path:polygon(0_0,100%_0,50%_100%)]" />
          </span>
        )}
        <ul className="grid grid-cols-5 lg:grid-cols-1 lg:gap-1 lg:px-3">
          {TABS.map((tab, i) => {
            const active = isTabActive(pathname, tab.to);
            return (
              <Fragment key={tab.to}>
                {i === 2 && (
                  <li className="flex items-center justify-center px-1 lg:order-last lg:mt-2 lg:px-0">
                    <button
                      type="button"
                      data-log-anywhere
                      aria-label="Log a climb"
                      onPointerDown={() => pressFeedback('commit')}
                      onClick={startLog}
                      className="vekt-cta h-11 w-full gap-1.5 px-2 text-[15px] lg:h-12 lg:gap-2"
                    >
                      <VektGlyph name="send" size={18} />
                      <span>Log</span>
                    </button>
                  </li>
                )}
                <li>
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
                      active ? 'text-yours' : 'vekt-tab-off text-fg-muted hover:text-fg',
                    ].join(' ')}
                  >
                    <Icon name={tab.icon} className="size-6" fillOpacity={active ? 0.35 : 0.2} />
                    <span className={`text-[11px] lg:text-[15px] ${active ? 'font-bold' : 'font-medium'}`}>{tab.label}</span>
                  </Link>
                </li>
              </Fragment>
            );
          })}
        </ul>
      </nav>
  );
}
