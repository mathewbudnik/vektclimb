import { Link, Navigate, Outlet, createRootRoute, createRoute, createRouter, lazyRouteComponent, redirect, useParams, useRouterState } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { MotionConfig } from 'motion/react';
import { Suspense, lazy, memo, useEffect, useRef, type ComponentType, type LazyExoticComponent } from 'react';
import { SPRAY_LIST_PARAM_MAX, type FeedView } from '@vekt/shared';
import { ConfirmHost } from './design/confirm';
import { DitherDefs } from './design/Dither';
import { whenIdle } from './design/idle';
import { GymFirstRun } from './gym/GymFirstRun';
import { readGym, readWelcomed } from './gym/storage';
import { GymProvider } from './gym/GymContext';
import { ErrorPage } from './missing/ErrorPage';
import { NotFoundPage } from './missing/NotFoundPage';
import { pageTitle } from './pageTitle';
import { prefetchProfileIfSignedIn } from './profile/useProfile';
import { CheckInProvider } from './log/CheckInStatus';
import { LogQueueProvider, QueueBanner } from './log/useLogQueue';
import { homeSearch } from './map/wallParam';
import { MapScreen } from './screens/Map';
import { GymPageLoading } from './gympage/GymPageLoading';
import { parseShow, type GymShow } from './spray/gymPages';
import { SprayWallLoading } from './spray/SprayWallLoading';
import { mapFirstOn } from './map/mapFirst';
import { PARKED } from './parked';
import { preloadSheets, preloadSignedInSheets } from './mapfirst/registry';
import { sheetOf } from './mapfirst/routes';
import { useMe } from './session';
import { SignOutText } from './settings/signOut';
import { isSetterPath, setterRoutes } from './setter/routes';

// The map is the landing screen and ships in the main chunk; every other screen is its own chunk.
// The tab screens load at idle after first paint (preloadTabScreens), the rest on intent
// (defaultPreload: 'intent'), so a tab tap rarely waits on a chunk.
const StackScreen = lazyRouteComponent(() => import('./screens/Stack'), 'StackScreen');
const FeedScreen = lazyRouteComponent(() => import('./screens/Feed'), 'FeedScreen');
const ProfileScreen = lazyRouteComponent(() => import('./screens/Profile'), 'ProfileScreen');
const SessionScreen = lazyRouteComponent(() => import('./sessions/SessionPage'), 'SessionScreen');
const ClimberScreen = lazyRouteComponent(() => import('./climber/ClimberScreen'), 'ClimberScreen');
const ClimbScreen = lazyRouteComponent(() => import('./climb/ClimbScreen'), 'ClimbScreen');
const InboxScreen = lazyRouteComponent(() => import('./screens/Inbox'), 'InboxScreen');
const SettingsScreen = lazyRouteComponent(() => import('./screens/Settings'), 'SettingsScreen');
const ProjectsScreen = lazyRouteComponent(() => import('./projects/ProjectsScreen'), 'ProjectsScreen');
const ListsScreen = lazyRouteComponent(() => import('./lists/ListsScreen'), 'ListsScreen');
const ListPage = lazyRouteComponent(() => import('./lists/ListPage'), 'ListPage');
const GymPageScreen = lazyRouteComponent(() => import('./gympage/GymPage'), 'GymPageScreen');
const SprayWallScreen = lazyRouteComponent(() => import('./spray/SprayWallScreen'), 'SprayWallScreen');
const HoldEditorScreen = lazyRouteComponent(() => import('./spray/HoldEditor'), 'HoldEditorScreen');
const ProblemNewScreen = lazyRouteComponent(() => import('./spray/ProblemSetter'), 'ProblemNewScreen');
const ProblemEditScreen = lazyRouteComponent(() => import('./spray/ProblemSetter'), 'ProblemEditScreen');
const ProblemViewScreen = lazyRouteComponent(() => import('./spray/ProblemView'), 'ProblemViewScreen');
const PastVersionsScreen = lazyRouteComponent(() => import('./spray/PastVersions'), 'PastVersionsScreen');
const PastPhotoScreen = lazyRouteComponent(() => import('./spray/PastPhoto'), 'PastPhotoScreen');
const SprayListScreen = lazyRouteComponent(() => import('./spray/SprayListPage'), 'SprayListScreen');
const SprayWallSavedScreen = lazyRouteComponent(() => import('./spray/SprayListPage'), 'SavedScreen');
const SprayGymClimbsScreen = lazyRouteComponent(() => import('./spray/SprayGymPages'), 'GymClimbsScreen');
const SprayGymListsScreen = lazyRouteComponent(() => import('./spray/SprayGymPages'), 'GymListsScreen');
const SprayLeaderboardScreen = lazyRouteComponent(() => import('./spray/SprayGymPages'), 'GymLeaderboardScreen');
// Map-first opens these paths as sheets over the map (mapfirst/routes.ts) and never draws their old page, so the route
// holds none: a lazy page there is still fetched on each visit and intent preload. Read once at load; off, as before.
const NoPage = () => null;
// The old shell's tab bar (`?mapfirst=0`) in its own chunk: map-first has none, so it never downloads it.
const TabBar = lazy(() => import('./design/TabBar').then((m) => ({ default: m.TabBar })));
const sheetPage = <C,>(page: C) => (mapFirstOn() ? NoPage : page);
const ListsLoading = () => <p className="px-4 py-6 text-[15px] text-fg-muted" aria-busy="true">Loading your lists</p>;
const ListLoading = () => <p className="px-4 py-6 text-[15px] text-fg-muted" aria-busy="true">Loading the list</p>;
const DeleteAccountScreen = lazyRouteComponent(() => import('./screens/DeleteAccount'), 'DeleteAccountScreen');
const RestoreScreen = lazyRouteComponent(() => import('./screens/Restore'), 'RestoreScreen');
const OnboardingScreen = lazyRouteComponent(() => import('./screens/Onboarding'), 'OnboardingScreen');
const WelcomeScreen = lazyRouteComponent(() => import('./screens/Welcome'), 'WelcomeScreen');
const LinkKayaScreen = lazyRouteComponent(() => import('./screens/Onboarding'), 'LinkKayaScreen');
const TvScreen = lazyRouteComponent(() => import('./tv/Tv'), 'TvScreen');
const AdminReportsScreen = lazyRouteComponent(() => import('./screens/AdminReports'), 'AdminReportsScreen');
const PrivacyScreen = lazyRouteComponent(() => import('./legal/Legal'), 'PrivacyScreen');
const TermsScreen = lazyRouteComponent(() => import('./legal/Legal'), 'TermsScreen');
const AgreeScreen = lazyRouteComponent(() => import('./legal/Legal'), 'AgreeScreen');

