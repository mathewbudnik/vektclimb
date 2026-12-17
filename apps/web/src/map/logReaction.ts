// The log reaction (map-flow spec §2): one GSAP timeline per log. The wall springs, the climb's
// hold colour prints a band on the face nearest its pin, your ink floods the faces, and a wave
// ripples out to the other walls. Only transforms, opacity and the band's `points` move, and every
// layer returns to its exact resting value, so the end state is a fresh render plus the band.
import type { Face } from '@vekt/geometry';
import { holdFill, type LayerStateDTO } from '@vekt/shared';
import gsap from 'gsap';
import type { Viewer } from './print';
import type { Pt } from './model';
import type { CameraHandle } from './useCamera';

/** Start times, seconds. */
export const BEATS = { press: 0, spring: 0.09, band: 0.1, flood: 0.18, wave: 0.26 } as const;

const WAVE_S = 1.0;
const WAVE_R = 330;
const WAVE_R_FLIP = 760;
/** Trailing ring sits this far behind the leading one, plan units. */
const TRAIL = 48;
const FADE_S = 0.15;

// ----- pure geometry and prediction -----

/** Where a band sits: a face (by its angle-independent key) and the span along its floor edge, 0–1. */
export type Spot = { faceKey: string; t0: number; t1: number };
/** A band printed on a wall, kept for the session. */
export type Band = Spot & { id: string; wallId: string; color: string };

const lerp = (a: Pt, b: Pt, u: number): Pt => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];

/** The band's quad on a face: `t0`–`t1` along the floor edge, 8–92 % of the face's height. */
export function bandQuad(face: Face['pts'], t0: number, t1: number): Pt[] {
  const [a, b, bTop, aTop] = face as [Pt, Pt, Pt, Pt];
  const b0 = lerp(a, b, t0);
  const b1 = lerp(a, b, t1);
  const u0 = lerp(aTop, bTop, t0);
  const u1 = lerp(aTop, bTop, t1);
  return [lerp(b0, u0, 0.08), lerp(b1, u1, 0.08), lerp(b1, u1, 0.92), lerp(b0, u0, 0.92)];
}

/** The band `u` of the way up: flat on its bottom edge at 0, the whole quad at 1. */
export const riseQuad = (q: Pt[], u: number): Pt[] => [q[0]!, q[1]!, lerp(q[1]!, q[2]!, u), lerp(q[0]!, q[3]!, u)];

/** The visible side face nearest a climb's pin, and the span around it: half-width 7 units, or 10 on a claim. */
export function placeBand(faces: Face[], pin: Pt, claim: boolean): Spot | null {
  let best: (Spot & { d: number }) | null = null;
  const half = claim ? 10 : 7;
  for (const f of faces) {
    if (f.cap || f.hidden || f.pts.length < 4) continue;
    const [a, b, , aTop] = f.pts as [Pt, Pt, Pt, Pt];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy;
    if (l2 < 4) continue;
    const mid = (aTop[1] - a[1]) / 2;
    const t = Math.max(0, Math.min(1, ((pin[0] - a[0]) * dx + (pin[1] - a[1] - mid) * dy) / l2));
    const d = Math.hypot(pin[0] - (a[0] + dx * t), pin[1] - (a[1] + mid + dy * t));
    if (!best || d < best.d) {
      const hw = half / Math.sqrt(l2);
      best = { faceKey: f.key, t0: Math.max(0, t - hw), t1: Math.min(1, t + hw), d };
    }
  }
  return best && { faceKey: best.faceKey, t0: best.t0, t1: best.t1 };
}

/** When the wave front (a power2.out ring) reaches plan distance `dist`, seconds into the wave. */
export const whenWaveHits = (dist: number, radius: number, duration: number): number =>
  duration * (1 - Math.sqrt(Math.max(0, 1 - Math.min(1, dist / radius))));

