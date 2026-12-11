// How far a climber is through a circuit: a bar and the words. The count is of the problems the viewer can see.
import { circuitProgress } from './listsCopy';

export function CircuitProgress({ sent, count }: { sent: number; count: number }) {
  if (count === 0) return <p className="text-[13px] text-fg-muted">{circuitProgress(sent, count)}</p>;
  return (
    <div className="flex flex-col gap-1">
      <progress value={sent} max={count} aria-label="Circuit progress" className="h-1.5 w-full appearance-none overflow-hidden rounded-full bg-tile accent-[var(--fg)] ring-1 ring-inset ring-hair-strong [&::-moz-progress-bar]:bg-fg [&::-webkit-progress-bar]:bg-tile [&::-webkit-progress-value]:bg-fg" />
      <p className="text-[13px] text-fg-muted">{circuitProgress(sent, count)}</p>
    </div>
  );
}
