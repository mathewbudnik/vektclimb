// /setter/$gym/fix/$date: the pass before lunch, and where an "isn't published" notice leads. Only the day's climbs that
// are not on the map and not ready (or, once the day is up, were left off it), by wall. A row opens the climb; a climb
// that has been fixed on a wall that is up gets "Publish this climb".
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useState } from 'react';
import { problemsText, type DayReady, type ReadyRow } from '@vekt/shared';
import { myStaffId, useRefreshSetter, useSetterGym, useSetterMe } from '../api';
import { notReadyLine, publishClimb, rowTarget, useDayReady } from '../apiPublish';
import { dayLabel } from '../calendar';
import { EntrySheet } from '../EntrySheet';
import { nClimbs } from '../grades';
import { Btn, fillLink, rowLight, rows, sectionTitle } from '../fields';
import { Note, SetterShell } from '../SetterShell';
import { Swatch } from '../Swatch';
import { notYoursLine } from '../wallList';

type Wall = DayReady['walls'][number];
type WallProps = { wall: Wall; me: string | undefined; admin: boolean; busy: string | null; onOpen: (row: ReadyRow, wall: Wall) => void; onPublish: (row: ReadyRow) => void };

/** One wall's rows. */
export function FixWall({ wall, me, admin, busy, onOpen, onPublish }: WallProps) {
  const up = wall.status === 'current';
  return (
    <section className="px-4 py-4 lg:px-0" aria-label={wall.wallName}>
      <header className="flex items-baseline justify-between gap-3 px-1 pb-2">
        <h2 className={sectionTitle}>{wall.wallName}</h2>
        <span className="text-[13px] text-fg-muted">{up ? `Live · ${wall.ready} on the map` : `Planned · ${wall.ready} ready`}</span>
      </header>
      <ul className={rows}>
        {wall.problems.map((row) => {
          const why = problemsText(row.problems);
          const mine = admin || (row.holder !== null && row.holder === me);
          return (
            <li key={row.climbId} className="flex items-center gap-2 pr-3">
              <button type="button" {...rowLight} className="vekt-glass-row grid min-h-14 min-w-0 flex-1 cursor-pointer grid-cols-[auto_3.5rem_1fr] items-center gap-3 py-1 pl-4 text-left" onClick={() => onOpen(row, wall)}>
                <Swatch color={row.color ?? undefined} />
                <span className="text-[15px] font-semibold tabular-nums">{row.grade}</span>
                <span className="min-w-0">
                  <span className="block truncate text-[15px]">{row.holderName ?? 'Nobody yet'}</span>
                  <span className={`block text-[13px] ${why ? 'text-ink-vermilion-text' : 'text-fg-muted'}`}>
                    {[why || (up ? 'ready' : ''), row.color?.retired ? 'colour retired' : ''].filter(Boolean).join(' · ')}
                  </span>
                </span>
              </button>
              {row.canPublish && mine && (
                <Btn kind="fill" className="px-4 text-[14px]" disabled={busy !== null} onClick={() => onPublish(row)}>
                  Publish this climb
                </Btn>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function FixListScreen() {
  const { gym: slug, date } = useParams({ strict: false }) as { gym: string; date: string };
  const navigate = useNavigate();
  const refresh = useRefreshSetter();
  const gym = useSetterGym(slug);
  const me = useSetterMe();
  const [entry, setEntry] = useState<string | null>(null);
  const ready = useDayReady(slug, date, { poll: entry === null });
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const title = 'Fix list';
  const back = { to: `/setter/${slug}/day/${date}`, label: 'Back to the board' };
  if (gym.isPending || ready.isPending) return <SetterShell title={title} back={back}><Note>Loading…</Note></SetterShell>;
  if (!gym.data) return <SetterShell title={title}><Note>You don’t have access to this gym, or it doesn’t exist.</Note></SetterShell>;
  const g = gym.data;
  const shell = { slug: g.slug, name: g.name, role: g.role };
  if (!ready.data) return <SetterShell gym={shell} title={title} back={back}><Note>The list didn’t load. Reload and try again.</Note></SetterShell>;
  const walls = ready.data.walls.filter((w) => w.problems.length > 0);
  const count = walls.reduce((n, w) => n + w.problems.length, 0);

  const open = (row: ReadyRow, wall: Wall) => {
    setProblem(null);
    const to = rowTarget(row, wall.status);
    if (to === 'plan') void navigate({ to: '/setter/$gym/plan', params: { gym: slug }, search: { date } });
    else if (to === 'editor') void navigate({ to: '/setter/$gym/climb/$climb', params: { gym: slug, climb: row.climbId } });
    else setEntry(row.climbId);
  };
  const publish = async (row: ReadyRow) => {
    setBusy(row.climbId);
    setProblem(null);
    try {
      await publishClimb(row.climbId);
    } catch (e) {
      setProblem(notReadyLine(e) ?? notYoursLine(e) ?? 'That didn’t go through. Try again.');
    }
    await refresh().catch(() => undefined);
    setBusy(null);
  };

  return (
    <SetterShell gym={shell} title={title} back={back} action={<span className="text-[15px] text-fg-muted">{dayLabel(date, 'weekday')}</span>}>
      {problem && <p className="px-4 py-3 text-[15px] text-ink-vermilion-text lg:px-8" role="alert">{problem}</p>}
      {walls.length === 0 ? (
        <div className="flex flex-col items-start gap-4 px-4 py-6 lg:px-8">
          <p className="text-[15px]">Nothing to fix. {ready.data.walls.length ? 'Every climb set this day is ready or live.' : 'Nothing is planned for this day.'}</p>
          <Link to="/setter/$gym/day/$date" params={{ gym: slug, date }} className={fillLink}>
            Open the board
          </Link>
        </div>
      ) : (
        <div className="lg:px-8">
          <p className="px-4 pt-3 text-[13px] text-fg-muted lg:px-0">{nClimbs(count)} not on the map</p>
          <div className="lg:grid lg:grid-cols-2 lg:gap-x-8">
            {walls.map((w) => (
              <FixWall key={w.setId} wall={w} me={myStaffId(me.data?.email, g.staff)} admin={g.role === 'admin'} busy={busy} onOpen={open} onPublish={(row) => void publish(row)} />
            ))}
          </div>
        </div>
      )}
      {entry && <EntrySheet slug={slug} climbId={entry} onClose={() => setEntry(null)} />}
    </SetterShell>
  );
}
