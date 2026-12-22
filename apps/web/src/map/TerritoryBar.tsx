// The gym as one thin bar under its name while Territory is on (owner's pick 2026-12-19, "version 1"): each climber's share of the
// walls in their ink, what nobody holds left dark. The names go after a few seconds and come back on a tap, when a wall changes
// hands, and on the way back out; close in, or while the map moves, there is no bar at all.
import { useEffect, useState } from 'react';
import { percent, type Shares } from './territoryView';

const NAMES_MS = 4000;
/** You and the two who hold the most; the bar itself has everyone. */
const NAMED = 3;
const GROW = 'flex-grow 500ms cubic-bezier(.3,0,.2,1), opacity 200ms';

export function TerritoryBar({ shares, show, picked, onPick }: { shares: Shares; show: boolean; /** Only this climber's walls are coloured. */ picked: string | null; onPick: (userId: string | null) => void }) {
  const { people, free, total } = shares;
  const standing = people.map((p) => `${p.id}:${p.walls}`).join();
  const [fresh, setFresh] = useState(true);
  const [taps, setTaps] = useState(0);
  useEffect(() => {
    if (!show) return;
    setFresh(true);
    const timer = setTimeout(() => setFresh(false), NAMES_MS);
    return () => clearTimeout(timer);
  }, [standing, show, taps]);
  const names = fresh || picked !== null;
  return (
    <div
      data-territory-bar
      data-names={names}
      inert={!show}
      className="absolute left-[max(20px,env(safe-area-inset-left))] z-30 w-[272px] text-[13px] text-fg-muted"
      style={{ top: 'calc(max(14px, env(safe-area-inset-top)) + 58px)', opacity: show ? 1 : 0, pointerEvents: show ? 'auto' : 'none', transition: `opacity ${show ? 250 : 120}ms` }}
    >
      <button type="button" aria-label={`Walls held: ${[...people.map((p) => `${p.name} ${percent(p, total)}`), `open ${total ? Math.round((100 * free) / total) : 0}%`].join(', ')}`} onClick={() => setTaps((n) => n + 1)} className="-my-5 block w-full cursor-pointer py-5">
        <span aria-hidden="true" className="flex h-[6px] gap-[2px] overflow-hidden rounded-full">
          {people.filter((p) => p.walls > 0).map((p) => (
            <i key={p.id} data-share={p.id} style={{ flexGrow: p.walls, flexBasis: 0, background: p.hex, opacity: picked && picked !== p.id ? 0.25 : 1, transition: GROW }} />
          ))}
          {free > 0 && <i data-share-open style={{ flexGrow: free, flexBasis: 0, background: '#3A3A40', transition: GROW }} />}
        </span>
      </button>
      <div inert={!names} className="relative mt-1 flex w-[min(350px,calc(100vw-40px))] gap-x-3.5 tabular-nums" style={{ opacity: names ? 1 : 0, transition: 'opacity 400ms' }}>
        {people.filter((p, i) => i < NAMED || p.id === picked).map((p) => (
          <button
            key={p.id}
            type="button"
            data-share-name={p.id}
            aria-pressed={picked === p.id}
            onClick={() => onPick(picked === p.id ? null : p.id)}
            // A 44 px touch target without changing the look: the hidden after: area reaches 6 px past each side (half the gap).
            className={`relative flex h-8 min-w-0 cursor-pointer items-center gap-1.5 whitespace-nowrap after:absolute after:-inset-1.5 after:content-[''] ${p.own ? 'shrink-0 font-semibold text-fg' : ''}`}
            style={{ opacity: picked && picked !== p.id ? 0.4 : 1 }}
          >
            <i aria-hidden="true" className="size-[7px] shrink-0 rounded-full" style={{ background: p.hex }} />
            <span className="truncate">{p.name}</span> {percent(p, total)}
          </button>
        ))}
      </div>
    </div>
  );
}
