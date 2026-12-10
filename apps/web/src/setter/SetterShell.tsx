// The setter app's frame, laid out like Plastic: Gym, Map, Setters, Assignment, Profile, then the gym's walls by name, in
// a sidebar on a laptop; on a phone the sidebar opens from the menu button in the top bar and scrolls. Gym is the walls
// list with Calendar, Reports and Settings; Profile opens the signed-in account (switch gym, sign out).
import { Link, Navigate, useNavigate, useRouterState, useSearch } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { RemixIcon, type RemixName } from '../design/remixIcons';
import { signOut } from '../session';
import { useSetterGym, useSetterMe, wallLabel } from './api';
import { kindOf, useSetterRopes } from './apiRopes';
import { Bell } from './live/Bell';
import { OfflineBar } from './live/OfflineBar';

const MENU = 'M3 4H21V6H3V4ZM3 11H21V13H3V11ZM3 18H21V20H3V18Z';

type Props = {
  /** The gym the screen belongs to; no gym on the sign-in and gym-pick screens. */
  gym?: { slug: string; name: string; role: 'admin' | 'setter' };
  title: string;
  /** Where the back arrow goes, when the screen has one. */
  back?: { to: string; label: string };
  /** A button on the right of the top bar. */
  action?: ReactNode;
  children: ReactNode;
};

const navItem = 'flex min-h-11 items-center rounded-lg px-3 text-left text-body font-semibold hover:bg-tile';

/** A section link. `active` decides the highlight when the address alone can't (Gym and Map share a path). */
function NavLink({ to, search, active, children, onClick }: { to: string; search?: Record<string, string>; active?: boolean; children: ReactNode; onClick?: () => void }) {
  if (active === undefined) {
    return (
      <Link to={to} onClick={onClick} activeOptions={{ exact: true }} className={`${navItem} text-fg-muted data-[status=active]:bg-tile data-[status=active]:text-fg`}>
        {children}
      </Link>
    );
  }
  return (
    // Exact search matching keeps the router's own aria-current off the link that isn't `active`.
    <Link to={to} search={search ?? {}} onClick={onClick} activeOptions={{ exact: true, includeSearch: true }} aria-current={active ? 'page' : undefined} className={`${navItem} ${active ? 'bg-tile text-fg' : 'text-fg-muted'}`}>
      {children}
    </Link>
  );
}

/** The gym's walls, as Plastic lists them under its sections: boulder walls, then rope walls. */
function WallLinks({ slug, onPick }: { slug: string; onPick?: () => void }) {
  const gym = useSetterGym(slug);
  const ropes = useSetterRopes(slug);
  const walls = gym.data?.walls ?? [];
  if (walls.length === 0) return null;
  const groups: [string, typeof walls][] = [
    ['Walls (Bouldering)', walls.filter((w) => kindOf(ropes.data, w.id) === 'boulder')],
    ['Walls (Routes)', walls.filter((w) => kindOf(ropes.data, w.id) === 'rope')],
  ];
  return (
    <>
      {groups
        .filter(([, list]) => list.length > 0)
        .map(([label, list]) => (
          <div key={label} className="mt-4 flex flex-col">
            <p className="px-3 pb-1 text-meta font-semibold text-fg-muted">{label}</p>
            {list.map((w) => (
              <Link
                key={w.id}
                to={`/setter/${slug}/wall/${w.id}`}
                onClick={onPick}
                className="flex min-h-10 items-center rounded-lg px-3 text-body text-fg-muted hover:bg-tile data-[status=active]:bg-tile data-[status=active]:text-fg"
              >
                {wallLabel(slug, w.name)}
              </Link>
            ))}
          </div>
        ))}
    </>
  );
}