export type Prediction = {
  /** The climb whose hold colour prints the band. */
  climbId: string;
  holdColor: string;
  /** The wall had no holder and this log takes it. */
  claim: boolean;
  /** The holder becomes you (from nobody or from someone), the way the server counts a flip. */
  flip: boolean;
  shareBefore: number;
  shareAfter: number;
};

/** Your share of what holds the wall: 1 once you have strictly more (a tie stays with the holder). */
const share = (mine: number, rival: number) => (rival <= 0 || mine > rival ? 1 : mine / (rival + 1));

/**
 * What this log will do to the wall, from the client's current layer. One reaction per wall: the band
 * takes the hold colour of the climb worth most (a flash wins a tie), and the whole batch counts.
 */
export function predictLog(a: {
  picks: Array<{ climbId: string; holdColor: string; points: number; isFlash: boolean }>;
  layer: LayerStateDTO | undefined;
  viewer: Viewer;
}): Prediction {
  const best = a.picks.reduce((b, p) => (p.points > b.points || (p.points === b.points && p.isFlash && !b.isFlash) ? p : b));
  const base = { climbId: best.climbId, holdColor: best.holdColor };
  const me = a.viewer.userId;
  if (me === null) return { ...base, claim: false, flip: false, shareBefore: 0, shareAfter: 0 };
  const batch = a.picks.reduce((n, p) => n + p.points, 0);
  const standings = a.layer?.standings ?? [];
  const mine = standings.find((s) => s.userId === me)?.live ?? 0;
  const holder = a.layer?.holder ?? null;
  const rival = Math.max(0, ...standings.filter((s) => s.userId !== me).map((s) => s.live));
  if (!holder) return { ...base, claim: true, flip: true, shareBefore: 0, shareAfter: 1 };
  const youHold = holder.userId === me;
  return {
    ...base,
    claim: false,
    flip: !youHold && mine + batch > rival,
    shareBefore: share(mine, rival),
    shareAfter: share(mine + batch, rival),
  };
}

// ----- the timeline -----

export type LogArgs = {
  /** The wall's lifted copy; it springs about its base. */
  wallEl: SVGGElement;
  /** Layers that spring along with it (the hard shadow). */
  follow?: SVGGElement[];
  /** The wall's faces at the drawn view, which size the flood's sweep. */
  faces: Face[];
  holdColor: string;
  claim: boolean;
  flip: boolean;
  shareBefore: number;
  shareAfter: number;
  camera: CameraHandle;
  /** The other walls and their plan distance from this one. */
  others: Array<{ el: SVGGElement; dist: number }>;
  /** The spring's origin: the wall's base on screen. */
  origin?: Pt;
  /** The climb's band polygons, one set per copy of the wall; they end as drawn. */
  band?: SVGElement[];
  /** The flood's screens over the faces and the clip rects that sweep them up. */
  flood?: { screens: SVGElement[]; clips: SVGElement[] };
  /** Your ink's screens on contested faces, whose density follows your share. */
  plates?: SVGElement[];
  /** The wave's leading and trailing rings, drawn at full radius and scaled about `origin`. */
  rings?: { lead: SVGElement; trail: SVGElement; origin: Pt };
  reduced?: boolean;
  /** Called once when the reaction ends, interrupted or not. */
  onDone?: () => void;
};

const isDom = (e: unknown): e is Element => typeof Element !== 'undefined' && e instanceof Element;
const attr = (e: Element, k: string, v: string | null) => (v === null ? e.removeAttribute?.(k) : e.setAttribute?.(k, v));
const parse = (e: Element): Pt[] =>
  (e.getAttribute('points') ?? '')
    .trim()
    .split(/\s+/)
    .map((p) => p.split(',').map(Number) as Pt);
