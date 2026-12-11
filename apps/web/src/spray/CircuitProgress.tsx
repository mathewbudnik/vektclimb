// How far a climber is through a circuit: a bar and the words. The count is of the problems the viewer can see.
import { circuitProgress } from './listsCopy';

export function CircuitProgress({ sent, count }: { sent: number; count: number }) {
  if (count === 0) return <p className="text-[13px] text-fg-muted">{circuitProgress(sent, count)}</p>;
  const share = Math.min(100, Math.round((sent / count) * 100));
  return (
    <div className="flex flex-col gap-1">
      <div role="progressbar" aria-label="Circuit progress" aria-valuemin={0} aria-valuenow={sent} aria-valuemax={count} aria-valuetext={circuitProgress(sent, count)} className="h-1.5 w-full overflow-hidden rounded-full bg-tile ring-1 ring-inset ring-hair-strong">
        <div className="h-full rounded-full bg-fg" style={{ width: `${share}%` }} />
      </div>
      <p className="text-[13px] text-fg-muted">{circuitProgress(sent, count)}</p>
    </div>
  );
}