function Sidebar({ gym, onPick }: { gym: Props['gym']; onPick?: () => void }) {
  const me = useSetterMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { view } = useSearch({ strict: false }) as { view?: string };
  const [profile, setProfile] = useState(false);
  const out = async () => {
    await signOut().catch(() => {});
    await qc.invalidateQueries({ queryKey: ['setter'] });
    void navigate({ to: '/setter' });
  };
  const home = gym ? pathname === `/setter/${gym.slug}` : false;
  const account = me.data && (
    <>
      <p className="truncate px-3 text-meta text-fg-muted">{me.data.email}</p>
      {(me.data.gyms.length ?? 0) > 1 && <NavLink to="/setter" onClick={onPick}>Switch gym</NavLink>}
      <NavLink to="/" onClick={onPick}>Climber app</NavLink>
      <button type="button" onClick={out} className={`${navItem} text-fg-muted`}>
        Sign out
      </button>
    </>
  );
  return (
    <nav className="flex h-full flex-col overflow-y-auto overscroll-contain p-3" aria-label="Setter sections">
      <div className="px-3 pb-3 pt-1">
        <p className="text-meta font-semibold text-fg-muted">VEKT setter</p>
        {gym && <p className="mt-1 text-heading font-semibold">{gym.name}</p>}
      </div>
      {gym && (
        <>
          <div className="flex flex-col gap-1">
            <NavLink to={`/setter/${gym.slug}`} search={{ view: 'list' }} active={home && view === 'list'} onClick={onPick}>Gym</NavLink>
            <NavLink to={`/setter/${gym.slug}`} active={home && view !== 'list'} onClick={onPick}>Map</NavLink>
            {/* The team form (/users) is reached from the Setters page, so it counts as Setters too. */}
            <NavLink to={`/setter/${gym.slug}/setters`} active={[`/setter/${gym.slug}/setters`, `/setter/${gym.slug}/users`].includes(pathname)} onClick={onPick}>Setters</NavLink>
            {/* Assignment is the set-day list; the planning board behind it (/plan) counts as Assignment too. */}
            <NavLink to={`/setter/${gym.slug}/assignment`} active={[`/setter/${gym.slug}/assignment`, `/setter/${gym.slug}/plan`].includes(pathname)} onClick={onPick}>Assignment</NavLink>
            <button type="button" aria-expanded={profile} onClick={() => setProfile((p) => !p)} className={`${navItem} justify-between ${profile ? 'text-fg' : 'text-fg-muted'}`}>
              Profile
              <span aria-hidden="true" className="text-meta">{profile ? '▴' : '▾'}</span>
            </button>
            {profile && <div className="ml-3 flex flex-col gap-1 border-l border-hair pl-2">{account}</div>}
          </div>
          <WallLinks slug={gym.slug} onPick={onPick} />
        </>
      )}
      {/* No gym (sign-in, gym pick): the account sits at the bottom as before. */}
      {!gym && me.data && <div className="mt-auto flex flex-col gap-1 border-t border-hair pt-3">{account}</div>}
    </nav>
  );
}

const TAB = 'vekt-press flex h-16 w-full flex-col items-center justify-center gap-0.5 pt-1';
const PILL = 'grid h-8 w-14 place-items-center rounded-full transition-colors duration-200';

