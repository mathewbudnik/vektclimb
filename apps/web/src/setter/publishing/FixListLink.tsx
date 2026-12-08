// Under the Today card: how many of the day's climbs aren't published (or aren't ready yet), linking to the fix list.
// Nothing when every climb is ready or live.
import { Link } from '@tanstack/react-router';
import { fixLine, readyCounts, useDayReady } from '../apiPublish';

type Props = { slug: string; date: string };

export function FixListLink({ slug, date }: Props) {
  const ready = useDayReady(slug, date);
  const line = ready.data ? fixLine(readyCounts(ready.data)) : null;
  if (!line) return null;
  return (
    <Link to="/setter/$gym/fix/$date" params={{ gym: slug, date }} className="mx-4 mt-3 flex min-h-11 items-center justify-between rounded-xl border border-hair px-4 text-[15px] lg:mx-8">
      <span className="font-semibold">Fix list</span>
      <span className={line.urgent ? 'font-semibold text-ink-vermilion-text' : 'text-fg-muted'}>{line.text}</span>
    </Link>
  );
}
