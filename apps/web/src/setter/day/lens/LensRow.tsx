// A row of items on a glass bar, with the iOS 26 lens under the finger (owner 2026-12-18: the iOS 26 tab bar's motion).
// Press and the lens rises from the selected item: a clear, flat middle that enlarges the item and turns it the accent
// colour, and an edge that bends, smears and folds whatever it crosses. It trails the finger, and sinks to a plain dark
// oval on release. Nothing runs while it is still. Reduced motion, or no WebGL: only the plain oval.
// Up, it is wider than the gap between items, so its neighbours ease aside and read in full. Only their drawing moves:
// what the finger is over, and so what gets picked, goes by where the items sit at rest.
//
//   <LensRow kind="grades" items={[{ key, label, face }]} itemW={40} selected={key | null} onPick={(key) => ...} />
//
// Faces are ordinary JSX: text, solid shapes, inline SVG or <img> (see paint.ts for what it can redraw). Let their text
// inherit its colour: the row makes the selected one the accent, and hands that to the lens while it is up. Add data-keep
// to a face that must not turn the accent colour. `carry` is optional: slide up off the row and the item comes along.
// Its glass is in ../day.css.
import { useEffect, useLayoutEffect, useRef, type ReactNode, type PointerEvent as RPE } from 'react';
import { HOUSE_SPRING } from '../../../design/interruptible';
import { bendIn, holeClip, type Bend, type Lens } from './bend';
import { paintDom, readyFonts } from './paint';

class Spring {
  vel = 0;
  t: number;
  constructor(public v: number, public k: number, public c: number) {
    this.t = v;
  }
  step(dt: number) {
    this.vel += (-this.k * (this.v - this.t) - this.c * this.vel) * dt;
    this.v += this.vel * dt;
  }
  settled(eps: number) {
    return Math.abs(this.v - this.t) < eps && Math.abs(this.vel) < eps * 10;
  }
  snap(v: number) {
    this.v = this.t = v;
    this.vel = 0;
  }
}

export type LensItem = { key: string; face: ReactNode; label: string };
export type Carry = { start(key: string, x: number, y: number): boolean; move(x: number, y: number): void; end(x: number, y: number): void; cancel(): void };
type Props = {
  kind: string;
  items: LensItem[];
  itemW: number;
  /** Where the oval rests when no finger is down; null: nowhere. */
  selected: string | null;
  onPick(key: string): void;
  carry?: Carry;
  /** Something is held over the row, about to drop on it. */
  over?: boolean;
  height?: number;
  pad?: number;
  accent?: string;
  ink?: string;
  /** The bar's material. */
  barClass?: string;
  /** The row sits in a sideways scroller, wider than the screen. A swipe moves it and a tap picks; the lens rises on
   *  press and hold, or as the finger slides up off the row, and carries the row along at either end. */
  scroll?: boolean;
};

