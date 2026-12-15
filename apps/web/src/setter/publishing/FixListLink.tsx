// Under the Today card: how many of the day's climbs aren't published (or aren't ready yet), linking to the fix list.
// Nothing when every climb is ready or live.
import { Link } from '@tanstack/react-router';
import { RemixIcon } from '../../design/remixIcons';
import { fixLine, readyCounts, useDayReady } from '../apiPublish';
import { rowLight } from '../fields';

type Props = { slug: string; date: string };

export function FixListLink({ slug, date }: Props) {
  const ready = useDayReady(slug, date);
  const line = ready.data ? fixLine(readyCounts(ready.data)) : null;
  if (!line) return null;
  return (
    <Link to="/setter/$gym/fix/$date" params={{ gym: slug, date }} {...rowLight} className="vekt-glass-row mx-4 mt-3 flex min-h-[50px] items-center justify-between gap-3 rounded-[14px] bg-white/[0.06] px-4 text-[15px] lg:mx-8">
      <span className="font-semibold">Fix list</span>
      <span className={`ml-auto ${line.urgent ? 'font-semibold text-ink-vermilion-text' : 'text-fg-muted'}`}>{line.text}</span>
      <RemixIcon name="arrowRightS" className="size-5 shrink-0 text-[#6F6E76]" />
    </Link>
  );
}
