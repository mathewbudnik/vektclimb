// The setter app's frame, laid out like Plastic: a sidebar of sections on a laptop; on a phone the sidebar opens
// from the menu button in the top bar.
import { Link, Navigate, useNavigate, useRouterState } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { RemixIcon } from '../design/remixIcons';
import { signOut } from '../session';
import { useSetterDue, useSetterMe } from './api';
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

function NavLink({ to, children, onClick }: { to: string; children: ReactNode; onClick?: () => void }) {
  return (
    <Link
      to={to}
      onClick={onClick}
      activeOptions={{ exact: true }}
      className="flex min-h-11 items-center rounded-lg px-3 text-[15px] font-semibold text-fg-muted hover:bg-tile data-[status=active]:bg-tile data-[status=active]:text-fg"
    >
      {children}
    </Link>
  );
}

/** Today's board, today being the gym's day (the viewer's own day until the gym's is known). */
function TodayLink({ slug, onPick }: { slug: string; onPick?: () => void }) {
  const due = useSetterDue(slug);
  const today = due.data?.today ?? new Date().toLocaleDateString('en-CA');
  return (
    <NavLink to={`/setter/${slug}/day/${today}`} onClick={onPick}>
      Today’s board
    </NavLink>
  );
}

function Sidebar({ gym, onPick }: { gym: Props['gym']; onPick?: () => void }) {
  const me = useSetterMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const out = async () => {
    await signOut().catch(() => {});
    await qc.invalidateQueries({ queryKey: ['setter'] });
    void navigate({ to: '/setter' });
  };
  return (
    <nav className="flex h-full flex-col gap-1 p-3" aria-label="Setter sections">
      <div className="px-3 pb-3 pt-1">
        <p className="text-[13px] font-semibold text-fg-muted">VEKT setter</p>
        {gym && <p className="mt-1 text-[17px] font-semibold">{gym.name}</p>}
      </div>
      {gym && (
        <>
          <NavLink to={`/setter/${gym.slug}`} onClick={onPick}>What’s due</NavLink>
          <TodayLink slug={gym.slug} onPick={onPick} />
          <NavLink to={`/setter/${gym.slug}/plan`} onClick={onPick}>Plan a day</NavLink>
          <NavLink to={`/setter/${gym.slug}/tasks`} onClick={onPick}>Tasks</NavLink>
          <NavLink to={`/setter/${gym.slug}/calendar`} onClick={onPick}>Calendar</NavLink>
          <NavLink to={`/setter/${gym.slug}/reports`} onClick={onPick}>Reports</NavLink>
          <NavLink to={`/setter/${gym.slug}/cards`} onClick={onPick}>Cards</NavLink>
          <NavLink to={`/setter/${gym.slug}/export`} onClick={onPick}>Export</NavLink>
          <NavLink to={`/setter/${gym.slug}/assignment`} onClick={onPick}>Assignment</NavLink>
          <p className="mt-4 px-3 pb-1 text-[13px] font-semibold text-fg-muted">Settings</p>
          {gym.role === 'admin' && <NavLink to={`/setter/${gym.slug}/users`} onClick={onPick}>Users</NavLink>}
          {gym.role === 'admin' && <NavLink to={`/setter/${gym.slug}/walls`} onClick={onPick}>Walls</NavLink>}
          {gym.role === 'admin' && <NavLink to={`/setter/${gym.slug}/settings`} onClick={onPick}>Gym settings</NavLink>}
          {gym.role === 'admin' && <NavLink to={`/setter/${gym.slug}/climber-view`} onClick={onPick}>What climbers see</NavLink>}
          <NavLink to={`/setter/${gym.slug}/colors`} onClick={onPick}>Colours</NavLink>
          <NavLink to={`/setter/${gym.slug}/targets`} onClick={onPick}>Targets</NavLink>
        </>
      )}
      <div className="mt-auto flex flex-col gap-1 border-t border-hair pt-3">
        {(me.data?.gyms.length ?? 0) > 1 && <NavLink to="/setter" onClick={onPick}>Switch gym</NavLink>}
        {me.data && (
          <>
            <p className="truncate px-3 text-[13px] text-fg-muted">{me.data.email}</p>
            <button type="button" onClick={out} className="flex min-h-11 items-center rounded-lg px-3 text-left text-[15px] font-semibold text-fg-muted hover:bg-tile">
              Sign out
            </button>
          </>
        )}
      </div>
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
    <div className="grid h-dvh grid-cols-[minmax(0,1fr)] bg-bg text-fg lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="hidden border-r border-hair lg:block">
        <Sidebar gym={gym} />
      </aside>
      <div className="flex min-h-0 flex-col">
        <header className="box-content grid h-14 shrink-0 grid-cols-[3rem_1fr_auto] items-center border-b border-hair px-2 pt-[env(safe-area-inset-top)] lg:grid-cols-[auto_1fr_auto] lg:px-6">
          {back ? (
            <Link to={back.to} aria-label={back.label} className="grid size-11 place-items-center">
              <RemixIcon name="arrowLeft" />
            </Link>
          ) : (
            <button type="button" aria-label="Menu" onClick={() => setOpen(true)} className="grid size-11 place-items-center lg:invisible lg:w-0">
              <svg viewBox="0 0 24 24" className="size-6" fill="currentColor" aria-hidden="true">
                <path d={MENU} />
              </svg>
            </button>
          )}
          <h1 className="truncate text-center text-[17px] font-semibold lg:text-left">{title}</h1>
          <div className="flex min-w-11 items-center justify-end gap-1">
            {gym && <Bell slug={gym.slug} />}
            {action}
          </div>
        </header>
        <OfflineBar />
        <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Setter sections">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 w-[280px] bg-bg pt-[env(safe-area-inset-top)] shadow-xl">
            <Sidebar gym={gym} onPick={() => setOpen(false)} />
          </div>
        </div>
      )}
    </div>
  );
}

/** A full-width message in the content area: loading, errors, empty lists. */
export function Note({ children }: { children: ReactNode }) {
  return <p className="px-4 py-6 text-[15px] text-fg-muted lg:px-8">{children}</p>;
}

/** The indigo pill for a screen's one main action. */
export const primary =
  'vekt-press inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-indigo px-5 text-[15px] font-semibold text-white disabled:opacity-40';