const write = (e: Element, q: Pt[]) => attr(e, 'points', q.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' '));
const rest = (e: unknown, p: string) => gsap.getProperty(e as object, p) as number;
/** Put a DOM element's inline transform back: nothing is left on it that a fresh render wouldn't have. */
const clear = (els: unknown[], props: string) => {
  const dom = els.filter(isDom);
  if (!dom.length) return;
  gsap.set(dom, { clearProps: props });
  // GSAP keeps the origin it computed for an SVG element in an attribute of its own.
  if (props.includes('transform')) {
    for (const e of dom) {
      e.removeAttribute('data-svg-origin');
      (e as SVGElement).style?.removeProperty('transform-origin');
    }
  }
};
const origin = (els: unknown[], [x, y]: Pt) => {
  const dom = els.filter(isDom);
  if (dom.length) gsap.set(dom, { svgOrigin: `${x} ${y}` });
};

/** The whole reaction as one timeline, built but not yet in the module's `current`. */
export function buildLogTimeline(a: LogArgs): gsap.core.Timeline {
  const T = BEATS;
  const R = a.flip ? WAVE_R_FLIP : WAVE_R;
  const wall = [a.wallEl, ...(a.follow ?? [])];
  const screens = a.flood?.screens ?? [];
  const clips = a.flood?.clips ?? [];
  // The zoom the camera is at rest at: where a glide in flight is heading, not where it has got to.
  let k0 = a.camera.rest().k;
  let kUp = k0 * 1.14;

  const tl = gsap.timeline({
    onComplete: () => {
      clear([...wall, ...a.others.map((o) => o.el), ...clips], 'transform,transformOrigin');
      if (a.rings) clear([a.rings.lead, a.rings.trail], 'transform,transformOrigin');
      // A flood that stays is a plain overlay from here: no clip to cut it if the map turns.
      if (a.flip) screens.forEach((s) => attr(s, 'clip-path', null));
      a.onDone?.();
    },
  });

  // Camera: punch in on ease-out, ride back out on ease-in-out. Both are about the resting target, so a glide
  // in flight carries on to where it was going. A pinch or pan in between keeps its own zoom: it stops the
  // camera's tween, which leaves nothing at kUp or k0 for the ride back to claim.
  const near = (r: number, k: number) => Math.abs(r - k) < 1e-6 * Math.max(1, k);
  tl.call(
    () => {
      const r = a.camera.rest();
      k0 = r.k;
      kUp = k0 * 1.14;
      a.camera.tween({ cx: r.cx, cy: r.cy, k: kUp }, { duration: 0.2, ease: 'power3.out' });
    },
    [],
    T.press,
  );
  tl.call(
    () => {
      const r = a.camera.rest();
      if (near(r.k, kUp) || near(r.k, k0)) a.camera.tween({ cx: r.cx, cy: r.cy, k: k0 }, { duration: WAVE_S * 0.9, ease: 'power2.inOut' });
    },
    [],
    T.wave,
  );

  // The wall: press, spring, settle, about its base.
  if (a.origin) origin(wall, a.origin);
  for (const el of wall) {
    const y0 = rest(el, 'y');
    tl.fromTo(el, { scaleX: 1, scaleY: 1, y: y0 }, { scaleX: 1.04, scaleY: 0.86, y: y0 + 4, duration: 0.09, ease: 'power2.out' }, T.press)
      .to(el, { scaleX: 0.97, scaleY: 1.12, y: y0 - 6, duration: 0.16, ease: 'power3.out' }, T.spring)
      .to(el, { scaleX: 1, scaleY: 1, y: y0, duration: 0.42, ease: 'power2.inOut' }, T.spring + 0.16);
  }

  // Band: the climb prints its colour, rising from the floor of the face.
  if (a.band?.length) {
    const full = a.band.map(parse);
    const set = (u: number) => a.band!.forEach((e, i) => write(e, riseQuad(full[i]!, u)));
    const g = { u: 0 };
    set(0);
    tl.fromTo(g, { u: 0 }, { u: 1, duration: 0.24, ease: 'power3.out', immediateRender: false, onUpdate: () => set(g.u), onComplete: () => set(1) }, T.band);
  }

  // Flood: a screen sweeps up the faces; it stays when the wall changes hands, otherwise it ebbs.
  if (screens.length) {
    const ys = a.faces.flatMap((f) => f.pts.map((p) => p[1]));
    const h = ys.length ? Math.max(...ys) - Math.min(...ys) : 0;
    tl.fromTo(clips, { y: h }, { y: 0, duration: 0.32, ease: 'power2.out', immediateRender: false }, T.flood);
    tl.fromTo(screens, { opacity: 0 }, { opacity: 1, duration: 0.32, ease: 'power2.out', immediateRender: false }, T.flood);
    if (!a.flip) tl.to(screens, { opacity: 0, duration: 0.5, ease: 'power2.inOut' }, T.flood + 0.4);
  }
  // Your share: the dense screen on contested faces grows from the old share to the new one, then yields to the true render.
  if (a.plates?.length) {
    const from = 0.35 + a.shareBefore * 0.65;
    const to = 0.35 + a.shareAfter * 0.65;
    const back = a.plates.map((p) => rest(p, 'opacity'));
    tl.fromTo(a.plates, { opacity: from }, { opacity: to, duration: 0.4, ease: 'power2.inOut', immediateRender: false }, T.flood);
    a.plates.forEach((p, i) => tl.to(p, { opacity: back[i]!, duration: 0.2, ease: 'power2.inOut' }, T.flood + 0.4));
  }

  // Wave: your ink leads, the climb's colour trails; fades by exp(-r/520).
  if (a.rings) {
    const { lead, trail, origin: o } = a.rings;
    origin([lead, trail], o);
    attr(trail as Element, 'stroke', holdFill(a.holdColor) ?? a.holdColor);
    const end = 0.4 * Math.exp(-R / 520);
    const ring = (el: SVGElement, to: number) =>
      tl.fromTo(el, { scaleX: 0, scaleY: 0, opacity: 1 }, { scaleX: to, scaleY: to, opacity: end, duration: WAVE_S, ease: 'power2.out', immediateRender: false }, T.wave);
    ring(lead, 1);
    ring(trail, (R - TRAIL) / R);
    tl.set([lead, trail], { opacity: 0 }, T.wave + WAVE_S);
  }

  // Every other wall bobs as the wave reaches it, nearer ones first.
  for (const { el, dist } of a.others) {
    if (dist > R) continue;
    if (isDom(el)) gsap.set(el, { transformOrigin: '50% 100%' });
    tl.to(
      el,
      {
        keyframes: [
          { scaleY: 0.92, y: 1, duration: 0.08, ease: 'power2.out' },
          { scaleY: 1.06, y: -4, duration: 0.14, ease: 'power2.out' },
          { scaleY: 1, y: 0, duration: 0.26, ease: 'power2.inOut' },
        ],
      },
      T.wave + whenWaveHits(dist, R, WAVE_S),
    );
  }
  return tl;
}

