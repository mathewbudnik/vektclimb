// On the board, under the date: one button that publishes every wall set that day (head setters), beside the count of
// climbs that aren't ready, which opens the fix list. Once the day is up it shows only what was left off the map.
import { Link } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { SetterDay } from '@vekt/shared';
import { useSetterGym } from '../api';
import { READY_KEY, fixLine, readyCounts, useDayReady } from '../apiPublish';
import { primary } from '../SetterShell';
import { PublishDaySheet } from './PublishDaySheet';

type Props = { slug: string; date: string; day: SetterDay };

export function PublishDayButton({ slug, date, day }: Props) {
  const qc = useQueryClient();
  const gym = useSetterGym(slug);
  const ready = useDayReady(slug, date);
  const [open, setOpen] = useState(false);
  // The board re-reads the day every few seconds; when it moved, what is ready may have too.
  const rev = day.rev;
  useEffect(() => {
    void qc.invalidateQueries({ queryKey: READY_KEY(slug, date) });
  }, [qc, slug, date, rev]);

  if (!ready.data) return null;
  const counts = readyCounts(ready.data);
  const line = fixLine(counts);
  const canPublish = gym.data?.role === 'admin' && day.walls.some((w) => w.set?.status === 'pending');
  if (!canPublish && !line && !open) return null;
  return (
    <div className="flex items-center justify-between gap-3">
      {canPublish ? (
        <button type="button" className={`${primary} min-h-10`} onClick={() => setOpen(true)}>
          Publish day
        </button>
      ) : (
        <span />
      )}
      {line && (
        <Link to="/setter/$gym/fix/$date" params={{ gym: slug, date }} className={`inline-flex min-h-11 items-center text-[15px] underline decoration-hair-strong underline-offset-4 ${line.urgent ? 'font-semibold text-ink-vermilion-text' : 'text-fg-muted'}`}>
          {line.text}
        </Link>
      )}
      {open && <PublishDaySheet slug={slug} date={date} ready={ready.data} onClose={() => setOpen(false)} />}
    </div>
  );
}
