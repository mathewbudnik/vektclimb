import { Link, Outlet, createRootRoute, createRoute, createRouter, useRouterState } from '@tanstack/react-router';
import { MotionConfig } from 'motion/react';
import { Suspense, lazy, useLayoutEffect } from 'react';
import { DitherDefs } from './design/Dither';
import { Frame } from './design/Frame';
import { TabBar, themeForPath } from './design/TabBar';
import { InboxScreen } from './screens/Inbox';
import { SettingsScreen } from './screens/Settings';
import { LogQueueProvider, QueueBanner } from './log/useLogQueue';
import { CrewScreen } from './screens/Crew';
import { MapScreen } from './screens/Map';
import { LinkKayaScreen, OnboardingScreen } from './screens/Onboarding';
import { ProfileScreen } from './screens/Profile';
import { StackScreen } from './screens/Stack';
import { TvScreen } from './tv/Tv';

const LazyMasteryProtoScreen = lazy(() => import('./screens/MasteryProto').then((m) => ({ default: m.MasteryProtoScreen })));

function MasteryProtoRoute() {
  return (
    <Suspense fallback={<div className="p-4 text-[15px] text-fg-muted">Loading prototype…</div>}>
      <LazyMasteryProtoScreen />
    </Suspense>
  );
}

function Shell() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const theme = themeForPath(pathname);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'paper' ? '#F4F3EE' : '#121214');
  }, [theme]);

  // The TV is a bare wall display: no tab bar, no log queue.
  if (pathname === '/tv' || pathname.startsWith('/tv/')) {
    return (
      <MotionConfig reducedMotion="user">
        <DitherDefs />
        <Outlet />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <LogQueueProvider>
        <DitherDefs />
        <div className="grid h-dvh grid-rows-[minmax(0,1fr)_auto] lg:grid-cols-[240px_minmax(0,1fr)] lg:grid-rows-1">
          <main className="flex min-h-0 flex-col lg:order-2">
            <Outlet />
          </main>
          <div className="relative lg:order-1">
            <QueueBanner />
            <TabBar />
          </div>
        </div>
      </LogQueueProvider>
    </MotionConfig>
  );
}

function NotFound() {
  return (
    <Frame title="Not found">
      <div className="flex flex-col gap-3 px-4 py-6 lg:px-8 lg:py-10">
        <p className="max-w-[34ch] text-[17px] leading-[1.4]">This address isn’t part of VEKT.</p>
        <Link to="/" className="vekt-press inline-flex min-h-11 items-center self-start text-[17px] font-semibold underline underline-offset-4">
          Open the map
        </Link>
      </div>
    </Frame>
  );
}

const rootRoute = createRootRoute({ component: Shell, notFoundComponent: NotFound });

const routeTree = rootRoute.addChildren([
  createRoute({ getParentRoute: () => rootRoute, path: '/', component: MapScreen }),
  createRoute({ getParentRoute: () => rootRoute, path: '/stack', component: StackScreen }),
  createRoute({ getParentRoute: () => rootRoute, path: '/crew', component: CrewScreen }),
  createRoute({ getParentRoute: () => rootRoute, path: '/profile', component: ProfileScreen }),
  createRoute({ getParentRoute: () => rootRoute, path: '/inbox', component: InboxScreen }),
  createRoute({ getParentRoute: () => rootRoute, path: '/settings', component: SettingsScreen }),
  // Dev-only prototype gate; not shipped in production builds.
  ...(import.meta.env.DEV ? [createRoute({ getParentRoute: () => rootRoute, path: '/mastery-proto', component: MasteryProtoRoute })] : []),
  createRoute({ getParentRoute: () => rootRoute, path: '/onboarding', component: OnboardingScreen }),
  createRoute({ getParentRoute: () => rootRoute, path: '/tv/sst', component: TvScreen }),
  createRoute({ getParentRoute: () => rootRoute, path: '/link-kaya', component: LinkKayaScreen }),
]);

export const router = createRouter({ routeTree, defaultPreload: 'intent' });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