/** Reduced motion: no spring, wave or camera. The end state cross-fades in over 150 ms. */
function buildReduced(a: LogArgs): gsap.core.Timeline {
  const tl = gsap.timeline({
    onComplete: () => {
      clear([...(a.band ?? []), ...(a.flood?.screens ?? [])], 'opacity');
      if (a.flip) a.flood?.screens.forEach((s) => attr(s, 'clip-path', null));
      a.onDone?.();
    },
  });
  const fading = [...(a.band ?? []), ...(a.flip ? (a.flood?.screens ?? []) : [])];
  if (fading.length) tl.fromTo(fading, { opacity: 0 }, { opacity: 1, duration: FADE_S, ease: 'none' }, 0);
  else tl.to({}, { duration: FADE_S });
  return tl;
}

let current: gsap.core.Timeline | null = null;

/** Jump the running reaction to its exact end, if there is one. */
export function endLog(): void {
  const c = current;
  current = null;
  c?.progress(1, false).kill();
}

/** Play a reaction. A reaction still running jumps to its end first, so two quick logs never leave a wall offset. */
export function playLog(a: LogArgs): gsap.core.Timeline {
  endLog();
  const tl = a.reduced ? buildReduced(a) : buildLogTimeline(a);
  current = tl;
  return tl;
}