/** The phone's bottom bar: the same five slots on every setter screen. More opens the full menu with the walls and the account. */
function BottomNav({ gym, onMore }: { gym: NonNullable<Props['gym']>; onMore: () => void }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { view } = useSearch({ strict: false }) as { view?: string };
  const base = `/setter/${gym.slug}`;
  const items: { key: string; label: string; icon: RemixName; to: string; search?: Record<string, string>; active: boolean }[] = [
    { key: 'map', label: 'Map', icon: 'map', to: base, active: (pathname === base && view !== 'list') || pathname.startsWith(`${base}/wall/`) || pathname.startsWith(`${base}/climb/`) },
    { key: 'assignment', label: 'Assignment', icon: 'calendarPlus', to: `${base}/assignment`, active: [`${base}/assignment`, `${base}/plan`].includes(pathname) || pathname.startsWith(`${base}/day/`) },
    { key: 'gym', label: 'Gym', icon: 'sections', to: base, search: { view: 'list' }, active: pathname === base && view === 'list' },
    { key: 'setters', label: 'Setters', icon: 'crew', to: `${base}/setters`, active: [`${base}/setters`, `${base}/users`].includes(pathname) },
  ];
  return (
    <nav aria-label="Setter" className="border-t border-hair bg-tile pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="grid grid-cols-5">
        {items.map((it) => (
          <li key={it.key}>
            <Link to={it.to} search={it.search ?? {}} activeOptions={{ exact: true, includeSearch: true }} aria-current={it.active ? 'page' : undefined} className={`${TAB} ${it.active ? 'text-fg font-semibold' : 'text-fg-muted font-medium'}`}>
              <span className={`${PILL} ${it.active ? 'bg-indigo/20 text-yours' : ''}`}>
                <RemixIcon name={it.icon} className="size-6" />
              </span>
              <span className="text-caption">{it.label}</span>
            </Link>
          </li>
        ))}
        <li>
          <button type="button" onClick={onMore} aria-haspopup="dialog" className={`${TAB} text-fg-muted font-medium`}>
            <span className={PILL}>
              <RemixIcon name="dotsThree" className="size-6" />
            </span>
            <span className="text-caption">More</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}

export function SetterShell({ gym, title, back, action, children }: Props) {
  const [open, setOpen] = useState(false);
  const me = useSetterMe();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Signed out (or the session ran out) anywhere past the sign-in screen: back to sign-in.
  if (me.data === null && pathname !== '/setter') return <Navigate to="/setter" replace />;
  return (
    <div className="grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)_auto] bg-bg text-fg lg:grid-cols-[240px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
      <aside className="hidden min-h-0 border-r border-hair lg:block lg:row-span-1 lg:col-start-1 lg:row-start-1">
        <Sidebar gym={gym} />
      </aside>
      <div className="flex min-h-0 flex-col lg:col-start-2 lg:row-start-1">
        <header className="box-content grid h-14 shrink-0 grid-cols-[3rem_1fr_auto] items-center border-b border-hair px-2 pt-[env(safe-area-inset-top)] lg:grid-cols-[auto_1fr_auto] lg:px-6">
          {back ? (
            <Link to={back.to} aria-label={back.label} className="grid size-11 place-items-center">
              <RemixIcon name="arrowLeft" />
            </Link>
          ) : (
            <button type="button" aria-label="Menu" onClick={() => setOpen(true)} className={`grid size-11 place-items-center lg:invisible lg:w-0 ${gym ? 'invisible' : ''}`}>
              <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-hidden="true">
                <path d={MENU} />
              </svg>
            </button>
          )}
          <h1 className="truncate text-center text-heading font-semibold lg:text-left">{title}</h1>
          <div className="flex min-w-11 items-center justify-end gap-1">
            {gym && <Bell slug={gym.slug} />}
            {action}
          </div>
        </header>
        <OfflineBar />
        <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
      </div>
      {gym && <BottomNav gym={gym} onMore={() => setOpen(true)} />}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Setter sections">
          <button type="button" aria-label="Close menu" className="vekt-scrim absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <div className="vekt-drawer absolute inset-y-0 left-0 w-[280px] bg-overlay pt-[env(safe-area-inset-top)] shadow-xl">
            <Sidebar gym={gym} onPick={() => setOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}

/** A full-width message in the content area: loading, errors, empty lists. */
export function Note({ children }: { children: ReactNode }) {
  return <p className="px-4 py-6 text-body text-fg-muted lg:px-8">{children}</p>;
}

/** The indigo pill for a screen's one main action. */
export const primary =
  'vekt-press inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-indigo px-5 text-body font-semibold text-white disabled:opacity-40';
