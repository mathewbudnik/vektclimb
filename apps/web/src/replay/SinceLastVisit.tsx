// "Since your last visit": on app open, if anything changed for the player (layers gained or lost,
// layers that turned CONTESTED, FAs named, sets banked), a short replay plays over the map: each
// event flips its wall (at most 600 ms apart) with one plain sentence. Skip ends it. Reduced motion
// gets a static list instead.
import type { ReplayEvent } from '@vekt/shared';
import { useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useMe } from '../session';
import type { TierName } from '../map/model';

export const LAST_VISIT_KEY = 'vekt.lastVisit';
export const STEP_MS = 600;
/** The replay plays the newest few; the static list shows all of them. */
export const MAX_STEPS = 8;

export function readLastVisit(): number | null {
  try {
    const v = Number(localStorage.getItem(LAST_VISIT_KEY));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}
export function writeLastVisit(ms: number) {
  try {
    localStorage.setItem(LAST_VISIT_KEY, String(ms));
  } catch {
    /* private mode or blocked storage: the replay just starts from the beginning next time */
  }
}

export function caption(e: ReplayEvent): string {
  switch (e.type) {
    case 'held':
      return `You took ${e.wall} at ${e.tier}${e.by ? ` from ${e.by}` : ''}`;
    case 'lost':
      return e.by ? `${e.by} took ${e.wall} at ${e.tier} from you` : `You lost ${e.wall} at ${e.tier}`;
    case 'contested':
      return `${e.wall} at ${e.tier} is contested`;
    case 'fa':
      return `You named the FA on ${e.wall}: ${e.name ?? ''}`;
    case 'banked':
      return `Banked ${e.wall} at ${e.tier}`;
  }
}

async function fetchReplay(since: number): Promise<ReplayEvent[]> {
  const res = await fetch(`/api/replay?since=${since}`, { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/replay → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.ReplaySchema.parse(await res.json()).events;
}

let started = false; // once per page load, however often the map remounts

const mark = { held: 'bg-fg', lost: 'bg-vermilion', contested: 'bg-cobalt', fa: 'bg-fg', banked: 'bg-fg' } as const;

type Props = {
  /** Switch the map to this tier before a wall flips. */
  onTier: (tier: TierName) => void;
  /** Flip this layer's wall. */
  onFlip: (layerKey: string) => void;
  /** The replay is over (or skipped): put the map back. */
  onDone: () => void;
  stepMs?: number;
};

export function SinceLastVisit({ onTier, onFlip, onDone, stepMs = STEP_MS }: Props) {
  const me = useMe();
  const reduced = useReducedMotion() ?? false;
  const [events, setEvents] = useState<ReplayEvent[] | null>(null);
  const [step, setStep] = useState(0);

  const ready = !me.isPending;
  const signedIn = me.data?.profileComplete === true;
  useEffect(() => {
    if (started || !ready) return;
    const last = readLastVisit();
    if (last === null) {
      // First ever visit: nothing to replay, just remember when.
      started = true;
      writeLastVisit(Date.now());
      return;
    }
    if (!signedIn) return; // keep the old mark: the replay is waiting for them
    started = true;
    const asked = Date.now();
    fetchReplay(last)
      .then((ev) => {
        writeLastVisit(asked);
        if (ev.length > 0) setEvents(ev);
      })
      .catch(() => {}); // try again on the next open: the mark stays
  }, [ready, signedIn]);

  // Oldest first, so the replay reads as it happened.
  const seq = events ? events.slice(0, MAX_STEPS).reverse() : [];
  const playing = events !== null && !reduced;
  useEffect(() => {
    if (!playing) return;
    const e = seq[step];
    if (!e) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (e.layerKey && e.tier) {
      onTier(e.tier);
      timers.push(setTimeout(() => onFlip(e.layerKey!), 80)); // after the tier switch has rendered
    }
    timers.push(
      setTimeout(() => {
        if (step + 1 < seq.length) setStep(step + 1);
        else finish();
      }, stepMs),
    );
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, step]);

  function finish() {
    setEvents(null);
    onDone();
  }
  if (!events) return null;

  if (reduced) {
    return (
      <section aria-label="Since your last visit" data-replay="static" className="absolute inset-x-0 bottom-0 z-20 flex max-h-[60%] flex-col border-t border-fg bg-bg">
        <header className="flex items-center justify-between gap-3 px-3 pt-2 lg:px-8">
          <h2 className="text-[17px] font-semibold">
            Since your last visit <span className="vekt-mono text-[14px] font-normal tabular-nums text-fg-muted">{events.length}</span>
          </h2>
          <button type="button" onClick={finish} className="vekt-press inline-flex min-h-11 items-center text-[16px] font-semibold underline underline-offset-4">
            Dismiss
          </button>
        </header>
        <ul className="min-h-0 overflow-y-auto px-3 pb-3 lg:px-8">
          {events.map((e, i) => (
            <li key={i} className="flex min-h-11 items-center gap-2 border-t border-hair text-[16px]">
              <span aria-hidden="true" className={`inline-block size-2 shrink-0 ${mark[e.type]}`} />
              {caption(e)}
            </li>
          ))}
        </ul>
      </section>
    );
  }

  const cur = seq[step]!;
  return (
    <section aria-label="Since your last visit" data-replay="playing" data-replay-step={step} className="absolute inset-x-0 bottom-0 z-20 border-t border-fg bg-bg px-3 pt-2 pb-3 lg:px-8">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[14px] text-fg-muted">
          Since your last visit, <span className="vekt-mono tabular-nums">{step + 1}</span> of <span className="vekt-mono tabular-nums">{seq.length}</span>
          {events.length > seq.length && <>, and <span className="vekt-mono tabular-nums">{events.length - seq.length}</span> older</>}
        </p>
        <button type="button" onClick={finish} className="vekt-press inline-flex min-h-11 items-center text-[16px] font-semibold underline underline-offset-4">
          Skip
        </button>
      </div>
      <p data-replay-caption className="flex items-center gap-2 text-[18px] font-medium lg:text-[22px]">
        <span aria-hidden="true" className={`inline-block size-2.5 shrink-0 ${mark[cur.type]}`} />
        {caption(cur)}
      </p>
      <svg aria-hidden="true" viewBox={`0 0 ${seq.length * 8} 4`} preserveAspectRatio="none" className="mt-2 h-1 w-full">
        {seq.map((_, i) => (
          <rect key={i} x={i * 8} width="7" height="4" fill={i <= step ? 'var(--fg)' : 'var(--hair-strong)'} />
        ))}
      </svg>
    </section>
  );
}
