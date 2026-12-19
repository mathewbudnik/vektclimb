// Rule 1 of docs/plan/apple-motion-rules.md (owner 2026-12-16): never make the user wait. Anything that opens, closes,
// moves to a height or expands can be sent somewhere else mid-flight, and turns round from where it is, at the speed it
// has, without finishing first.
//
// SpringTrack is the house spring (k 600, c 45, design/spring.ts) solved exactly from any position and speed, so a new
// target picks up the old motion with nothing lost. springTo drives a motion value with it; a second call on the same
// value retargets the running spring. usePresenceSpring is open/close progress for anything rendered in AnimatePresence.
// usePaint draws a value onto an element. While springTo moves the value, the whole move is handed to the browser as one
// animation, so the compositor plays it at the screen's own rate and a busy page can't make it skip (owner 2026-12-19: "if
// it looks like there's like low frame rate or something, I don't like that"). In the iPhone app a page that sets a style
// every frame is held to 60 a second, and stalls whenever React is building something.
// Units: time in ms (performance.now), speed in units per second (motion's convention); release.ts speeds are per ms.
import { usePresence, useMotionValue, useReducedMotion, type MotionValue } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

export type Spring = { stiffness: number; damping: number; mass?: number };

/** The house spring: about 260 ms, no visible overshoot (DESIGN.md, Motion). */
export const HOUSE_SPRING: Spring = { stiffness: 600, damping: 45 };

/** Displacement from the target and speed after `t` seconds, from displacement `d0` and speed `v0` (units per s). */
export function springAt(d0: number, v0: number, t: number, { stiffness: k, damping: c, mass: m = 1 }: Spring): { d: number; v: number } {
  const w0 = Math.sqrt(k / m);
  const zeta = c / (2 * Math.sqrt(k * m));
  if (zeta < 1 - 1e-9) {
    const a = zeta * w0;
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const B = (v0 + a * d0) / wd;
    const e = Math.exp(-a * t);
    const cos = Math.cos(wd * t);
    const sin = Math.sin(wd * t);
    return { d: e * (d0 * cos + B * sin), v: e * ((B * wd - a * d0) * cos - (a * B + d0 * wd) * sin) };
  }
  if (zeta <= 1 + 1e-9) {
    const B = v0 + w0 * d0;
    const e = Math.exp(-w0 * t);
    return { d: (d0 + B * t) * e, v: (B - w0 * (d0 + B * t)) * e };
  }
  const s = w0 * Math.sqrt(zeta * zeta - 1);
  const r1 = -zeta * w0 + s;
  const r2 = -zeta * w0 - s;
  const c2 = (v0 - r1 * d0) / (r2 - r1);
  const c1 = d0 - c2;
  return { d: c1 * Math.exp(r1 * t) + c2 * Math.exp(r2 * t), v: r1 * c1 * Math.exp(r1 * t) + r2 * c2 * Math.exp(r2 * t) };
}

/** A spring heading for `target` that can be sent elsewhere at any moment without a jump in position or speed. */
export class SpringTrack {
  private x0: number;
  private v0 = 0;
  private t0 = 0;
  /** Close enough to call it there: a thousandth of the move, at least 0.001 units. */
  private rest = 0.001;
  target: number;

  constructor(
    x: number,
    readonly spring: Spring = HOUSE_SPRING,
  ) {
    this.x0 = x;
    this.target = x;
  }

  /** The same move on its own, so a later turn does not change a flight already handed out. */
  copy(): SpringTrack {
    return Object.assign(new SpringTrack(this.target, this.spring), this);
  }

  /** It sets off at `now`: the first frame after the call, however long the page took to get there. */
  leave(now: number): void {
    this.t0 = now;
  }

  /** Where it is at `now` (ms), its speed (units per s), and whether it has come to rest on the target. */
  sample(now: number): { x: number; v: number; done: boolean } {
    const { d, v } = springAt(this.x0 - this.target, this.v0, Math.max(0, now - this.t0) / 1000, this.spring);
    const done = Math.abs(d) < this.rest && Math.abs(v) < this.rest * 10;
    return done ? { x: this.target, v: 0, done } : { x: this.target + d, v, done };
  }

  /**
   * Head for `to` from wherever it is at `now`. `velocity` (units per s) replaces its own speed: a finger's release.
   * Without one it keeps its speed when the new target is ahead, and drops it when the target is behind, so a close
   * while it opens heads back at once instead of carrying on first (owner: "reverse the animation instantly").
   */
  retarget(to: number, now: number, velocity?: number): void {
    const s = this.sample(now);
    this.x0 = s.x;
    this.v0 = velocity ?? ((to - s.x) * s.v < 0 ? 0 : s.v);
    this.t0 = now;
    this.target = to;
    this.rest = Math.max(0.001, Math.abs(to - s.x) / 1000);
  }
}