// Dev only, like their routes: the import sits behind the same check, so a live build drops the prototype's chunk.
const LazyMasteryProtoScreen = import.meta.env.DEV ? lazy(() => import('./screens/MasteryProto').then((m) => ({ default: m.MasteryProtoScreen }))) : () => null;

// Dev-only previews: /lab/preview/<name> renders the default export of lab/preview/<name>.tsx (stills for screenshots).
const PREVIEWS: Record<string, () => Promise<{ default: ComponentType }>> = import.meta.env.DEV ? import.meta.glob<{ default: ComponentType }>('./lab/preview/*.tsx') : {};
const previewScreens = new Map<string, LazyExoticComponent<ComponentType>>();

function LabPreviewRoute() {
  const { name = '' } = useParams({ strict: false }) as { name?: string };
  const load = PREVIEWS[`./lab/preview/${name}.tsx`];
  if (!load) return <p className="p-4 text-[15px] text-fg-muted">No preview called {name}</p>;
  let Screen = previewScreens.get(name);
  if (!Screen) {
    Screen = lazy(load);
    previewScreens.set(name, Screen);
  }
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}

const LazyDnaSpikeScreen = import.meta.env.DEV ? lazy(() => import('./screens/DnaSpike').then((m) => ({ default: m.DnaSpikeScreen }))) : () => null;

function DnaSpikeRoute() {
  return (
    <Suspense fallback={<div className="p-4 text-[15px] text-fg-muted">Loading spike…</div>}>
      <LazyDnaSpikeScreen />
    </Suspense>
  );
}

function MasteryProtoRoute() {
  return (
    <Suspense fallback={<div className="p-4 text-[15px] text-fg-muted">Loading prototype…</div>}>
      <LazyMasteryProtoScreen />
    </Suspense>
  );
}

