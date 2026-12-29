// PROTOTYPE (?dial=b): while a finger rests on the dial, my colour runs over as much of the wall as that choice would win. A send that
// does not take the wall goes on from there; one that does draws it back for a tenth of a second, the wind-up, and runs (TerritoryLayer.tsx).
import type { GymPayload, LayerStateDTO } from '@vekt/shared';
import gsap from 'gsap';
import { motionValue, type MotionValue } from 'motion/react';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { springTo, stopSpring } from '../../design/interruptible';
import { climbsByWall, type Pt } from '../model';
import type { Eyes } from '../territoryView';
import { pinSpot } from '../viewWalls';
import { axisOf, type Stretch } from '../wallCut';
import { fightOn, inkPaint, myInk } from '../wallLook';
import { centroid } from '../zoneOutlines';
import { sweepOn, type Sweep } from './sweep';

/** GSAP's clock stops when nothing moves, and what starts next skips what it slept through (up to half a second): wake it first. */
export const wake = () => gsap.ticker.tick();

/** The send's own colour starts to run this long after the finger lifts (TerritoryLayer.tsx FIRST). */
const WIND_UP_S = 0.12;

export type Ahead = { wallId: string; climbId: string; before: LayerStateDTO | undefined; /** What the choice under the finger leaves; null while it is on none. */ after: LayerStateDTO | undefined | null };

function mine(layer: LayerStateDTO | undefined, eyes: Eyes): Stretch | null {
  const fight = fightOn(layer, eyes);
  if (fight?.ends[0].own) return [0, fight.share];
  if (fight?.ends[1].own) return [fight.share, 1];
  return layer?.holder && layer.holder.userId === eyes.me?.id ? [0, 1] : null;
}
const points = (l: LayerStateDTO | undefined, me: string) => l?.standings.find((s) => s.userId === me)?.live ?? 0;

/** Where the dial left my colour, for the send that follows it. */
let front: { wallId: string; lo: number; hi: number; n: number } | null = null;
export const frontLeft = (wallId: string) => (front?.wallId === wallId ? front : null);

/** Shares of a wall are sprung in thousandths, so a spring rests within a thousandth of the wall. */
const K = 1000;

/** The send playing on the map: it writes its own wall's score. `takes` false: it draws on from where the front is. */
export type Playing = { id: number; wallId: string; takes: boolean };

export function useDialPreview(payload: GymPayload | undefined, eyes: Eyes, ahead: Ahead | null, playing: Playing | null, layers: readonly LayerStateDTO[] | undefined) {
  const run = useRef<{ at: Record<'lo' | 'hi' | 'n', MotionValue<number>>; home: Stretch; draw: () => void } | null>(null);
  const send = useRef(playing);
  send.current = playing;
  const live = useRef(layers);
  live.current = layers;
  const wall = payload?.walls.find((w) => w.id === ahead?.wallId);
  useEffect(() => {
    const root = document.querySelector('[data-map-viewport]');
    const me = eyes.me;
    if (!root || !wall || !ahead || !me || !payload) return;
    const spot = (climbsByWall(payload.climbs).get(wall.id) ?? []).findIndex((c) => c.id === ahead.climbId);
    const c = axisOf(wall).shareAt((pinSpot(wall, spot)?.slice(0, 2) as Pt | undefined) ?? centroid(wall.polyline));
    const rival = ahead.before?.holder;
    const home: Stretch = mine(ahead.before, eyes) ?? (rival ? (me.id > rival.userId ? [1, 1] : [0, 0]) : [c, c]);
    const n0 = points(ahead.before, me.id);
    const at = { lo: motionValue(home[0] * K), hi: motionValue(home[1] * K), n: motionValue(n0) };
    /** A send still playing here as the dial opens has the wall to itself. */
    const busy = send.current?.wallId === wall.id ? send.current.id : null;
    const now = () => live.current?.find((l) => l.unit === wall.id);
    const sweep = sweepOn(root, wall, inkPaint(myInk(eyes)));
    const tell = (n: number) => {
      const other = Math.max(0, ...(now()?.standings ?? []).filter((s) => s.userId !== me.id).map((s) => s.live));
      // Only this wall's score, and never while a send is counting in it.
      const score = send.current?.wallId === wall.id ? null : root.querySelector(`[data-live-key="fight:${CSS.escape(wall.id)}"]`);
      const num = score?.querySelector('[data-score="mine"]');
      const bar = score?.querySelector<HTMLElement>('[data-score-bar]');
      const first = bar?.closest('[data-fight]')?.querySelector('[data-score]')?.getAttribute('data-score') === 'mine';
      if (num) num.textContent = String(Math.round(n / 10) * 10);
      if (num && bar) bar.style.width = `${(first ? n : other) / (n + other || 1) * 100}%`;
    };
    const draw = () => {
      const [lo, hi, n] = [at.lo.get() / K, at.hi.get() / K, at.n.get()];
      front = { wallId: wall.id, lo, hi, n };
      if (send.current?.wallId !== wall.id) sweep.to([lo, hi], 1.6);
      tell(n);
    };
    front = null;
    const off = Object.values(at).map((v) => v.on('change', draw));
    run.current = { at, home, draw };
    return () => {
      run.current = null;
      off.forEach((f) => f());
      Object.values(at).forEach(stopSpring);
      front = null;
      if (send.current?.wallId === wall.id && (!send.current.takes || send.current.id === busy)) return sweep.clear();
      // What the score says by now, not when the dial opened.
      tell(points(now(), me.id));
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return sweep.clear();
      wake();
      const back = { lo: at.lo.get() / K, hi: at.hi.get() / K };
      gsap.to(back, { lo: home[0], hi: home[1], duration: WIND_UP_S, ease: 'power2.inOut', onUpdate: () => sweep.to([back.lo, back.hi], 0), onComplete: sweep.clear });
    };
  }, [wall?.id, ahead?.climbId]);
  useEffect(() => {
    const r = run.current;
    if (!r || !ahead || !eyes.me) return;
    const to = ahead.after ?? ahead.before;
    const [lo, hi] = mine(to, eyes) ?? r.home;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    springTo(r.at.lo, lo * K, { reduced, clamp: [0, K] });
    springTo(r.at.hi, hi * K, { reduced, clamp: [0, K] });
    springTo(r.at.n, points(to, eyes.me.id), { reduced });
  }, [ahead?.climbId, ahead?.after]);
  // A send that ends under an open dial leaves the real wall and score behind: the dial's go back over them.
  useLayoutEffect(() => { run.current?.draw(); }, [playing?.id]);
}