/** How far above the row the finger goes before the item comes off it. */
const OFF = 20;
const MAG = 0.15;
/** Clear space between the settled lens and the item beside it; the least between two items; the least to the bar's end. */
const CLEAR = 3;
const GAP = 4;
const END = 7;
/** Rise: the house spring, no bounce (420 / 30, a touch of overshoot, until 2026-12-22). Sink: about half a second. */
const RISE = [HOUSE_SPRING.stiffness, HOUSE_SPRING.damping] as const;
const SINK = [70, 16.5] as const;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// The default accent is the pink as a hex, not var(--indigo): paintDom draws it on the lens's canvas, which can't read a CSS variable.
export function LensRow({ kind, items, itemW, selected, onPick, carry, over, height: H = 54, pad = 7, accent = '#FF4FA3', ink = '#F2F2F3', barClass = 'g6-float', scroll }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const base = useRef<HTMLDivElement>(null);
  const figures = useRef<HTMLDivElement>(null);
  const plate = useRef<HTMLDivElement>(null);
  const W = pad * 2 + items.length * itemW;
  // The resting oval: 8 px clear of the bar, so its corner is the bar's less the gap. Lifted: a little taller
  // than the bar and 1.22 times as wide as tall, or just over the item's width if that is more.
  const ph = H - 16;
  const pw = Math.max(ph * 1.3, itemW - 4);
  const lh = H * 1.07;
  const lw = Math.max(lh * 1.22, itemW + 14);
  const s = useRef({ x: new Spring(0, 1100, 50), l: new Spring(0, ...RISE), bend: null as Bend | null, running: false, pressing: false, carrying: false, shown: false, eased: false, dip: 1, pid: -1, at: 0, hold: 0, from: [0, 0] as [number, number], px: 0 });
  const cx = (i: number) => pad + i * itemW + itemW / 2;
  const nearest = (x: number) => clamp(Math.floor((x - pad) / itemW), 0, items.length - 1);

  // Where every item stands while the lens is settled on item i. Beside the lens first, then each one only as far as it
  // must go, and never past the bar's end. Near an end with no room left, the lens and its item step inward instead.
  const widths = useRef<number[]>([]);
  const layout = (i: number) => {
    const w = (j: number) => widths.current[j] ?? itemW;
    const pos = items.map((_, j) => cx(j));
    const need = (side: number[]) => side.reduce((s, j) => s + w(j) + GAP, 0) + (side.length ? lw / 2 + CLEAR + END - GAP : 0);
    const before = items.map((_, j) => j).slice(0, i);
    const after = items.map((_, j) => j).slice(i + 1);
    const [lo, hi] = [need(before), W - need(after)];
    pos[i] = lo <= hi ? clamp(cx(i), lo, hi) : cx(i);
    for (const [side, dir] of [[after, 1], [before.reverse(), -1]] as const) {
      // Outward from the lens, easing off: keep most of the usual gap, so the push fades along the row.
      let edge = pos[i]! + dir * (lw / 2 + CLEAR);
      for (const j of side) {
        const at = edge + (dir * w(j)) / 2;
        pos[j] = dir > 0 ? Math.max(cx(j), at) : Math.min(cx(j), at);
        edge = pos[j]! + dir * (w(j) / 2 + Math.max(GAP, (itemW - w(j)) * 0.7));
      }
      // Back in from the bar's end.
      let stop = dir > 0 ? W - END : END;
      for (const j of [...side].reverse()) {
        const at = stop - (dir * w(j)) / 2;
        pos[j] = dir > 0 ? Math.min(pos[j]!, at) : Math.max(pos[j]!, at);
        stop = pos[j]! - dir * (w(j) / 2 + GAP);
      }
    }
    return pos;
  };
  /** The items for a lens anywhere along the row: the two settled layouts either side of it, blended. */
  const aside = (x: number) => {
    const f = clamp((x - cx(0)) / itemW, 0, items.length - 1);
    const i = Math.min(Math.floor(f), Math.max(0, items.length - 2));
    const t = f - i;
    const k = t * t * (3 - 2 * t);
    const [a, b] = [layout(i), layout(Math.min(i + 1, items.length - 1))];
    const pos = a.map((v, j) => v + (b[j]! - v) * k);
    // The two the lens is between come home by halfway, so both show inside it instead of at its rim.
    const half = (u: number) => { const c = clamp(u, 0, 1); return c * c * (3 - 2 * c); };
    const n = Math.min(i + 1, items.length - 1);
    if (n > i) {
      pos[i] = cx(i) + (a[i]! - cx(i)) * (1 - k) + (b[i]! - cx(i)) * half(2 * t - 1);
      pos[n] = cx(n) + (a[n]! - cx(n)) * half(1 - 2 * t) + (b[n]! - cx(n)) * k;
    }
    // The lens follows the finger, plus whatever its own item has stepped.
    const step = (a[i]! - cx(i)) * (1 - k) + (b[n]! - cx(n)) * k;
    return { pos, lens: x + step };
  };
  const faces = () => figures.current!.querySelectorAll<HTMLElement>('[data-lens-face]');

  const selIndex = selected === null ? -1 : items.findIndex((it) => it.key === selected);

  const render = () => {
    const q = s.current;
    const [P, B] = [plate.current, base.current];
    if (!P || !B || !wrap.current) return;
    const L = clamp(q.l.v, 0, 1.08);
    // The oval, trimmed where it would touch the bar's end.
    const left = Math.max(5, q.x.v - pw / 2);
    P.style.left = `${left}px`;
    P.style.width = `${Math.min(W - 5, q.x.v + pw / 2) - left}px`;
    P.style.opacity = String(q.shown && (q.pressing || selIndex >= 0) ? clamp(1 - (q.pressing ? 4 : 1.5) * L, reduced() || (q.pressing && !q.bend) ? 1 : 0, 1) : 0);
    wrap.current.style.transform = q.dip < 1 ? `scaleX(${(1 - 0.014 * Math.sin(Math.PI * q.dip)).toFixed(5)})` : '';
    const canvas = q.bend?.mine() ? q.bend : null;
    const on = canvas && q.shown && L > 0.01;
    wrap.current.dataset.lifted = on ? '1' : '';
    const el = wrap.current.querySelector<HTMLElement>(':scope > [data-lens-canvas]');
    // Only one item wears the accent at a time: the lens's while it is up.
    wrap.current.style.setProperty('--lens-on', on && L > 0.25 ? ink : accent);
    if (el) el.style.opacity = on ? String(clamp(L / 0.25, 0, 1)) : '0';
    if (!on) {
      B.style.clipPath = '';
      if (q.eased) faces().forEach((f) => (f.style.transform = ''));
      q.eased = false;
      return;
    }
    const to = aside(q.x.v);
    const E = Math.min(1, L);
    const now = items.map((_, j) => cx(j) + (to.pos[j]! - cx(j)) * E);
    faces().forEach((f, j) => (f.style.transform = `translateX(${(now[j]! - cx(j)).toFixed(2)}px)`));
    q.eased = true;
    const x = q.x.v + (to.lens - q.x.v) * E;
    const lens: Lens = {
      x,
      y: H / 2,
      hw: (pw + (lw - pw) * L) / 2,
      hh: (ph + (lh - ph) * L) / 2,
      lift: Math.min(1, L),
      v: clamp(q.x.vel / 700, -1, 1) * E,
      items: now
        .map((c, j): [number, number, number] => [c, cx(j), (widths.current[j] ?? itemW) / 2 + 1])
        .sort((a, b) => Math.abs(a[0] - x) - Math.abs(b[0] - x))
        .slice(0, 8),
    };
    canvas.draw(lens, 1 + MAG * L);
    // Nearly down, the lens fades back into the row itself.
    B.style.clipPath = L > 0.25 ? holeClip(lens, W, H) : '';
  };
  const latest = useRef(render);
  latest.current = render;

  const kick = () => {
    const q = s.current;
    if (q.running) return;
    q.running = true;
    let prev = performance.now();
    const tick = (now: number) => {
      if (!wrap.current) return;
      const dt = clamp((now - prev) / 1000, 0.001, 0.032);
      prev = now;
      for (let k = 0; k < 4; k++) {
        q.x.step(dt / 4);
        // Let go between items: it stays up until it gets there, then sinks.
        if (q.l.t === 1 || Math.abs(q.x.v - q.x.t) < itemW * 0.25) q.l.step(dt / 4);
      }
      if (q.dip < 1) q.dip = Math.min(1, q.dip + dt / 0.5);
      const still = q.x.settled(0.05) && q.l.settled(0.004) && q.dip >= 1;
      if (still) {
        q.running = false;
        q.x.snap(q.x.t);
        q.l.snap(q.l.t);
        if (!q.pressing && selIndexRef.current < 0) q.shown = false;
      }
      latest.current();
      if (!still) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const selIndexRef = useRef(selIndex);
  selIndexRef.current = selIndex;

  const aim = (i: number, lifted: boolean) => {
    const q = s.current;
    q.x.t = cx(i);
    [q.l.k, q.l.c] = lifted ? RISE : SINK;
    q.l.t = lifted && !reduced() ? 1 : 0;
    if (reduced()) q.x.snap(q.x.t), q.l.snap(0);
    kick();
  };
  const place = (i: number) => {
    const q = s.current;
    q.x.snap(cx(i));
    q.l.snap(0);
    q.shown = true;
    latest.current();
  };

  useLayoutEffect(() => {
    const q = s.current;
    if (q.pressing || q.carrying) return;
    if (selIndex < 0) return q.shown ? kick() : undefined;
    if (!q.shown) return place(selIndex);
    aim(selIndex, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selIndex, itemW, items.length]);
  useEffect(() => latest.current());
  useEffect(() => {
    readyFonts(figures.current!);
    return () => s.current.bend?.drop();
  }, []);

  useEffect(() => {
    const el = wrap.current;
    if (!scroll || !el) return;
    const stop = (e: TouchEvent) => (s.current.pressing || s.current.carrying) && e.cancelable && e.preventDefault();
    el.addEventListener('touchmove', stop, { passive: false });
    return () => {
      clearTimeout(s.current.hold);
      el.removeEventListener('touchmove', stop);
    };
  }, [scroll]);
  // The chosen one is always in sight; with none chosen, back to the start.
  useEffect(() => {
    const box = scroll && wrap.current?.closest('[data-grade-scroll]');
    if (!box || s.current.pressing) return;
    const c = selIndex < 0 ? 0 : wrap.current!.getBoundingClientRect().left - box.getBoundingClientRect().left + box.scrollLeft + cx(selIndex);
    const [a, z] = [box.scrollLeft + itemW * 1.2, box.scrollLeft + box.clientWidth - itemW * 1.2];
    if (c < a || c > z) box.scrollTo({ left: c - box.clientWidth / 2, behavior: reduced() ? 'auto' : 'smooth' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scroll, selIndex]);
  /** Lens held at the end of the screen: the row comes along under it. */
  const along = () => {
    const q = s.current;
    const box = wrap.current?.closest('[data-grade-scroll]');
    if (!box || !q.pressing) return;
    const b = box.getBoundingClientRect();
    const d = q.px > b.right - 44 ? q.px - (b.right - 44) : q.px < b.left + 44 ? q.px - (b.left + 44) : 0;
    const was = box.scrollLeft;
    if (d) box.scrollLeft += clamp(d * 0.16, -7, 7);
    if (box.scrollLeft !== was) {
      const x = xOf({ clientX: q.px });
      q.at = nearest(x);
      q.x.t = clamp(x, cx(0) - 8, cx(items.length - 1) + 8);
      kick();
    }
    requestAnimationFrame(along);
  };

  const xOf = (e: { clientX: number }) => e.clientX - (wrap.current?.getBoundingClientRect().left ?? 0);
  const down = (e: RPE<HTMLDivElement>) => {
    const q = s.current;
    if (q.pressing || (e.pointerType === 'mouse' && e.button !== 0)) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* gone */
    }
    q.pid = e.pointerId;
    q.at = nearest(xOf(e));
    q.px = e.clientX;
    if (scroll && e.pointerType !== 'mouse') {
      q.from = [e.clientX, e.clientY];
      clearTimeout(q.hold);
      q.hold = window.setTimeout(lift, 170);
      return;
    }
    lift();
  };
  const lift = () => {
    const q = s.current;
    q.hold = 0;
    if (!q.shown) place(q.at);
    q.pressing = true;
    if (!reduced()) q.bend = bendIn(wrap.current!, W, H, H / 2, (ctx) => {
      // Painted with every item at home, and measured there.
      const f = [...faces()];
      f.forEach((el) => (el.style.transform = ''));
      const k = wrap.current!.offsetWidth / (wrap.current!.getBoundingClientRect().width || 1);
      widths.current = f.map((el) => el.getBoundingClientRect().width * k);
      paintDom(figures.current!, ctx, accent);
    });
    aim(q.at, true);
    if (scroll) requestAnimationFrame(along);
  };
  const move = (e: RPE<HTMLDivElement>) => {
    const q = s.current;
    if (e.pointerId !== q.pid) return;
    q.px = e.clientX;
    if (q.carrying) return carry!.move(e.clientX, e.clientY);
    if (q.hold) {
      const [dx, dy] = [Math.abs(e.clientX - q.from[0]), q.from[1] - e.clientY];
      if (dx > 8) return clearTimeout(q.hold), void (q.hold = 0);
      if (!carry || dy < 8) return;
      clearTimeout(q.hold);
      lift();
    }
    if (!q.pressing) return;
    // Up off the row: the item under the lens comes off with the finger, and the lens drops back to where it rests.
    if (carry && wrap.current!.getBoundingClientRect().top - e.clientY > OFF && carry.start(items[q.at]!.key, e.clientX, e.clientY)) {
      q.carrying = true;
      q.pressing = false;
      return aim(selIndex < 0 ? q.at : selIndex, false);
    }
    const x = xOf(e);
    q.at = nearest(x);
    if (reduced()) return aim(q.at, true);
    q.x.t = clamp(x, cx(0) - 8, cx(items.length - 1) + 8);
    kick();
  };
  const up = (e: RPE<HTMLDivElement>) => {
    const q = s.current;
    if (e.pointerId !== q.pid) return;
    q.pid = -1;
    if (q.carrying) {
      q.carrying = false;
      return e.type === 'pointercancel' ? carry!.cancel() : carry!.end(e.clientX, e.clientY);
    }
    if (q.hold) {
      // A plain tap: the oval goes to it.
      clearTimeout(q.hold);
      q.hold = 0;
      if (e.type === 'pointercancel') return;
      if (!q.shown) place(q.at);
      aim(q.at, false);
      return onPick(items[q.at]!.key);
    }
    if (!q.pressing) return;
    q.pressing = false;
    if (e.type === 'pointercancel') return aim(selIndex < 0 ? q.at : selIndex, false);
    q.dip = reduced() ? 1 : 0;
    q.at = nearest(xOf(e));
    aim(q.at, false);
    onPick(items[q.at]!.key);
  };

  const fill = { position: 'absolute', inset: 0 } as const;
  return (
    <div ref={wrap} data-strip={kind} data-over={over || undefined} style={{ position: 'relative', width: W, height: H }}>
      <div
        className={barClass}
        style={{ ...fill, borderRadius: H / 2, boxShadow: 'var(--g6-shadow)', touchAction: scroll ? 'pan-x' : 'none', cursor: 'pointer', transition: 'transform 200ms', transform: over ? 'scale(1.05)' : undefined, outline: over ? `2px solid ${accent}` : undefined, outlineOffset: 1 }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onContextMenu={(e) => e.preventDefault()}
      >
        <div ref={plate} data-lens-rest style={{ position: 'absolute', top: 8, height: ph, borderRadius: ph / 2, background: 'rgb(0 0 0 / 0.34)', opacity: 0, pointerEvents: 'none' }} />
        {/* The bar's edge and the items: cut out under the lens, which redraws both, bent. */}
        <div ref={base} style={fill}>
          <div style={{ ...fill, borderRadius: H / 2, boxShadow: 'var(--g6-edge)', pointerEvents: 'none' }} />
          <div ref={figures} style={fill}>
            {items.map((it, i) => (
              <div key={it.key} data-strip-item={it.key} data-on={i === selIndex || undefined} aria-label={it.label} role="button" style={{ position: 'absolute', left: pad + i * itemW, top: 5, width: itemW, height: H - 10, display: 'grid', placeItems: 'center', color: i === selIndex ? `var(--lens-on, ${accent})` : ink }}>
                <span data-lens-face style={{ display: 'grid' }}>{it.face}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