/** A deleted account that signed back in sees only the Restore screen until it restores or signs out. */
function DeletedGate({ pathname }: { pathname: string }) {
  const me = useMe();
  if (me.data?.deletedAt == null || pathname === '/restore') return null;
  return <Navigate to="/restore" replace />;
}

/** A new visitor (signed out, no gym remembered, poster not shown on this device) who opens the app's front door meets the welcome poster first. Links to anything else are left alone. */
function WelcomeGate({ pathname }: { pathname: string }) {
  const me = useMe();
  const bare = useRouterState({ select: (s) => s.location.searchStr === '' });
  if (pathname !== '/' || !bare || !me.isSuccess || me.data !== null || readGym() !== null || readWelcomed()) return null;
  return <Navigate to="/welcome" replace />;
}

/** The owner removed this player's name: every screen goes to the profile step until they pick a new one. Deleting the account is never held up. */
function NameResetGate({ pathname }: { pathname: string }) {
  const me = useMe();
  if (!me.data?.nameReset || me.data.deletedAt != null || pathname === '/onboarding' || pathname === '/settings/delete') return null;
  return <Navigate to="/onboarding" replace />;
}

/** Paths a player who hasn't agreed to the current terms can still open (or that another gate owns). Deleting the account is one. */
const TERMS_FREE = new Set(['/agree', '/privacy', '/terms', '/onboarding', '/restore', '/settings/delete']);

/**
 * The new-terms page with its two ways out under it: a quiet Sign out and Delete account (App Store rule: nobody is
 * trapped). Shown only to a player the terms gate is holding. Signing out from here lands on the map, signed out.
 */
function AgreePage() {
  const me = useMe();
  const d = me.data;
  const held = Boolean(d && d.profileComplete && !d.termsAccepted && d.deletedAt == null && !d.nameReset);
  const wasHeld = useRef(false);
  if (held) wasHeld.current = true;
  // Signed out from here: straight to the map, not through the new-terms page's own sign-in redirect.
  if (wasHeld.current && me.isSuccess && d === null) return <Navigate to="/" replace />;
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-bg">
      <Suspense fallback={null}>
        <AgreeScreen />
      </Suspense>
      {held && (
        <div className="flex items-center justify-center gap-2 pb-[max(env(safe-area-inset-bottom),12px)]">
          <SignOutText />
          <Link to="/settings/delete" data-delete-account className="vekt-press flex min-h-11 items-center px-4 text-[15px] font-semibold text-white/70 no-underline">
            Delete account
          </Link>
        </div>
      )}
    </div>
  );
}

/** A player who hasn't agreed to the current terms and privacy policy goes to /agree first. */
function TermsGate({ pathname }: { pathname: string }) {
  const me = useMe();
  const d = me.data;
  if (!d || !d.profileComplete || d.termsAccepted || d.deletedAt != null || d.nameReset || TERMS_FREE.has(pathname)) return null;
  return <Navigate to="/agree" replace />;
}

/** Warms the tab screens' chunks; a failed fetch just means the tap loads it as before. */
export function preloadTabScreens(): void {
  for (const screen of [StackScreen, FeedScreen, ProfileScreen, InboxScreen, SettingsScreen]) {
    void Promise.resolve(screen.preload?.()).catch(() => {});
  }
}

// Profile data is ready before the first Profile tap: once per mount, at idle, as soon as a complete player is known.
// Rendered only outside /tv, so the wall display makes no /api/me request.
function ProfilePrefetch() {
  const qc = useQueryClient();
  const me = useMe();
  const prefetched = useRef(false);
  const signedIn = me.data?.profileComplete === true;
  useEffect(() => {
    if (!signedIn || prefetched.current) return;
    // The ref flips when the prefetch runs, not when it is scheduled, so a StrictMode remount can still schedule it.
    return whenIdle(() => {
      prefetched.current = true;
      prefetchProfileIfSignedIn(qc, me.data);
      if (mapFirstOn()) preloadSignedInSheets();
    });
  }, [signedIn, qc]);
  return null;
}

// Map-first draws the map here for `/` and every sheet path. Memoised: the shell renders again on each change of path
// (a sheet opening, swapping or closing), and the map has no props, so it need not render with it.
const MapUnderSheets = memo(MapScreen);

