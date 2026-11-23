// "Since your last visit": on app open, if anything changed for the player (layers gained or lost,
// layers that turned CONTESTED, FAs named, sets banked), a short replay plays over the map: each
// event flips its wall (at most 600 ms apart) with one mono caption. SKIP ends it. Reduced motion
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
  const wall = e.wall.toUpperCase();
  const by = e.by?.toUpperCase();
  switch (e.type) {
    case 'held':
      return `HELD // ${wall} // ${e.tier}${by ? ` // FROM ${by}` : ''}`;
    case 'lost':
      return `LOST // ${wall} // ${e.tier}${by ? ` // ${by} TOOK IT` : ''}`;
    case 'contested':
      return `CONTESTED // ${wall} // ${e.tier}`;
    case 'fa':
      return `FA // ${wall} // ${(e.name ?? '').toUpperCase()}`;
    case 'banked':
      return `BANKED // ${wall} // ${e.tier}`;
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
          <h2 className="vekt-mono text-[11px] tracking-[0.08em]">SINCE LAST VISIT // {String(events.length).padStart(2, '0')}</h2>
          <button type="button" onClick={finish} className="vekt-press vekt-display h-11 px-4 text-[15px] tracking-[0.04em] bg-fg text-bg">
            DISMISS
          </button>
        </header>
        <ul className="min-h-0 overflow-y-auto px-3 pb-3 lg:px-8">
          {events.map((e, i) => (
            <li key={i} className="vekt-mono flex min-h-9 items-center gap-2 border-t border-hair text-[12px] tracking-[0.06em]">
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
        <p className="vekt-mono text-[11px] tracking-[0.08em] text-fg-muted">
          SINCE LAST VISIT // {String(step + 1).padStart(2, '0')}/{String(seq.length).padStart(2, '0')}
          {events.length > seq.length && ` // +${events.length - seq.length} OLDER`}
        </p>
        <button type="button" onClick={finish} className="vekt-press vekt-display h-11 px-4 text-[15px] tracking-[0.04em] border border-fg">
          SKIP
        </button>
      </div>
      <p data-replay-caption className="vekt-mono flex items-center gap-2 text-[13px] tracking-[0.06em] lg:text-[16px]">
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
