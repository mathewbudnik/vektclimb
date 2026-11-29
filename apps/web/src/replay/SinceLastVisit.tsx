// "Since your last visit": on app open, if anything changed for the player (layers gained or lost,
// layers that turned CONTESTED, FAs named, sets banked), a short replay plays over the map: each
// event flips its wall (at most 600 ms apart) with one plain sentence. Skip ends it. Reduced motion
// gets a static list instead.
import type { GymSlug, ReplayEvent } from '@vekt/shared';
import { useReducedMotion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { sentenceCase } from '../profile/copy';
import { useGym } from '../gym/GymContext';
import { useMe } from '../session';
import { readLastVisit, replayUrl, writeLastVisit } from './lastVisit';
import type { TierName } from '../map/model';

export const STEP_MS = 600;
/** The replay plays the newest few; the static list shows all of them. */
export const MAX_STEPS = 8;

const tier = (t: string | null) => sentenceCase(t ?? '');

export function caption(e: ReplayEvent): string {
  switch (e.type) {
    case 'held':
      return `You took ${e.wall} at ${tier(e.tier)}${e.by ? ` from ${e.by}` : ''}`;
    case 'lost':
      return e.by ? `${e.by} took ${e.wall} at ${tier(e.tier)} from you` : `You lost ${e.wall} at ${tier(e.tier)}`;
    case 'contested':
      return `${e.wall} at ${tier(e.tier)} is contested`;
    case 'fa':
      return `You named the FA on ${e.wall}: ${e.name ?? ''}`;
    case 'banked':
      return `Banked ${e.wall} at ${tier(e.tier)}`;
  }
}

async function fetchReplay(gym: GymSlug, since: number): Promise<ReplayEvent[]> {
  const res = await fetch(replayUrl(gym, since), { credentials: 'same-origin' });
  if (!res.ok) throw new Error(`/api/replay → ${res.status}`);
  const api = await import('@vekt/shared');
  return api.ReplaySchema.parse(await res.json()).events;
}

const started = new Set<GymSlug>(); // once per gym per page load, however often the map remounts

type Props = {
  /** Switch the map to this tier before a wall flips. */
  onTier: (tier: TierName) => void;
  /** Flip this layer's wall. */
  onFlip: (layerKey: string) => void;
  /** The replay is over (or skipped): put the map back. */
  onDone: () => void;
  /** Nothing is or will be playing over this gym's map: none is coming, or it has ended. */
  onQuiet?: (gym: GymSlug) => void;
  stepMs?: number;
};

export function SinceLastVisit({ onTier, onFlip, onDone, onQuiet, stepMs = STEP_MS }: Props) {
  const me = useMe();
  const { slug } = useGym();
  const slugRef = useRef(slug);
  slugRef.current = slug;
  const reduced = useReducedMotion() ?? false;
  const [events, setEvents] = useState<ReplayEvent[] | null>(null);
  const [step, setStep] = useState(0);
  const quiet = useRef(onQuiet);
  quiet.current = onQuiet;
  /** This instance's own replay: being fetched for a gym, or on screen. */
  const fetching = useRef<GymSlug | null>(null);
  const shown = useRef(false);
  shown.current = events !== null;

  const ready = !me.isPending;
  const signedIn = me.data?.profileComplete === true;
  useEffect(() => {
    if (!ready) return;
    if (started.has(slug)) {
      if (fetching.current !== slug && !shown.current) quiet.current?.(slug);
      return;
    }
    const last = readLastVisit(slug);
    if (last === null) {
      // First ever visit to this gym: nothing to replay, just remember when.
      started.add(slug);
      writeLastVisit(slug, Date.now());
      quiet.current?.(slug);
      return;
    }
    if (!signedIn) return void quiet.current?.(slug); // keep the old mark: the replay is waiting for them
    started.add(slug);
    fetching.current = slug;
    const asked = Date.now();
    fetchReplay(slug, last)
      .then((ev) => {
        writeLastVisit(slug, asked);
        if (ev.length > 0 && slugRef.current === slug) setEvents(ev); // not over another gym's map
        else quiet.current?.(slug);
      })
      .catch(() => quiet.current?.(slug)) // try again on the next open: the mark stays
      .finally(() => {
        if (fetching.current === slug) fetching.current = null;
      });
  }, [ready, signedIn, slug]);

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
    quiet.current?.(slug);
  }
  if (!events) return null;

  if (reduced) {
    return (
      <section aria-label="Since your last visit" data-replay="static" className="absolute inset-x-0 bottom-0 z-20 flex max-h-[60%] flex-col border-t border-fg bg-tile">
        <header className="flex items-center justify-between gap-3 px-3 pt-2 lg:px-8">
          <h2 className="text-[17px] font-semibold">
            Since your last visit <span className="text-[14px] font-normal tabular-nums text-fg-muted">{events.length}</span>
          </h2>
          <button type="button" onClick={finish} className="vekt-press inline-flex min-h-11 items-center text-[16px] font-semibold underline underline-offset-4">
            Dismiss
          </button>
        </header>
        <ul className="min-h-0 overflow-y-auto px-3 pb-3 lg:px-8">
          {events.map((e, i) => (
            <li key={i} className="flex min-h-11 items-center border-t border-hair text-[16px]">
              {caption(e)}
            </li>
          ))}
        </ul>
      </section>
    );
  }

  const cur = seq[step]!;
  return (
    <section aria-label="Since your last visit" data-replay="playing" data-replay-step={step} className="absolute inset-x-0 bottom-0 z-20 border-t border-fg bg-tile px-3 pt-2 pb-3 lg:px-8">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[14px] text-fg-muted">
          Since your last visit, <span className="tabular-nums">{step + 1}</span> of <span className="tabular-nums">{seq.length}</span>
          {events.length > seq.length && <>, and <span className="tabular-nums">{events.length - seq.length}</span> older</>}
        </p>
        <button type="button" onClick={finish} className="vekt-press inline-flex min-h-11 items-center text-[16px] font-semibold underline underline-offset-4">
          Skip
        </button>
      </div>
      <p data-replay-caption className="text-[18px] font-medium lg:text-[22px]">
        {caption(cur)}
      </p>
    </section>
  );
}