function Shell() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Map-first (owner 2026-12-14): the app is the map with a few glass controls, and no tab bar anywhere. The map and
  // every destination that opens as a sheet over it (mapfirst/README.md) share this one MapScreen, drawn here rather
  // than through the outlet, so the map and its camera stay put while sheets open and close. Providers and gates stay.
  const mapFirst = mapFirstOn();
  const onMap = mapFirst && (pathname === '/' || sheetOf(pathname) !== null);
  // Each address names its browser tab (pageTitle.ts), the TV and setter pages too.
  useEffect(() => {
    document.title = pageTitle(pathname);
  }, [pathname]);
  // Hooks sit above the TV early return, so the TV check reads the path at mount: a wall display never preloads.
  useEffect(() => {
    const { pathname: atMount } = window.location;
    if (atMount === '/tv' || atMount.startsWith('/tv/') || isSetterPath(atMount)) return;
    return whenIdle(mapFirstOn() ? preloadSheets : preloadTabScreens);
  }, []);

  // The TV is a bare wall display, and the setter app has its own frame: neither gets the tab bar, log queue or gates.
  if (pathname === '/tv' || pathname.startsWith('/tv/') || pathname.startsWith('/lab/') || isSetterPath(pathname)) {
    return (
      <MotionConfig reducedMotion="user">
        <DitherDefs />
        <Outlet />
        <ConfirmHost />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <LogQueueProvider>
        <CheckInProvider>
        <DitherDefs />
        <DeletedGate pathname={pathname} />
        <NameResetGate pathname={pathname} />
        <TermsGate pathname={pathname} />
        <WelcomeGate pathname={pathname} />
        <GymFirstRun />
        <ProfilePrefetch />
        <ConfirmHost />
        {/* Phones: the tab bar floats over the screen (styles/tokens.css, .vekt-shell). From `lg` it is the left rail. */}
        {mapFirst ? (
          <div className="relative grid h-dvh grid-rows-[minmax(0,1fr)]">
            <main className="flex min-h-0 flex-col">{onMap ? <MapUnderSheets /> : <Outlet />}</main>
          </div>
        ) : (
        <div className="vekt-shell relative grid h-dvh grid-rows-[minmax(0,1fr)] lg:grid-cols-[240px_minmax(0,1fr)] lg:grid-rows-1">
          <main className="flex min-h-0 flex-col lg:order-2">
            <Outlet />
          </main>
          <div className="vekt-shell-tabs lg:relative lg:order-1">
            <QueueBanner />
            <Suspense fallback={null}>
              <TabBar />
            </Suspense>
          </div>
        </div>
        )}
        </CheckInProvider>
      </LogQueueProvider>
    </MotionConfig>
  );
}

function NotFound() {
  return <NotFoundPage />;
}

function Root() {
  return (
    <GymProvider>
      <Shell />
    </GymProvider>
  );
}

const rootRoute = createRootRoute({ component: Root, notFoundComponent: NotFound });

