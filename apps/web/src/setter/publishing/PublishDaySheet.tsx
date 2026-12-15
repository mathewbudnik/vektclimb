// Publishing the day: one confirm that names the walls and how many climbs go live, then what went live and any climb
// that didn't, with why. There is no choosing: everything ready goes up, and what isn't is kept and its people are told.
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { problemsText, type DayReady, type PublishDayResult, type PublishProblem, type ReadyRow } from '@vekt/shared';
import { useRefreshSetter } from '../api';
import { publishDay, readyCounts } from '../apiPublish';
import { dayLabel } from '../calendar';
import { Btn, glassLink, rows as groupRows } from '../fields';
import { nClimbs } from '../grades';
import { Sheet } from '../Sheet';
import { Swatch } from '../Swatch';

type Props = { slug: string; date: string; ready: DayReady; onClose: () => void };

/** One climb that stayed off the map: its colour, grade, whose it is and why. */
export function HeldRow({ row, problems }: { row: ReadyRow | undefined; problems: PublishProblem[] }) {
  return (
    <li className="grid min-h-14 grid-cols-[auto_3.5rem_1fr] items-center gap-3 px-4 py-1 text-[15px]">
      <Swatch color={row?.color ?? undefined} />
      <span className="font-semibold tabular-nums">{row?.grade ?? ''}</span>
      <span className="min-w-0">
        <span className="block truncate">{row?.holderName ?? 'Nobody yet'}</span>
        <span className="block text-[13px] text-ink-vermilion-text">{problemsText(problems) || 'ready'}</span>
      </span>
    </li>
  );
}

export function PublishDaySheet({ slug, date, ready, onClose }: Props) {
  const refresh = useRefreshSetter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [result, setResult] = useState<PublishDayResult | null>(null);
  // The read the confirm was made from names the climbs in the answer (their colour, grade and holder).
  const [before] = useState(ready);
  const counts = readyCounts(before);
  const rows = new Map(before.walls.flatMap((w) => w.problems.map((p) => [p.climbId, p] as const)));
  const wallName = new Map(before.walls.map((w) => [w.wallId, w.wallName]));
  const fixList = (
    <Link to="/setter/$gym/fix/$date" params={{ gym: slug, date }} className={`${glassLink} shrink-0`} onClick={onClose}>
      Fix list
    </Link>
  );

  const go = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const out = await publishDay(slug, date);
      setResult(out);
      await refresh().catch(() => undefined);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  if (result) {
    const live = result.published.reduce((n, p) => n + p.climbs, 0);
    return (
      <Sheet
        label="Published"
        onClose={onClose}
        footer={
          <div className="flex gap-2">
            {result.heldBack.length > 0 && fixList}
            <Btn kind="fill" className="flex-1" onClick={onClose}>
              Done
            </Btn>
          </div>
        }
      >
        <h2 className="type-title">{live > 0 ? `${nClimbs(live)} live on the map` : 'Nothing was published'}</h2>
        {result.published.length > 0 && (
          <ul className={`${groupRows} text-[15px]`}>
            {result.published.map((p) => (
              <li key={p.wallId} className="flex min-h-[50px] items-center justify-between gap-3 px-4">
                <span className="text-[16px]">{wallName.get(p.wallId) ?? 'Wall'}</span>
                <span className="tabular-nums text-fg-muted">{p.climbs}</span>
              </li>
            ))}
          </ul>
        )}
        {result.heldBack.length > 0 && (
          <>
            <h3 className="px-1 pt-1 text-[13px] font-semibold text-ink-vermilion-text">{nClimbs(result.heldBack.length)} not published</h3>
            <ul className={groupRows}>
              {result.heldBack.map((h) => (
                <HeldRow key={h.climbId} row={rows.get(h.climbId)} problems={h.problems as PublishProblem[]} />
              ))}
            </ul>
          </>
        )}
      </Sheet>
    );
  }

  return (
    <Sheet
      label="Publish day"
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn kind="fill" className="flex-1" disabled={busy || counts.climbs === 0} onClick={() => void go()}>
            Publish {nClimbs(counts.climbs)}
          </Btn>
        </div>
      }
    >
      <h2 className="type-title">Publish {dayLabel(date, 'weekday')}</h2>
      {counts.walls.length > 0 ? (
        <p className="text-[15px]">
          <span className="font-semibold">{counts.walls.join(', ')}</span>
          <span className="text-fg-muted"> · what’s up there now comes off the map</span>
        </p>
      ) : (
        <p className="text-[15px] text-fg-muted">No climb is ready yet.</p>
      )}
      {counts.notReady > 0 && (
        <div className="flex items-center justify-between gap-3">
          <p className="text-[15px] text-ink-vermilion-text">{nClimbs(counts.notReady)} not ready: kept off the map, and their setters are told.</p>
          {fixList}
        </div>
      )}
      {counts.staying.length > 0 && <p className="text-[15px] text-fg-muted">{counts.staying.join(', ')}: nothing ready, stays planned.</p>}
      {failed && <p className="text-[15px] text-ink-vermilion-text" role="alert">That didn’t go through. Try again.</p>}
    </Sheet>
  );
}
