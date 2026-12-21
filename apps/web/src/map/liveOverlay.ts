// The map's overlay (climb marks, names, counts, the heat, the setter's labels and pills) kept on screen while the camera
// moves (owner 2026-12-17: "no weird disappearing ... everything should have motion"). The overlay is laid out by React at
// the view it settled at. While the camera moves, each element that carries a plan anchor (`data-live-at`: plan x, y and a
// height) is shifted every frame to where that anchor now projects, by a transform alone: no layout, no React render. Its
// container undoes the stage's own CSS transform, so the shifts are plain screen pixels and nothing grows with a pinch.
// When the camera settles React lays the overlay out again; what moved glides from where it was to its new place, what
// left fades out and what came fades in, so a settle never jumps.
import { project } from './geometry';
import { planAt, toScreen, type Pt, type View } from './model';
import type { PlacedWall } from './viewWalls';

export type Anchor = [number, number, number];
/** A camera as the overlay sees it: the view (plan to screen after projection) and the angle. */
export type Cam = { view: View; angle: number };

/** Where a plan point at height z lands on screen. */
export const screenOf = (cam: Cam, [x, y, z]: Anchor): Pt => toScreen(cam.view, project({ angle: cam.angle })(x, y, z));

/** The plan point at height `z` that a camera draws at screen point `at` (the inverse of screenOf at that height). */
export function planAt3(cam: Cam, [sx, sy]: Pt, z: number): Anchor {
  const [x, y] = planAt([(sx - cam.view.x) / cam.view.k, (sy - cam.view.y) / cam.view.k + z], cam.angle);
  return [x, y, z];
}

/** How far an anchor moves on screen from one camera to another. */
export const shiftOf = (from: Cam, to: Cam, p: Anchor): Pt => {
  const [a, b] = [screenOf(from, p), screenOf(to, p)];
  return [b[0] - a[0], b[1] - a[1]];
};

/**
 * Whether a drawing of the screen plus `pad` px each side, carried by the CSS `matrix(m)`, still covers the whole screen:
 * each screen corner, taken back through the matrix, lands inside the drawing.
 */
export function coversScreen(m: readonly [number, number, number, number, number, number], size: [number, number], pad: number): boolean {
  const [a, b, c, d, e, f] = m;
  const det = a * d - b * c;
  if (Math.abs(det) < 1e-12) return false;
  return ([[0, 0], [size[0], 0], [0, size[1]], [size[0], size[1]]] as const).every(([x, y]) => {
    const [u, v] = [x - e, y - f];
    const [px, py] = [(d * u - c * v) / det, (a * v - b * u) / det];
    return px >= -pad && px <= size[0] + pad && py >= -pad && py <= size[1] + pad;
  });
}

/** The 2D affine map (CSS `matrix(a, b, c, d, e, f)`) that carries the floor (z = 0) drawn at one camera to where another draws it. */
export function floorMatrix(from: Cam, to: Cam): [number, number, number, number, number, number] {
  const basis = (cam: Cam) => {
    const o = screenOf(cam, [0, 0, 0]);
    const x = screenOf(cam, [1, 0, 0]);
    const y = screenOf(cam, [0, 1, 0]);
    return { o, a: [x[0] - o[0], x[1] - o[1]] as Pt, b: [y[0] - o[0], y[1] - o[1]] as Pt };
  };
  const F = basis(from);
  const T = basis(to);
  // Screen at `from` -> plan: inverse of [a b]; plan -> screen at `to`: [a' b'].
  const det = F.a[0] * F.b[1] - F.a[1] * F.b[0];
  const inv = [F.b[1] / det, -F.a[1] / det, -F.b[0] / det, F.a[0] / det]; // column-major 2x2: [m00, m10, m01, m11]
  const m00 = T.a[0] * inv[0]! + T.b[0] * inv[1]!;
  const m10 = T.a[1] * inv[0]! + T.b[1] * inv[1]!;
  const m01 = T.a[0] * inv[2]! + T.b[0] * inv[3]!;
  const m11 = T.a[1] * inv[2]! + T.b[1] * inv[3]!;
  return [m00, m10, m01, m11, T.o[0] - (m00 * F.o[0] + m01 * F.o[1]), T.o[1] - (m10 * F.o[0] + m11 * F.o[1])];
}

/** The inverse of useCamera's stageTransform(to, from): inside it, the stage's pan and zoom cancel out. */
export const counterStage = (to: View, from: View): string => {
  const r = from.k / to.k;
  return `translate(${-(to.x - (to.k / from.k) * from.x) * r}px, ${-(to.y - (to.k / from.k) * from.y) * r}px) scale(${r})`;
};

/**
 * How squarely a block side with plan normal `n` faces the viewer at an angle, -1 to 1: above 0 it shows (the same test
 * buildFaces makes on the projected edge). The projection rotates the plan, then looks from +X+Y.
 */
