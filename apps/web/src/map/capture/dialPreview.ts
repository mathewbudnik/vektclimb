// PROTOTYPE (?dial=b): while a finger rests on the dial, my colour runs over as much of the wall as that choice would win. Letting go
// draws it back for a tenth of a second, the wind-up, and the real send runs from there (TerritoryLayer.tsx).
import type { GymPayload, LayerStateDTO } from '@vekt/shared';
import gsap from 'gsap';
import { useEffect, useRef } from 'react';
import { SPRING_S, springEase } from '../../design/spring';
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

export function useDialPreview(payload: GymPayload | undefined, eyes: Eyes, ahead: Ahead | null) {
  const run = useRef<{ sweep: Sweep; at: { lo: number; hi: number; n: number }; home: Stretch; tell: () => void } | null>(null);
  const wall = payload?.walls.find((w) => w.id === ahead?.wallId);
  useEffect(() => {
    const root = document.querySelector('[data-map-viewport]');
    const me = eyes.me;
    if (!root || !wall || !ahead || !me || !payload) return;
    const spot = (climbsByWall(payload.climbs).get(wall.id) ?? []).findIndex((c) => c.id === ahead.climbId);
    const c = axisOf(wall).shareAt((pinSpot(wall, spot)?.slice(0, 2) as Pt | undefined) ?? centroid(wall.polyline));
    const rival = ahead.before?.holder;
    const home: Stretch = mine(ahead.before, eyes) ?? (rival ? (me.id > rival.userId ? [1, 1] : [0, 0]) : [c, c]);
    const at = { lo: home[0], hi: home[1], n: points(ahead.before, me.id) };
    const num = root.querySelector('[data-score="mine"]');
    const bar = root.querySelector<HTMLElement>('[data-score-bar]');
    const first = bar?.closest('[data-fight]')?.querySelector('[data-score]')?.getAttribute('data-score') === 'mine';
    const other = Math.max(0, ...(ahead.before?.standings ?? []).filter((s) => s.userId !== me.id).map((s) => s.live));
    const sweep = sweepOn(root, wall, inkPaint(myInk(eyes)));
    const tell = () => {
      sweep.to([at.lo, at.hi], 1.6);
      if (num) num.textContent = String(Math.round(at.n / 10) * 10);
      if (num && bar) bar.style.width = `${(first ? at.n : other) / (at.n + other || 1) * 100}%`;
    };
    run.current = { sweep, at, home, tell };
    return () => {
      run.current = null;
      wake();
      gsap.killTweensOf(at);
      at.n = points(ahead.before, me.id);
      tell();
      gsap.to(at, { lo: home[0], hi: home[1], duration: WIND_UP_S, ease: 'power2.inOut', onUpdate: () => sweep.to([at.lo, at.hi], 0), onComplete: sweep.clear });
    };
  }, [wall?.id, ahead?.climbId]);
  useEffect(() => {
    const r = run.current;
    if (!r || !ahead || !eyes.me) return;
    const to = ahead.after ?? ahead.before;
    const [lo, hi] = mine(to, eyes) ?? r.home;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    wake();
    gsap.to(r.at, { lo, hi, n: points(to, eyes.me.id), duration: calm ? 0 : SPRING_S, ease: springEase, overwrite: true, onUpdate: r.tell });
  }, [ahead?.climbId, ahead?.after]);
}
