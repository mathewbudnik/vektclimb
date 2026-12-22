// The setter app's routes, under /setter. The router adds them beside the climber screens; each screen is its own chunk.
import { createRoute, lazyRouteComponent, redirect, type AnyRoute } from '@tanstack/react-router';
import { safeNext } from './next';

const SetterHome = lazyRouteComponent(() => import('./SignIn'), 'SetterHome');
const GymScreen = lazyRouteComponent(() => import('./GymScreen'), 'GymScreen');
const WallScreen = lazyRouteComponent(() => import('./WallScreen'), 'WallScreen');
const ClimbScreen = lazyRouteComponent(() => import('./ClimbScreen'), 'ClimbScreen');
const UsersScreen = lazyRouteComponent(() => import('./UsersScreen'), 'UsersScreen');
const SettersScreen = lazyRouteComponent(() => import('./setters/SettersScreen'), 'SettersScreen');
const ColorsScreen = lazyRouteComponent(() => import('./ColorsScreen'), 'ColorsScreen');
const TagsScreen = lazyRouteComponent(() => import('./TagsScreen'), 'TagsScreen');
const TargetsScreen = lazyRouteComponent(() => import('./TargetsScreen'), 'TargetsScreen');
const ResetScreen = lazyRouteComponent(() => import('./ResetScreen'), 'ResetScreen');
const PlanScreen = lazyRouteComponent(() => import('./PlanScreen'), 'PlanScreen');
const BoardScreen = lazyRouteComponent(() => import('./BoardScreen'), 'BoardScreen');
const TasksScreen = lazyRouteComponent(() => import('./TasksScreen'), 'TasksScreen');
const CalendarScreen = lazyRouteComponent(() => import('./CalendarScreen'), 'CalendarScreen');
const ReportsScreen = lazyRouteComponent(() => import('./ReportsScreen'), 'ReportsScreen');
const AssignmentScreen = lazyRouteComponent(() => import('./AssignmentScreen'), 'AssignmentScreen');
const WallsAdminScreen = lazyRouteComponent(() => import('./admin/WallsAdminScreen'), 'WallsAdminScreen');
const NewWallScreen = lazyRouteComponent(() => import('./admin/NewWallScreen'), 'NewWallScreen');
const WallLineScreen = lazyRouteComponent(() => import('./admin/WallLineScreen'), 'WallLineScreen');
const GymSettingsScreen = lazyRouteComponent(() => import('./admin/GymSettingsScreen'), 'GymSettingsScreen');
const CardsScreen = lazyRouteComponent(() => import('./data/CardsScreen'), 'CardsScreen');
const ExportScreen = lazyRouteComponent(() => import('./data/ExportScreen'), 'ExportScreen');
const ClimberViewSettings = lazyRouteComponent(() => import('./data/ClimberViewSettings'), 'ClimberViewSettings');
const GymMenuScreen = lazyRouteComponent(() => import('./data/GymMenuScreen'), 'GymMenuScreen');
const AutoReportsScreen = lazyRouteComponent(() => import('./data/AutoReportsScreen'), 'AutoReportsScreen');
const ContactsScreen = lazyRouteComponent(() => import('./data/ContactsScreen'), 'ContactsScreen');
const SettingsFrame = lazyRouteComponent(() => import('./SettingsFrame'), 'SettingsFrame');
const ManageScreen = lazyRouteComponent(() => import('./ManageScreen'), 'ManageScreen');
const PlasticSendScreen = lazyRouteComponent(() => import('./plastic/PlasticSendScreen'), 'PlasticSendScreen');

const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

export const isSetterPath = (pathname: string) => pathname === '/setter' || pathname.startsWith('/setter/');

/** The screens a setter moves between most, loaded at idle once the setter app is open, so a tab tap never waits on its code. */
export function preloadSetterScreens(): void {
  for (const screen of [GymScreen, SettersScreen, AssignmentScreen, BoardScreen, WallScreen, ClimbScreen, PlanScreen, CalendarScreen, SettingsFrame, ManageScreen]) void Promise.resolve(screen.preload?.()).catch(() => {});
}

/** Settings and its pages share one frame: a sheet over the map on a phone (SettingsFrame.tsx). */
const settingsRoutes = <R extends AnyRoute>(root: R) => {
  const frame = createRoute({ getParentRoute: () => root, id: 'setter-settings', component: SettingsFrame });
  return frame.addChildren([
    createRoute({ getParentRoute: () => frame, path: '/setter/$gym/users', component: UsersScreen }),
    createRoute({ getParentRoute: () => frame, path: '/setter/$gym/colors', component: ColorsScreen }),
    createRoute({ getParentRoute: () => frame, path: '/setter/$gym/tags', component: TagsScreen }),
    createRoute({ getParentRoute: () => frame, path: '/setter/$gym/targets', component: TargetsScreen }),
    createRoute({ getParentRoute: () => frame, path: '/setter/$gym/tasks', component: TasksScreen }),
    createRoute({ getParentRoute: () => frame, path: '/setter/$gym/walls', component: WallsAdminScreen }),
    createRoute({ getParentRoute: () => frame, path: '/setter/$gym/settings', component: GymSettingsScreen }),
    createRoute({ getParentRoute: () => frame, path: '/setter/$gym/export', component: ExportScreen }),
    createRoute({ getParentRoute: () => frame, path: '/setter/$gym/climber-view', component: ClimberViewSettings }),
    createRoute({ getParentRoute: () => frame, path: '/setter/$gym/gym-menu', component: GymMenuScreen }),
    createRoute({ getParentRoute: () => frame, path: '/setter/$gym/contacts', component: ContactsScreen }),
    createRoute({ getParentRoute: () => frame, path: '/setter/$gym/auto-reports', component: AutoReportsScreen }),
    createRoute({ getParentRoute: () => frame, path: '/setter/$gym/manage', component: ManageScreen }),
  ]);
};

