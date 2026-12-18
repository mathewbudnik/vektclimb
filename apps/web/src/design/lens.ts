// The liquid glass lens (2026-12-18), ported from docs/prototypes/liquid-glass-2026-12-17 (`glassSelect`), the owner's
// pick of 12-17 ("almost like that rainbow sort of magnifying glass") and their iOS 26 reference (the Apple Music tab
// bar). One glass selection for a row of choices: at rest a clear glass pill on the picked item; pressed, it lifts into
// a bigger lens that magnifies what is under it, rides the finger from item to item, and settles on the item you let go
// of. The motion is a small spring per axis, stepped on animation frames, writing the lens's transform and size
// straight to the DOM (no React render per frame). The magnified copy is a second, aria-hidden rendering of the row,
// scaled about the lens's centre. Reduced motion: no lift and no glide; the pill just moves.
import { LENS_LOOK, glassOption } from './glassOption';

export type Rect = { x: number; y: number; w: number; h: number };

class Spring {
  v: number;
  t: number;
  vel = 0;
  constructor(
    v: number,
    private k: number,
    private c: number,
  ) {
    this.v = v;
    this.t = v;
  }
  step(dt: number) {
    const a = -this.k * (this.v - this.t) - this.c * this.vel;
    this.vel += a * dt;
    this.v += this.vel * dt;
  }
  settled() {
    return Math.abs(this.v - this.t) < 0.05 && Math.abs(this.vel) < 0.1;
  }
  snap(v = this.t) {
    this.v = this.t = v;
    this.vel = 0;
  }
}

/** The item nearest a point, by distance to its centre: rows of any shape (a bar, a column, a menu). */
export function nearestItem(rects: readonly Rect[], x: number, y: number): number {
  let best = -1;
  let d = Infinity;
  rects.forEach((r, i) => {
    const dx = Math.max(0, Math.abs(x - (r.x + r.w / 2)) - r.w / 2);
    const dy = Math.max(0, Math.abs(y - (r.y + r.h / 2)) - r.h / 2);
    const dd = dx * dx + dy * dy + Math.abs(x - (r.x + r.w / 2)) * 0.001;
    if (dd < d) {
      d = dd;
      best = i;
    }
  });
  return best;
}

/**
 * Where the magnified copy goes so that the point under the lens's centre stays put and the rest grows `m` times about
 * it: a transform for an element laid out like the row (origin 0 0), in the lens's own coordinates. `row` is the row's
 * offset in the track; (cx, cy) the lens's centre and (left, top) its corner, in the track.
 */
export function magTransform(m: number, cx: number, cy: number, left: number, top: number, row: { x: number; y: number }): string {
  const tx = row.x * m + cx * (1 - m) - left;
  const ty = row.y * m + cy * (1 - m) - top;
  return `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${m.toFixed(4)})`;
}

export type LensOpts = {
  lens: HTMLElement;
  mag?: HTMLElement | null;
  /** Each item's box in the track's coordinates. */
  rects: () => Rect[];
  /** The row's offset in the track (where the magnified copy's origin sits at scale 1). */
  row?: () => { x: number; y: number };
  /** Corner radius at rest; omitted, the lens is a capsule (half its height). */
  radius?: number;
  /** Grows past the item while lifted, px [x, y], and magnifies; the default is the ?glass option's. */
  grow?: [number, number];
  magnify?: number;
  reduced?: () => boolean;
};

export type Lens = ReturnType<typeof createLens>;

