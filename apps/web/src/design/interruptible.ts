// Rule 1 of docs/plan/apple-motion-rules.md (owner 2026-12-16): never make the user wait. Anything that opens, closes,
// moves to a height or expands can be sent somewhere else mid-flight, and turns round from where it is, at the speed it
// has, without finishing first.
//
// SpringTrack is the house spring (k 200, c 26, design/spring.ts) solved exactly from any position and speed, so a new
// target picks up the old motion with nothing lost. springTo drives a motion value with it; a second call on the same
// value retargets the running spring. usePresenceSpring is open/close progress for anything rendered in AnimatePresence.
// Units: time in ms (performance.now), speed in units per second (motion's convention); release.ts speeds are per ms.
import { usePresence, useMotionValue, useReducedMotion, type MotionValue } from 'motion/react';
import { useEffect } from 'react';

export type Spring = { stiffness: number; damping: number; mass?: number };

/** The house spring: about 450 ms, no visible overshoot (DESIGN.md, Motion). */
export const HOUSE_SPRING: Spring = { stiffness: 200, damping: 26 };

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

/** Stops a spring started by springTo, where it is (a finger took the value). */
export function stopSpring(value: MotionValue<number>): void {
  const run = runs.get(value);
  if (!run) return;
  cancelAnimationFrame(run.frame);
  runs.delete(value);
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
  const lo = opts.clamp?.[0] ?? -Infinity;
  const hi = opts.clamp?.[1] ?? Infinity;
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
  } else {
    const track = new SpringTrack(value.get(), opts.spring);
    track.retarget(to, now, opts.velocity ?? value.getVelocity());
    run = { track, frame: 0, opts };
    runs.set(value, run);
    const r = run;
    const tick = (t: number) => {
      if (runs.get(value) !== r) return;
      const s = r.track.sample(Math.max(t, performance.now()));
      value.set(Math.min(hi, Math.max(lo, s.x)));
      if (s.done) {
        runs.delete(value);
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