const routeTree = rootRoute.addChildren([
  createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    component: MapScreen,
    // `?view=individual` prints each climber's own ink and `?view=crew` the crews'; with neither, the remembered choice holds (Individual at first).
    // `?log=true` is the tab bar's Log button: the map asks where you climbed.
    validateSearch: homeSearch,
    // Map-first: there is no tab bar and no Log list (the hold menu on a mark logs), so an old `?log=true` link is the
    // bare map; it replaces this entry. Off, as before.
    beforeLoad: ({ search }) => {
      if (!mapFirstOn() || !search.log) return;
      const { log: _log, zone: _zone, ...rest } = search;
      throw redirect({ to: '/', search: rest, replace: true });
    },
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: '/stack',
    // Map-first: divisions are parked (owner 2026-12-14), so the address goes to the bare map; it replaces this entry,
    // so Back skips it. Off, the Divisions page as before.
    beforeLoad: () => {
      if (mapFirstOn() || PARKED.divisions) throw redirect({ to: '/', replace: true });
    },
    component: StackScreen,
  }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: '/feed',
    // The feed is paused (parked.ts), so the address goes to the bare map; it replaces this entry, so Back skips it.
    beforeLoad: () => {
      if (PARKED.feed) throw redirect({ to: '/', replace: true });
    },
    component: FeedScreen,
    // `?view=following|crew|gym`; with none, the remembered view holds (Following at first).
    validateSearch: (search: Record<string, unknown>): { view?: FeedView } =>
      search.view === 'following' || search.view === 'crew' || search.view === 'gym' ? { view: search.view } : {},
  }),
  // The Crew tab became Feed: old links (stored inbox rows, pushes, bookmarks) land on Feed, Crew.
  createRoute({ getParentRoute: () => rootRoute, path: '/crew', component: () => (PARKED.crews || PARKED.feed ? <Navigate to="/" replace /> : <Navigate to="/feed" search={{ view: 'crew' }} replace />) }),
  createRoute({
    getParentRoute: () => rootRoute,
    path: '/profile',
    // Map-first draws the map and the profile sheet in the shell instead. An arrow as before, so with the switch off the
    // page loads exactly as it did.
    component: () => <ProfileScreen />,
    // `?page=progress`: the Progress page of the map-first profile, so Back steps from it to the profile.
    validateSearch: (search: Record<string, unknown>): { page?: 'progress' } => (search.page === 'progress' ? { page: 'progress' } : {}),
  }),
  // Map-first: the You sheet over the map (mapfirst/YouSheet.tsx); the shell draws the map, so /you draws nothing here.
  // (The shell draws the outlet as soon as the address leaves the sheet paths, while the router still holds the /you
  // match; a redirect here would then win over Sign in's /onboarding.) With the switch off, the profile.
  createRoute({ getParentRoute: () => rootRoute, path: '/you', component: () => (mapFirstOn() ? null : <Navigate to="/profile" replace />) }),
  // One climber's session at one gym on one day; `$id` is `{userId}:{gym}:{day}`. `?comment=1` opens it ready to comment.
  createRoute({
    getParentRoute: () => rootRoute,
    path: '/session/$id',
    component: sheetPage(SessionScreen),
    validateSearch: (search: Record<string, unknown>): { comment?: true } =>
      search.comment === true || search.comment === 1 || search.comment === '1' || search.comment === 'true' ? { comment: true } : {},
  }),
  // One climber's page, opened from a name in the feed.
  createRoute({ getParentRoute: () => rootRoute, path: '/climber/$id', component: sheetPage(ClimberScreen) }),
  // One climb's page, opened from the wall sheet's rows.
  createRoute({ getParentRoute: () => rootRoute, path: '/climb/$id', component: sheetPage(ClimbScreen) }),
  createRoute({ getParentRoute: () => rootRoute, path: '/inbox', component: sheetPage(InboxScreen) }),
  createRoute({ getParentRoute: () => rootRoute, path: '/projects', component: sheetPage(ProjectsScreen) }),
  createRoute({ getParentRoute: () => rootRoute, path: '/lists', component: sheetPage(ListsScreen), pendingComponent: ListsLoading, pendingMs: 0 }),
  createRoute({ getParentRoute: () => rootRoute, path: '/lists/$id', component: sheetPage(ListPage), pendingComponent: ListLoading, pendingMs: 0 }),
  createRoute({ getParentRoute: () => rootRoute, path: '/gym/$slug', component: sheetPage(GymPageScreen), pendingComponent: GymPageLoading, pendingMs: 0 }),
  createRoute({ getParentRoute: () => rootRoute, path: '/spray/$wallId', component: SprayWallScreen, pendingComponent: SprayWallLoading, pendingMs: 0 }),
  createRoute({ getParentRoute: () => rootRoute, path: '/spray/$wallId/holds', component: HoldEditorScreen, pendingComponent: SprayWallLoading, pendingMs: 0 }),
  createRoute({ getParentRoute: () => rootRoute, path: '/spray/$wallId/new', component: ProblemNewScreen, pendingComponent: SprayWallLoading, pendingMs: 0 }),
  createRoute({ getParentRoute: () => rootRoute, path: '/spray/$wallId/past', component: PastVersionsScreen, pendingComponent: SprayWallLoading, pendingMs: 0 }),
  createRoute({ getParentRoute: () => rootRoute, path: '/spray/$wallId/past/$photoId', component: PastPhotoScreen, pendingComponent: SprayWallLoading, pendingMs: 0 }),
  createRoute({ getParentRoute: () => rootRoute, path: '/spray/$wallId/saved', component: SprayWallSavedScreen, pendingComponent: SprayWallLoading, pendingMs: 0 }),
  // The static `list` segment ranks above `$wallId`, as `problem` does: /spray/list/abc is a list, never a wall called "list".
  createRoute({ getParentRoute: () => rootRoute, path: '/spray/list/$listId', component: SprayListScreen, pendingComponent: SprayWallLoading, pendingMs: 0 }),
  // The static `problem` segment ranks above `$wallId`, so /spray/problem/abc is a problem and never a wall called "problem".
  createRoute({
    getParentRoute: () => rootRoute,
    path: '/spray/problem/$problemId',
    // `list` is the problem list this problem was opened from (a browse key), for Previous and Next.
    validateSearch: (s: Record<string, unknown>): { list?: string } => (typeof s.list === 'string' && s.list.length <= SPRAY_LIST_PARAM_MAX ? { list: s.list } : {}),
    component: ProblemViewScreen,
    pendingComponent: SprayWallLoading,
    pendingMs: 0,
  }),
  createRoute({ getParentRoute: () => rootRoute, path: '/spray/problem/$problemId/edit', component: ProblemEditScreen, pendingComponent: SprayWallLoading, pendingMs: 0 }),
  // The gym's spray pages. The static `gym` segment ranks above `$wallId`. `?show=liked|sent|saved|mine` picks the climbs.
  createRoute({
    getParentRoute: () => rootRoute,
    path: '/spray/gym/$slug/climbs',
    validateSearch: (s: Record<string, unknown>): { show?: GymShow } => ({ show: parseShow(s.show) }),
    component: SprayGymClimbsScreen,
    pendingComponent: SprayWallLoading,
    pendingMs: 0,
  }),
  createRoute({ getParentRoute: () => rootRoute, path: '/spray/gym/$slug/lists', component: SprayGymListsScreen, pendingComponent: SprayWallLoading, pendingMs: 0 }),
  createRoute({ getParentRoute: () => rootRoute, path: '/spray/gym/$slug/leaderboard', component: SprayLeaderboardScreen, pendingComponent: SprayWallLoading, pendingMs: 0 }),
  createRoute({ getParentRoute: () => rootRoute, path: '/settings', component: sheetPage(SettingsScreen) }),
  createRoute({ getParentRoute: () => rootRoute, path: '/settings/delete', component: sheetPage(DeleteAccountScreen) }),
  createRoute({ getParentRoute: () => rootRoute, path: '/restore', component: RestoreScreen }),
  // Dev-only prototype gate; not shipped in production builds.
  ...(import.meta.env.DEV ? [createRoute({ getParentRoute: () => rootRoute, path: '/mastery-proto', component: MasteryProtoRoute })] : []),
  ...(import.meta.env.DEV ? [createRoute({ getParentRoute: () => rootRoute, path: '/dna-spike', component: DnaSpikeRoute })] : []),
  // Lab prototypes: throwaway full-screen experiments, outside the app's shell. Dev only, imports included.
  ...(import.meta.env.DEV
    ? [
        createRoute({ getParentRoute: () => rootRoute, path: '/lab/world', component: lazyRouteComponent(() => import('./lab/world/World'), 'WorldScreen') }),
        createRoute({ getParentRoute: () => rootRoute, path: '/lab/halftone-map', component: lazyRouteComponent(() => import('./lab/halftone-map/HalftoneMap'), 'HalftoneMapScreen') }),
      ]
    : []),
  ...(import.meta.env.DEV ? [createRoute({ getParentRoute: () => rootRoute, path: '/lab/preview/$name', component: LabPreviewRoute })] : []),
  createRoute({ getParentRoute: () => rootRoute, path: '/onboarding', component: OnboardingScreen }),
  createRoute({ getParentRoute: () => rootRoute, path: '/welcome', component: WelcomeScreen }),
  createRoute({ getParentRoute: () => rootRoute, path: '/tv/$slug', component: TvScreen }),
  createRoute({ getParentRoute: () => rootRoute, path: '/link-kaya', component: LinkKayaScreen }),
  createRoute({ getParentRoute: () => rootRoute, path: '/admin/reports', component: AdminReportsScreen }),
  createRoute({ getParentRoute: () => rootRoute, path: '/privacy', component: PrivacyScreen }),
  createRoute({ getParentRoute: () => rootRoute, path: '/terms', component: TermsScreen }),
  createRoute({ getParentRoute: () => rootRoute, path: '/agree', component: AgreePage }),
  ...setterRoutes(rootRoute),
]);

export const router = createRouter({ routeTree, defaultPreload: 'intent', defaultErrorComponent: ErrorPage });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