export function createLens(o: LensOpts) {
  const look = LENS_LOOK[glassOption()];
  const grow = o.grow ?? look.grow;
  const magnify = o.magnify ?? look.magnify;
  const reduced = o.reduced ?? (() => false);
  // Position follows fast; size and lift a touch softer, so the lens swells as it travels (the prototype's numbers).
  const sx = new Spring(0, 520, 36);
  const sy = new Spring(0, 520, 36);
  const sw = new Spring(0, 380, 26);
  const sh = new Spring(0, 380, 26);
  const sl = new Spring(0, 380, 26);
  const all = [sx, sy, sw, sh, sl];
  let raf = 0;
  let pressing = false;
  let shown = false;
  let current = -1;

  const aim = (i: number, lifted: boolean) => {
    const r = o.rects()[i];
    if (!r) return;
    sx.t = r.x + r.w / 2;
    sy.t = r.y + r.h / 2;
    sw.t = r.w;
    sh.t = r.h;
    sl.t = lifted ? 1 : 0;
  };
  const render = () => {
    const L = Math.max(0, sl.v);
    const w = Math.max(0, sw.v + L * grow[0]);
    const h = Math.max(0, sh.v + L * grow[1]);
    const left = sx.v - w / 2;
    const top = sy.v - h / 2;
    const s = o.lens.style;
    s.transform = `translate3d(${left.toFixed(2)}px, ${top.toFixed(2)}px, 0)`;
    s.width = `${w.toFixed(2)}px`;
    s.height = `${h.toFixed(2)}px`;
    s.borderRadius = `${o.radius != null ? o.radius + L * 6 : h / 2}px`;
    o.lens.style.setProperty('--lift', L.toFixed(3));
    if (o.mag) o.mag.style.transform = magTransform(1 + L * (magnify - 1), sx.v, sy.v, left, top, o.row?.() ?? { x: 0, y: 0 });
  };
  const tick = (() => {
    let prev = 0;
    const frame = (now: number) => {
      const dt = Math.min(0.032, prev ? (now - prev) / 1000 : 0.016);
      prev = now;
      for (let k = 0; k < 4; k++) for (const s of all) s.step(dt / 4);
      render();
      if (!pressing && all.every((s) => s.settled())) {
        for (const s of all) s.snap();
        render();
        raf = 0;
        prev = 0;
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    return () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };
  })();
  const setLifted = (on: boolean) => o.lens.toggleAttribute('data-lifted', on);

  return {
    get current() {
      return current;
    },
    get pressing() {
      return pressing;
    },
    /** Put the resting pill on item i at once (first paint, a resize). -1 hides it. */
    snap(i = current) {
      current = i;
      if (i < 0 || !o.rects()[i]) {
        shown = false;
        o.lens.style.visibility = 'hidden';
        return;
      }
      aim(i, false);
      for (const s of all) s.snap();
      setLifted(false);
      shown = true;
      o.lens.style.visibility = '';
      render();
    },
    /** The picked item changed from elsewhere (a tap, a key, the route): glide there. */
    to(i: number) {
      if (pressing) return;
      if (!shown || reduced() || i < 0) return this.snap(i);
      current = i;
      aim(i, false);
      tick();
    },
    /** A finger down on item i: lift and travel there. */
    press(i: number) {
      if (!shown) this.snap(i);
      if (reduced()) return;
      pressing = true;
      aim(i, true);
      setLifted(true);
      tick();
    },
    /** The finger moved, at (x, y) in the track: the lens rides it, sized like the item under it, and leans ahead. */
    follow(x: number, y: number) {
      if (!pressing) return;
      const rects = o.rects();
      const n = nearestItem(rects, x, y);
      const r = rects[n];
      if (!r) return;
      const first = rects[0]!;
      const last = rects[rects.length - 1]!;
      const vx = x - sx.t;
      sx.t = Math.max(Math.min(first.x + first.w / 2, last.x + last.w / 2) - 8, Math.min(Math.max(first.x + first.w / 2, last.x + last.w / 2) + 8, x));
      const vertical = Math.abs(first.y - last.y) > Math.abs(first.x - last.x);
      if (vertical) {
        sx.t = r.x + r.w / 2;
        sy.t = Math.max(first.y + first.h / 2 - 6, Math.min(last.y + last.h / 2 + 6, y));
      } else sy.t = r.y + r.h / 2;
      sw.t = r.w + (vertical ? 0 : Math.min(14, Math.abs(vx) * 1.5));
      sh.t = r.h;
      tick();
    },
    /** Let go on item i (-1: back to the picked one): settle there on the same spring. */
    release(i: number) {
      pressing = false;
      if (i >= 0) current = i;
      setLifted(false);
      if (reduced()) return this.snap(current);
      aim(current, false);
      tick();
    },
    destroy() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}