export function facing(angle: number, [nx, ny]: Pt): number {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const len = Math.hypot(nx, ny) || 1;
  return (nx * c - ny * s + nx * s + ny * c) / (len * Math.SQRT2);
}

/** The attributes that put an element under the live overlay: its anchor, a key that stays the same across layouts, and the normal of a block side it sits on. */
export const liveAttrs = (p: Anchor, key: string, n?: Pt | null, prop?: 'translate') => ({
  'data-live-at': `${p[0].toFixed(2)} ${p[1].toFixed(2)} ${p[2].toFixed(2)}`,
  'data-live-key': key,
  ...(n ? { 'data-live-n': `${n[0].toFixed(3)} ${n[1].toFixed(3)}` } : {}),
  ...(prop ? { 'data-live-prop': prop } : {}),
});

/** What a frame hands the overlay's own painters (the heat): the live camera and the walls placed at its angle, in paint order. */
export type LiveFrame = { cam: Cam; painted: () => PlacedWall[] };

type Entry = { el: HTMLElement | SVGElement; p: Anchor; n: Pt | null; prop: 'transform' | 'translate'; face0: number; mark: boolean };
/** `ms`: how far into the glide it is; `last`: when its last frame ran (null before the first). */
type Glide = { dx: number; dy: number; s: number; ms: number; last: number | null };
type Snap = Map<string, { el: Element; rect: DOMRect }>;

/** How long a settle's glide and fades take: under the 250 ms the map's other entrances use. */
export const GLIDE_MS = 220;
/** The most a glide moves on by in one frame: a long frame (a render, a busy phone) slows it rather than skipping most of it. */
export const GLIDE_STEP_MS = 34;

/** A glide's time after a frame at `now`: the first frame leaves it where it was, later ones add their gap, capped. */
export const glideAdvance = (ms: number, last: number | null, now: number) => (last === null ? ms : ms + Math.min(GLIDE_STEP_MS, Math.max(0, now - last)));
const ease = (t: number) => 1 - (1 - t) ** 3;

/** A climb's mark, its touch area, ring and friend count (by key): these shrink with the walls as the map zooms out. */
const MARK = /^[mhfor]:/;
/** A mark's size as the map zooms from where it was laid out: held on the way in, and on the way out smaller with the walls, so a row never piles up. */
export const markScale = (from: View, to: View) => Math.min(1, to.k / from.k);

type Rect = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;
/**
 * Where a settle's glide starts, from the element's place before to its place now. Only a change of size that keeps its
 * shape is a zoom. A name that lost its date lines, or was shortened, is not bigger: it keeps its size and its top line glides.
 */
export function glideFrom(was: Rect, now: Rect): { dx: number; dy: number; s: number } {
  const dx = was.left + was.width / 2 - (now.left + now.width / 2);
  const [sw, sh] = [was.width / now.width, was.height / now.height];
  if (!(was.width > 0 && was.height > 0 && now.width > 0 && now.height > 0) || Math.abs(sw / sh - 1) > 0.1) return { dx, dy: was.top - now.top, s: 1 };
  return { dx, dy: was.top + was.height / 2 - (now.top + now.height / 2), s: sh };
}

export class LiveOverlay {
  /** The overlay's container, inside the transformed stage. */
  root: HTMLElement | null = null;
  /** The camera the overlay was laid out at. */
  at: Cam | null = null;
  reduced = false;
  private entries: Entry[] | null = null;
  private cam: Cam | null = null;
  private stage: { to: View; from: View } | null = null;
  private subs = new Set<(f: LiveFrame) => void>();
  private glides = new Map<Element, Glide>();
  private raf = 0;
  private snap: Snap | null = null;

  /** True while a frame has moved the overlay off its laid-out place. */
  get moving() {
    return this.cam !== null;
  }

  subscribe(fn: (f: LiveFrame) => void) {
    this.subs.add(fn);
    return () => void this.subs.delete(fn);
  }

  /** React drew the overlay again: read its anchors afresh on the next write. */
  invalidate() {
    this.entries = null;
  }

  /** One camera frame: `stage` is the transform the stage carries now (to the live view, from the view it was drawn at). */
  frame(cam: Cam, stage: { to: View; from: View }, painted: () => PlacedWall[]) {
    this.cam = cam;
    this.stage = stage;
    this.write();
    for (const fn of this.subs) fn({ cam, painted });
  }