export const setterRoutes = <R extends AnyRoute>(root: R) => [
  createRoute({
    getParentRoute: () => root,
    path: '/setter',
    component: SetterHome,
    // The page asked for before sign-in, to go back to after it (next.ts).
    validateSearch: (search: Record<string, unknown>): { next?: string } => {
      const next = safeNext(search.next);
      return next ? { next } : {};
    },
  }),
  createRoute({ getParentRoute: () => root, path: '/setter/$gym', component: GymScreen }),
  createRoute({
    getParentRoute: () => root,
    path: '/setter/$gym/wall/$wall',
    component: WallScreen,
    // `?set=` shows a pending or past set instead of the current one.
    validateSearch: (search: Record<string, unknown>): { set?: string } => (typeof search.set === 'string' && search.set ? { set: search.set } : {}),
  }),
  createRoute({
    getParentRoute: () => root,
    path: '/setter/$gym/climb/$climb',
    component: ClimbScreen,
    // `?row=` opens that row of the climb page (the card's setter avatar opens Setter).
    validateSearch: (search: Record<string, unknown>): { row?: 'setter' | 'location' | 'tags' } =>
      search.row === 'setter' || search.row === 'location' || search.row === 'tags' ? { row: search.row } : {},
  }),
  createRoute({ getParentRoute: () => root, path: '/setter/$gym/setters', component: SettersScreen }),
  createRoute({
    getParentRoute: () => root,
    path: '/setter/$gym/wall/$wall/reset',
    component: ResetScreen,
    // `?mode=fill` adds climbs to the pending or current set instead of planning a new one.
    validateSearch: (search: Record<string, unknown>): { mode?: 'fill' } => (search.mode === 'fill' ? { mode: 'fill' } : {}),
  }),
  createRoute({
    getParentRoute: () => root,
    path: '/setter/$gym/plan',
    component: PlanScreen,
    validateSearch: (search: Record<string, unknown>): { date?: string } =>
      typeof search.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(search.date) ? { date: search.date } : {},
  }),
  createRoute({
    getParentRoute: () => root,
    path: '/setter/$gym/day/$date',
    component: BoardScreen,
    // The map board; `?board=1` is today's plan made the old way, on the map board instead of the setting day.
    validateSearch: (search: Record<string, unknown>): { board?: 1 } => (String(search.board) === '1' ? { board: 1 as const } : {}),
  }),
  createRoute({
    getParentRoute: () => root,
    path: '/setter/$gym/assignment',
    component: AssignmentScreen,
    // `?date=` is the set day shown (today without it); `?zone=` is the wall whose tab is open (the first without it).
    validateSearch: (search: Record<string, unknown>): { date?: string; zone?: string } => ({
      ...(isDay(search.date) ? { date: search.date } : {}),
      ...(typeof search.zone === 'string' && search.zone ? { zone: search.zone } : {}),
    }),
  }),
  createRoute({
    getParentRoute: () => root,
    path: '/setter/$gym/calendar',
    component: CalendarScreen,
    validateSearch: (search: Record<string, unknown>): { month?: string } =>
      typeof search.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(search.month) ? { month: search.month } : {},
  }),
  createRoute({
    getParentRoute: () => root,
    path: '/setter/$gym/reports',
    component: ReportsScreen,
    // `from` and `to` keep the Setters tab's range when switching tabs. Any tab name passes here; ReportsScreen's TABS
    // decides which exist (an unknown one shows Setters), so adding a tab is one entry there.
    validateSearch: (search: Record<string, unknown>): { tab?: string; from?: string; to?: string } => ({
      ...(typeof search.tab === 'string' && /^[a-z]{1,20}$/.test(search.tab) ? { tab: search.tab } : {}),
      ...(isDay(search.from) && isDay(search.to) ? { from: search.from, to: search.to } : {}),
    }),
  }),
  createRoute({ getParentRoute: () => root, path: '/setter/$gym/walls/new', component: NewWallScreen }),
  createRoute({ getParentRoute: () => root, path: '/setter/$gym/walls/$wall/line', component: WallLineScreen }),
  createRoute({
    getParentRoute: () => root,
    path: '/setter/$gym/cards',
    component: CardsScreen,
    validateSearch: (search: Record<string, unknown>): { wall?: string } => (typeof search.wall === 'string' && search.wall ? { wall: search.wall } : {}),
  }),
  createRoute({ getParentRoute: () => root, path: '/setter/$gym/plastic/$date', component: PlasticSendScreen }),
  // The fix list is gone; stored notices and old app builds still link here, so they land on that day's board.
  createRoute({
    getParentRoute: () => root,
    path: '/setter/$gym/fix/$date',
    beforeLoad: ({ params }) => {
      throw redirect({ to: '/setter/$gym/day/$date', params: { gym: params.gym, date: params.date }, replace: true });
    },
  }),
  settingsRoutes(root),
];
