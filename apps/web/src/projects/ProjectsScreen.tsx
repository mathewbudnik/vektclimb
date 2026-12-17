// Projects (from You): the climbs you marked as projects, open ones then sent ones, private to you.
// Strava's plain list: a stats row, then hairline rows; a row opens its wall on the map.
import { Link, useRouter } from '@tanstack/react-router';
import { gymInfo, holdFill, type ProjectRow } from '@vekt/shared';
import type { ReactNode } from 'react';
import { Frame } from '../design/Frame';
import { RemixIcon } from '../design/remixIcons';
import { useGym } from '../gym/GymContext';
import { ordinal } from '../log/TickRows';
import { mapFirstOn } from '../map/mapFirst';
import { ProjectsSheetPage } from '../mapfirst/sheets/ProjectsSheet';
import { useMe } from '../session';
import { triesText } from './copy';
import { useProjects } from './useProjects';

// The wall sheet's short date.
const fmtDate = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

const MUTED = 'text-[13px] text-fg-muted';

function BackButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      aria-label="Back"
      onClick={() => (window.history.length > 1 ? router.history.back() : void router.navigate({ to: '/profile' }))}
      className="vekt-press grid size-11 place-items-center"
    >
      <RemixIcon name="arrowLeft" className="size-6" />
    </button>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className={MUTED}>{label}</span>
      <span className="text-[22px] leading-tight font-semibold tabular-nums">{value}</span>
    </div>
  );
}

/** A sent project's try: "Flash" for the first, "6th try" after; nothing when unknown. */
const sentTry = (n: number | null): string | null => (n === null ? null : n === 1 ? 'Flash' : `${ordinal(n)} try`);

/** One project: hold dot, grade and hold, where; the right side says how it stands. Opens its wall on the map. */
function ProjectLine({ row, meta, right, sub }: { row: ProjectRow; meta: string; right: string | null; sub?: string | null }) {
  const router = useRouter();
  const { slug, setGym } = useGym();
  const href = `/?wall=${encodeURIComponent(row.wallId)}`;
  return (
    <li data-project={row.climbId} className="border-t border-hair">
      <a
        href={href}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
          e.preventDefault();
          // The wall lives on its own gym's map: switch first, then open it there.
          if (row.gym !== slug) setGym(row.gym);
          void router.navigate({ to: '/', search: { wall: row.wallId } } as never);
        }}
        className="vekt-press flex min-h-14 items-center gap-3 py-2.5"
      >
        <span aria-hidden="true" className="size-3 shrink-0 rounded-full ring-[1.5px] ring-hair-strong" style={{ background: holdFill(row.holdColor) ?? row.holdColor }} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[16px] font-semibold">
            {row.grade} {row.hold}
          </span>
          <span className={`truncate ${MUTED}`}>{meta}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end">
          {right && <span className="text-[16px] font-semibold tabular-nums">{right}</span>}
          {sub && <span className={MUTED}>{sub}</span>}
        </span>
      </a>
    </li>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="px-4 pt-4 pb-2 lg:px-8">
      <h2 className="pb-2 text-[16px] font-semibold">{title}</h2>
      <ul>{children}</ul>
    </section>
  );
}

const BAND = <div aria-hidden="true" className="h-2 bg-tile" />;

function Line({ children }: { children: ReactNode }) {
  return <p className="px-4 py-6 text-[15px] leading-[1.4] text-fg-muted lg:px-8">{children}</p>;
}

/** Map-first (switch on): Projects is a sheet over the map, shown in place here. Switch off: the page as before. */
export function ProjectsScreen() {
  return mapFirstOn() ? <ProjectsSheetPage /> : <ProjectsPage />;
}

function ProjectsPage() {
  const me = useMe();
  const signedIn = me.data?.profileComplete === true;
  const projects = useProjects(signedIn);
  const data = projects.data;

  let body: ReactNode;
  if (me.isPending || (signedIn && projects.isPending)) body = <Line>Loading projects</Line>;
  else if (!signedIn)
    body = (
      <div data-projects-signed-out className="flex flex-col items-start gap-2 px-4 py-6 lg:px-8">
        <p className="text-[15px] leading-[1.4]">Sign in to keep projects.</p>
        <Link to="/onboarding" className="vekt-press -ml-2 inline-flex min-h-11 items-center px-2 text-[15px] font-semibold underline underline-offset-4">
          Sign in
        </Link>
      </div>
    );
  else if (!data)
    body = (
      <div role="alert" className="flex flex-col items-start gap-2 px-4 py-6 lg:px-8">
        <p className="text-[15px]">Could not load your projects.</p>
        <button type="button" onClick={() => void projects.refetch()} className="vekt-press -ml-2 inline-flex min-h-11 items-center px-2 text-[15px] font-semibold underline underline-offset-4">
          Try again
        </button>
      </div>
    );
  else if (data.open.length === 0 && data.sent.length === 0)
    body = (
      <p data-projects-empty className="px-4 py-6 text-[15px] leading-[1.4] lg:px-8">
        No projects yet. Tap a climb on the map, then Project.
      </p>
    );
  else
    body = (
      <div data-projects className="lg:max-w-[720px]">
        <div className="grid grid-cols-3 px-4 py-4 lg:px-8">
          <Stat label="Open" value={data.open.length} />
          <Stat label="Sent" value={data.sent.length} />
          <Stat label="Tries" value={data.tries} />
        </div>
        {data.open.length > 0 && (
          <>
            {BAND}
            <Section title="Open">
              {data.open.map((r) => (
                <ProjectLine
                  key={r.climbId}
                  row={r}
                  meta={`${r.wall} · ${gymInfo(r.gym).name}`}
                  right={triesText(r.tries)}
                  sub={r.setStartedAt ? `Set ${fmtDate(r.setStartedAt)}` : null}
                />
              ))}
            </Section>
          </>
        )}
        {data.sent.length > 0 && (
          <>
            {BAND}
            <Section title="Sent">
              {data.sent.map((r) => (
                <ProjectLine key={r.climbId} row={r} meta={r.sentAt ? `${r.wall} · ${fmtDate(r.sentAt)}` : r.wall} right={sentTry(r.sentOnTry)} />
              ))}
            </Section>
          </>
        )}
        <p className="px-4 pt-2 pb-8 text-[13px] leading-[1.4] text-fg-muted lg:px-8">
          Only you see your projects. A project leaves this list when its set comes down.
        </p>
      </div>
    );

  return (
    <Frame title="Projects" back={<BackButton />}>
      <div className="absolute inset-0 overflow-y-auto">{body}</div>
    </Frame>
  );
}