export type SpringToOptions = {
  spring?: Spring;
  /** Units per second. Default: the running spring's own speed, else the value's (a finger that was moving it). */
  velocity?: number;
  /** Never drawn outside [min, max]: a fling into the end stops there instead of bouncing past it. */
  clamp?: [number, number];
  /** Jump straight there (prefers-reduced-motion). */
  reduced?: boolean;
  /** It came to rest on `to`. Not called when it is retargeted or stopped first. */
  onDone?: () => void;
};

type Run = { track: SpringTrack; frame: number; opts: SpringToOptions };
const runs = new WeakMap<MotionValue<number>, Run>();

/** A move in progress: where the value will be at any time (ms), and when it rests. */
export type Flight = { at: (now: number) => number; from: number; until: number };
type Watcher = (flight: Flight | null) => void;
const flights = new WeakMap<MotionValue<number>, Flight>();
const watchers = new WeakMap<MotionValue<number>, Set<Watcher>>();

/** Hears each move of the value as it starts or turns, and null when it ends or a finger takes it. */
export function watchFlight(value: MotionValue<number>, fn: Watcher): () => void {
  const set = watchers.get(value) ?? new Set<Watcher>();
  watchers.set(value, set);
  set.add(fn);
  const now = flights.get(value);
  if (now) fn(now);
  return () => void set.delete(fn);
}

/** The value's move now, if springTo is moving it. */
export const flightOf = (value: MotionValue<number>): Flight | undefined => flights.get(value);

const FRAME_MS = 1000 / 60;
/** A spring that never rests (it can't happen with a damped one) still ends here. */
const LONGEST_MS = 3000;

function setFlight(value: MotionValue<number>, run: Run | null, now: number): void {
  if (!run) {
    if (!flights.delete(value)) return;
    watchers.get(value)?.forEach((fn) => fn(null));
    return;
  }
  const [lo, hi] = run.opts.clamp ?? [-Infinity, Infinity];
  let until = now;
  while (until < now + LONGEST_MS && !run.track.sample(until).done) until += FRAME_MS;
  const track = run.track.copy();
  const flight = { at: (t: number) => Math.min(hi, Math.max(lo, track.sample(t).x)), from: now, until };
  flights.set(value, flight);
  watchers.get(value)?.forEach((fn) => fn(flight));
}

/** Plays `frame(t)` on an element from `from` to `until` as one compositor animation that holds its end. Null where there is none (tests). */
export function playFrames(el: HTMLElement, from: number, until: number, frame: (t: number) => Keyframe): Animation | null {
  if (typeof el.animate !== 'function') return null;
  const n = Math.max(1, Math.ceil((until - from) / FRAME_MS));
  const span = Math.max(1, until - from);
  // Plain steps between points, not the CSS linear() curve: iOS before 27.3 plays linear() on the page's own thread.
  const a = el.animate(
    Array.from({ length: n + 1 }, (_, i) => frame(from + (span * i) / n)),
    { duration: span, fill: 'both' },
  );
  a.startTime = from;
  return a;
}

export type Paint = { transform?: string; opacity?: string; filter?: string };

/**
 * Draws `value` onto `el`: `look(v)` gives the transform and opacity. A drag writes them as it moves; a spring plays as
 * one compositor animation. Only transform and opacity, which need no layout or repaint. `look` must not change.
 */
export function usePaint(el: RefObject<HTMLElement | null>, value: MotionValue<number>, look: (v: number) => Paint): void {
  useLayoutEffect(() => {
    let playing: Animation | null = null;
    const write = (v: number) => {
      if (el.current) Object.assign(el.current.style, look(v));
    };
    const offFlight = watchFlight(value, (f) => {
      const before = playing;
      playing = f && el.current ? playFrames(el.current, f.from, f.until, (t) => look(f.at(t)) as Keyframe) : null;
      if (!f) write(value.get());
      before?.cancel(); // only once the next one, or the style, is in its place
    });
    const offChange = value.on('change', (v) => playing || write(v));
    write(value.get());
    return () => {
      offFlight();
      offChange();
      playing?.cancel();
    };
  }, [el, value, look]);
}

/**
 * usePaint for something drawn from several values at once: `look` gets them in order, and is read afresh each time. The
 * values must stay the same ones. Returns a redraw, for when what `look` reads besides them has changed.
 */