  /** Before React lays the overlay out at a settled camera: where everything is on screen now. */
  snapshot() {
    if (!this.root) return;
    const snap: Snap = new Map();
    for (const el of this.root.querySelectorAll('[data-live-key]')) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) snap.set(el.getAttribute('data-live-key')!, { el, rect });
    }
    this.snap = snap;
  }

  /** After each render of the map: a settle that was waiting for it glides; any other render only re-reads the anchors. */
  afterRender() {
    if (this.snap) this.settle();
    else {
      this.invalidate();
      // Mid-gesture, what React just drew goes straight to where the camera is.
      if (this.cam || this.glides.size) this.write();
    }
  }

  /** After React laid the overlay out at the settled camera (and the stage is back at rest): glide, fade in and fade out. */
  settle() {
    const snap = this.snap;
    this.snap = null;
    this.cam = null;
    this.stage = null;
    this.entries = null;
    const root = this.root;
    if (!root) return;
    root.style.transform = '';
    for (const e of this.collect()) {
      e.el.style[e.prop] = '';
      e.el.style.removeProperty('--face');
    }
    this.glides.clear();
    if (!snap || this.reduced) return;
    const seen = new Set<string>();
    for (const el of root.querySelectorAll<HTMLElement | SVGElement>('[data-live-key]')) {
      const key = el.getAttribute('data-live-key')!;
      seen.add(key);
      const was = snap.get(key);
      const rect = el.getBoundingClientRect();
      if (!was) {
        // New here: fade in (from nothing to whatever opacity it has).
        if (rect.width > 0 || rect.height > 0) el.animate([{ opacity: 0 }, {}], { duration: GLIDE_MS, easing: 'ease-out' });
        continue;
      }
      const { dx, dy, s } = glideFrom(was.rect, rect);
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5 || Math.abs(s - 1) > 0.01) this.glides.set(el, { dx, dy, s, ms: 0, last: null });
    }
    // Gone: the element React let go of fades out where it was.
    for (const [key, { el, rect }] of snap) {
      if (seen.has(key) || el.isConnected || !(el instanceof HTMLElement)) continue;
      el.style.pointerEvents = 'none';
      el.removeAttribute('data-live-key');
      el.removeAttribute('data-live-at');
      const prop = el.getAttribute('data-live-prop') === 'translate' ? 'translate' : 'transform';
      el.style[prop] = '';
      root.appendChild(el);
      const here = el.getBoundingClientRect();
      const { dx, dy, s } = glideFrom(rect, here);
      if (prop === 'translate') el.style.translate = `${dx}px ${dy}px`;
      else el.style.transform = `translate(${dx}px, ${dy}px)${s !== 1 ? ` scale(${s})` : ''}`;
      el.animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], { duration: GLIDE_MS, easing: 'ease-in' }).onfinish = () => el.remove();
    }
    if (this.glides.size) {
      // Nothing shows at its new place before the glide starts.
      this.write();
      this.loop();
    }
  }

  private loop() {
    if (this.raf) return;
    const tick = () => {
      this.raf = 0;
      const now = performance.now();
      for (const g of this.glides.values()) [g.ms, g.last] = [glideAdvance(g.ms, g.last, now), now];
      this.write();
      if (this.glides.size) this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  private collect(): Entry[] {
    if (this.entries) return this.entries;
    const out: Entry[] = [];
    for (const el of this.root?.querySelectorAll<HTMLElement | SVGElement>('[data-live-at]') ?? []) {
      const [x, y, z] = el.getAttribute('data-live-at')!.split(' ').map(Number);
      const n = el.getAttribute('data-live-n')?.split(' ').map(Number);
      const normal: Pt | null = n ? [n[0]!, n[1]!] : null;
      out.push({ el, p: [x!, y!, z!], n: normal, prop: el.getAttribute('data-live-prop') === 'translate' ? 'translate' : 'transform', face0: normal && this.at ? facing(this.at.angle, normal) : 1, mark: MARK.test(el.getAttribute('data-live-key') ?? '') });
    }
    return (this.entries = out);
  }

  private write() {
    const root = this.root;
    if (!root) return;
    const { cam, at, stage } = this;
    root.style.transformOrigin = '0 0';
    root.style.transform = cam && stage ? counterStage(stage.to, stage.from) : '';
    for (const e of this.collect()) {
      // A lifted setter chip is under the finger: it goes where the finger takes it.
      if (e.el.hasAttribute('data-lifted')) continue;
      const [lx, ly] = cam && at ? shiftOf(at, cam, e.p) : [0, 0];
      const g = this.glides.get(e.el);
      let [gx, gy, gs] = [0, 0, 1];
      if (g) {
        const t = Math.min(1, g.ms / GLIDE_MS);
        const left = 1 - ease(t);
        [gx, gy, gs] = [g.dx * left, g.dy * left, 1 + (g.s - 1) * left];
        if (t >= 1) this.glides.delete(e.el);
      }
      if (e.mark && cam && at) gs *= markScale(at.view, cam.view);
      const x = lx + gx;
      const y = ly + gy;
      if (!cam && !g) e.el.style[e.prop] = '';
      else if (e.prop === 'translate') e.el.style.translate = `${x}px ${y}px`;
      else e.el.style.transform = `translate(${x}px, ${y}px)${gs !== 1 ? ` scale(${gs})` : ''}`;
      if (e.n && cam) {
        // A mark on a block side fades as its side turns away, and is gone once it is round the back.
        const f = facing(cam.angle, e.n);
        e.el.style.setProperty('--face', String(Math.max(0, Math.min(1, f / Math.max(0.01, Math.min(0.25, e.face0))))));
      }
    }
  }
}