export function usePaintAll(el: RefObject<HTMLElement | null>, values: MotionValue<number>[], look: (v: number[]) => Paint): () => void {
  const now = useRef(look);
  now.current = look;
  const redraw = useRef(() => {});
  useLayoutEffect(() => {
    let playing: Animation | null = null;
    const draw = () => {
      if (!el.current) return;
      const before = playing;
      const moves = values.map((v) => flights.get(v));
      const until = Math.max(0, ...moves.map((f) => f?.until ?? 0));
      const at = (t: number) => now.current(values.map((v, i) => moves[i]?.at(t) ?? v.get()));
      playing = until ? playFrames(el.current, performance.now(), until, (t) => at(t) as Keyframe) : null;
      if (!until) Object.assign(el.current.style, now.current(values.map((v) => v.get())));
      before?.cancel(); // only once the next one, or the style, is in its place
    };
    redraw.current = draw;
    const offs = values.flatMap((v) => [watchFlight(v, draw), v.on('change', () => playing || draw())]);
    draw();
    return () => {
      offs.forEach((off) => off());
      playing?.cancel();
    };
  }, []);
  return () => redraw.current();
}

/** Stops a spring started by springTo, where it is (a finger took the value). */
export function stopSpring(value: MotionValue<number>): void {
  const run = runs.get(value);
  if (!run) return;
  cancelAnimationFrame(run.frame);
  runs.delete(value);
  // Where the eye last saw it, not where the last page frame left it.
  const f = flights.get(value);
  if (f && performance.now() > f.from) value.set(f.at(performance.now()));
  setFlight(value, null, 0);
}

/** Whether springTo is moving this value now. */
export const isSpringing = (value: MotionValue<number>): boolean => runs.has(value);

/**
 * Springs `value` to `to`. Called again while it runs, it turns the same spring toward the new target from where it is,
 * at the speed it has (or `opts.velocity`). Returns a stop.
 */
export function springTo(value: MotionValue<number>, to: number, opts: SpringToOptions = {}): () => void {
  value.stop(); // a motion animation of the same value would fight this one
  const now = performance.now();
  if (opts.reduced) {
    stopSpring(value);
    value.set(to);
    opts.onDone?.();
    return () => {};
  }
  let run = runs.get(value);
  if (run) {
    run.track.retarget(to, now, opts.velocity);
    run.opts = opts;
    if (flights.has(value)) setFlight(value, run, now);
  } else {
    const track = new SpringTrack(value.get(), opts.spring);
    track.retarget(to, now, opts.velocity ?? value.getVelocity());
    run = { track, frame: 0, opts };
    runs.set(value, run);
    const r = run;
    const tick = (t: number) => {
      if (runs.get(value) !== r) return;
      if (!flights.has(value)) {
        // Off from this frame, one frame in: the time the page spent building what is coming up is not a jump.
        const start = Math.max(now, t - FRAME_MS);
        r.track.leave(start);
        setFlight(value, r, start);
      }
      const s = r.track.sample(t);
      const [lo, hi] = r.opts.clamp ?? [-Infinity, Infinity];
      value.set(Math.min(hi, Math.max(lo, s.x)));
      if (s.done) {
        runs.delete(value);
        setFlight(value, null, t);
        r.opts.onDone?.();
        return;
      }
      r.frame = requestAnimationFrame(tick);
    };
    r.frame = requestAnimationFrame(tick);
  }
  const mine = run;
  return () => {
    if (runs.get(value) === mine) stopSpring(value);
  };
}

/**
 * Open/close progress for something rendered inside AnimatePresence: 0 shut, 1 open. It springs to 1 when it mounts
 * and to 0 when AnimatePresence lets it go, and is removed only once it is shut. Put back while closing (the same key
 * comes back), it turns round from where it is. Outside AnimatePresence it just opens. `present` is false while it
 * closes: stop taking taps then, so the next tap reaches what is under it.
 */
export function usePresenceSpring(spring: Spring = HOUSE_SPRING): { progress: MotionValue<number>; present: boolean } {
  const [present, safeToRemove] = usePresence();
  const reduced = useReducedMotion() ?? false;
  const progress = useMotionValue(0);
  useEffect(() => {
    springTo(progress, present ? 1 : 0, { spring, reduced, onDone: present ? undefined : () => safeToRemove?.() });
    // No stop on a change of `present`: the next call retargets the same spring, which is the point.
  }, [present]);
  useEffect(() => () => stopSpring(progress), [progress]);
  return { progress, present };
}
