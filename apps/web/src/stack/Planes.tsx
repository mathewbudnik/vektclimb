import { divisionMeta, type GymPayload, type LayerStateDTO } from '@vekt/shared';
import gsap from 'gsap';
import { useReducedMotion } from 'motion/react';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { springEase, SPRING_S } from '../design/spring';
import { type Pt } from '../map/model';
import { COLOR, type Viewer } from '../map/print';
import { DivisionCrest } from './DivisionCrest';
import { plateOf, pt, slabInk, slabSides, SLAB, type InkState, type Plate } from './plate';

const GAP = 0.27; // resting gap between planes, as a share of plate height
const FAN = 0.36; // extra gap opened above and below the focused plane
const FOCUS_SCALE = 1.16; // selected division grows cleanly in place (Duolingo style)
const REST_SCALE = 0.88; // unselected divisions shrink uniformly back into the stack
const PHONE = 640;
const LABEL_EM = 0.6; // generous average glyph width of the semibold labels, in ems
const HIT = 44; // label hit zone height, px
const PAD = 16; // room around each slab's plate inside its own small layer, for strokes
const CLEAR = 8; // gap between the label column and the focused slab's left corner, px

type Size = { w: number; h: number };

let pen: CanvasRenderingContext2D | null | undefined;
let family: string | undefined;
const widths = new Map<string, number>();

/**
 * A floor name's drawn width, so the crest and underline can sit left of the right-aligned name.
 * Measured on a canvas once the label font has loaded; a close estimate until then.
 */
function nameWidth(name: string, fs: number, weight: number): number {
  family ??= getComputedStyle(document.body).fontFamily;
  const font = `${weight} ${fs}px ${family}`;
  const key = `${font}|${name}`;
  const known = widths.get(key);
  if (known !== undefined) return known;
  if (!document.fonts.check(font)) return Math.round(name.length * fs * 0.58);
  pen ??= document.createElement('canvas').getContext('2d');
  if (!pen) return Math.round(name.length * fs * 0.58);
  pen.font = font;
  const w = Math.ceil(pen.measureText(name).width);
  widths.set(key, w);
  return w;
}

type Layout = {
  s: number;
  fs: number;
  colW: number;
  plateW: number;
  plateH: number;
  /** The plate's left corner below its top, px. */
  leftY: number;
  baseX: number;
  baseY: number;
  g: number;
  e: number;
  /** The label column's right edge: clear of the focused (1.16x) slab's left corner. */
  colRight: number;
  /** A resting (0.88x) slab's left corner x, where the leaders end. */
  restLeft: number;
  crestSz: number;
  hitH: number;
  /** Each label's own box, relative to its leader line (y 0). */
  label: { x0: number; y0: number; w: number; h: number };
};

function layoutFor({ w, h }: Size, plate: Plate, n: number, longest: number): Layout {
  const fs = w < PHONE ? 13 : 17;
  const colW = Math.ceil(longest * fs * LABEL_EM) + (w < PHONE ? 30 : 38); // longest floor name + crest + scale headroom
  const pad = w < PHONE ? 4 : 18;
  const padL = Math.ceil(colW * (w < PHONE ? 1.12 : FOCUS_SCALE) + (w < PHONE ? 10 : 18));
  const padR = w < PHONE ? 12 : 28;
  const aw = Math.max(80, w - padL - padR);
  // Width-bound or height-bound, whichever bites first; leave clean room for symmetric 1.16x growth.
  const sw = (aw * 0.9) / plate.width;
  const sh = (h - SLAB - pad * 2) / (plate.height * (1 + (n - 1) * GAP + 2 * FAN + 0.14) + plate.rise * FOCUS_SCALE);
  const s = Math.max(0.05, Math.min(sw, sh));
  const plateW = plate.width * s;
  const plateH = plate.height * s;
  const g = plateH * GAP;
  const e = plateH * FAN;
  const rise = plate.rise * s;
  const used = rise * 1.1 + plateH + (n - 1) * g + 2 * e + SLAB;
  const baseX = padL + (aw - plateW) / 2;
  // Slabs scale about their own centre, so a left corner sits at centre - scale * half width.
  const cornerAt = (scale: number) => baseX + (plateW / 2) * (1 - scale);
  const colRight = Math.floor(cornerAt(FOCUS_SCALE) - CLEAR);
  const restLeft = cornerAt(REST_SCALE);
  const crestSz = fs <= 13 ? 17 : 20;
  const hitH = Math.min(HIT, Math.max(8, Math.floor(g * 0.78)));
  const x0 = Math.max(0, colRight - colW);
  const y0 = Math.floor(Math.min(-8 - hitH / 2, -7 - crestSz, -10 - fs));
  const y1 = Math.ceil(Math.max(-8 + hitH / 2, 2));
  return {
    s,
    fs,
    colW,
    plateW,
    plateH,
    leftY: plate.leftY * s,
    g,
    e,
    baseX,
    baseY: (h - used) / 2 + rise * 1.08 + e + (n - 1) * g, // top of the bottom floor's plate at rest
    colRight,
    restLeft,
    crestSz,
    hitH,
    label: { x0, y0, w: Math.ceil(restLeft + 2 - x0), h: y1 - y0 },
  };
}

/** Where floor `t` (0 = the bottom) sits when `f` is focused: aligned column, symmetric scale from own center. */
function slotAt(L: Layout, t: number, f: number, collapsed = false) {
  const fan = collapsed ? 0 : t > f ? -L.e : t < f ? L.e : 0;
  const y = L.baseY - t * (collapsed ? L.g * 0.25 : L.g) + fan;
  const scale = collapsed ? 1 : t === f ? FOCUS_SCALE : REST_SCALE;
  const cy = L.plateH / 2;
  return { x: L.baseX, y, scale, labelY: y + cy + (L.leftY - cy) * scale };
}

/** GSAP vars for a slab's layer: its plate sits PAD in from the layer's corner. */
const slabVars = (L: Layout, s: ReturnType<typeof slotAt>) => ({
  x: s.x - PAD,
  y: s.y - PAD,
  scale: s.scale,
  transformOrigin: `${(PAD + L.plateW / 2).toFixed(1)}px ${(PAD + L.plateH / 2).toFixed(1)}px`,
});

/** GSAP vars for a label's layer: it only moves up and down, tracking its plate's left corner. */
const labelVars = (L: Layout, s: ReturnType<typeof slotAt>) => ({ y: s.labelY + L.label.y0 });

type Props = {
  gym: GymPayload;
  /** League floor names, bottom first. */
  floors: string[];
  /** The viewer's floor this week, or null (signed out, not in the league). */
  mine: number | null;
  /** Highest floor the viewer has reached; floors above it print pale. */
  maxFloor: number;
  focus: number;
  onFocus: (floor: number) => void;
  /** Live layer ownership & contested state across tiers, for the focused floor's gym map. */
  layers?: Map<string, LayerStateDTO>;
  viewer?: Viewer;
};

export function Planes({ gym, floors, mine, maxFloor, focus, onFocus }: Props) {
  const reduced = useReducedMotion() ?? false;
  const wrap = useRef<HTMLDivElement>(null);
  const slabs = useRef<(SVGSVGElement | null)[]>([]);
  const labels = useRef<(SVGSVGElement | null)[]>([]);
  const [size, setSize] = useState<Size>({ w: 390, h: 360 });
  const [ready, setReady] = useState(false); // true after the first real measurement
  const plate = useMemo(() => plateOf(gym), [gym]);
  const n = floors.length;
  const longest = useMemo(() => Math.max(...floors.map((f) => f.length)), [floors]);
  const L = useMemo(() => layoutFor(size, plate, n, longest), [size, plate, n, longest]);
  const seen = useRef<{ L: Layout; focus: number } | null>(null);
  // Labels re-measure their names once the web font has arrived.
  const [fontsReady, setFontsReady] = useState(() => document.fonts.status === 'loaded');
  useEffect(() => {
    if (fontsReady) return;
    let live = true;
    void document.fonts.ready.then(() => live && setFontsReady(true));
    return () => void (live = false);
  }, [fontsReady]);
  // Stable ref callbacks, so a tap re-renders only the two labels whose state changed.
  const labelRefs = useMemo(() => Array.from({ length: n }, (_, i) => (el: SVGSVGElement | null) => void (labels.current[i] = el)), [n]);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => {
      const w = Math.round(el.clientWidth);
      const h = Math.round(el.clientHeight);
      setSize((p) => (p.w === w && p.h === h ? p : { w, h }));
      setReady(true);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Position the planes. First paint fans open from a collapsed stack; a tier change springs the
  // planes to their new slots; a resize snaps. Reduced motion: no travel, a 150 ms cross-fade.
  // Only transforms move: every slab is pre-inked opaque, so nothing repaints mid-spring.
  useLayoutEffect(() => {
    if (!ready) return; // the intro waits for the first real size, or the resize would snap it
    const f = focus;
    const slabEls = slabs.current.slice(0, n).filter((e): e is SVGSVGElement => !!e);
    const labelEls = labels.current.slice(0, n).filter((e): e is SVGSVGElement => !!e);
    const all = [...slabEls, ...labelEls];
    const prev = seen.current;
    seen.current = { L, focus };
    gsap.killTweensOf(all);
    const place = (collapsed: boolean) => {
      for (let i = 0; i < n; i++) {
        const s = slotAt(L, i, f, collapsed);
        const [slab, label] = [slabs.current[i], labels.current[i]];
        if (slab) gsap.set(slab, slabVars(L, s));
        if (label) gsap.set(label, labelVars(L, s));
      }
    };
    const stop = () => void gsap.killTweensOf(all);
    if (reduced) {
      place(false);
      gsap.set(slabEls, { opacity: 1 }); // a fade cut short by a resize must not leave a slab see-through
      if (prev && prev.L === L && prev.focus !== focus) {
        gsap.fromTo(slabEls, { opacity: 0.3 }, { opacity: 1, duration: 0.15, ease: 'none', overwrite: true });
      }
      return stop;
    }
    if (prev && prev.L !== L) {
      place(false);
      return stop;
    }
    if (!prev) place(true);
    for (let i = 0; i < n; i++) {
      const s = slotAt(L, i, f);
      const motion = { duration: SPRING_S, ease: springEase, delay: prev ? 0 : i * 0.04, overwrite: true };
      const [slab, label] = [slabs.current[i], labels.current[i]];
      if (slab) gsap.to(slab, { ...slabVars(L, s), ...motion });
      if (label) gsap.to(label, { ...labelVars(L, s), ...motion });
    }
    return stop;
  }, [L, focus, reduced, ready, n]);

  const k = L.s;
  const sides = useMemo(() => slabSides(plate), [plate]);
  const geo = useMemo(() => ({ plate, sides, k }), [plate, sides, k]);
  const box = { w: Math.ceil(L.plateW + 2 * PAD), h: Math.ceil(L.plateH + SLAB + 2 * PAD) };

  return (
    <div ref={wrap} className="absolute inset-0 overflow-hidden" role="group" aria-label="The league floors, stacked">
      <svg width={0} height={0} className="absolute" aria-hidden="true">
        <defs>
          {divisionMeta(8).gradient && (
            <linearGradient id="alphane-prism" x1="0" y1="0" x2="1" y2="1">
              {divisionMeta(8).gradient!.map((c, i) => (
                <stop key={c} offset={i / 2} stopColor={c} />
              ))}
            </linearGradient>
          )}
        </defs>
      </svg>
      {/* Each floor's slab is its own small SVG, moved by a CSS transform: the GPU slides the painted
          layer and nothing repaints while the stack springs. The bottom floor comes first so every slab above overlaps it. */}
      {floors.map((name, i) => (
        <svg
          key={name}
          ref={(el) => void (slabs.current[i] = el)}
          data-slot={i}
          aria-hidden="true"
          width={box.w}
          height={box.h}
          viewBox={`${-PAD} ${-PAD} ${box.w} ${box.h}`}
          className="absolute top-0 left-0 block"
          style={{ pointerEvents: 'none', willChange: 'transform', zIndex: i === focus ? 20 : i }}
        >
          <Slab floor={i} ink={i === focus ? 'full' : i <= maxFloor ? 'rest' : 'locked'} reached={i <= maxFloor} geo={geo} onFocus={onFocus} />
        </svg>
      ))}
      {/* Labels sit outside the scaled layers: they only slide up and down, so the text never resamples. */}
      {floors.map((name, i) => (
        <Label key={name} ref={labelRefs[i]!} floor={i} name={name} current={i === focus} mine={i === mine} reached={i <= maxFloor} L={L} fontsReady={fontsReady} onFocus={onFocus} />
      ))}
    </div>
  );
}

type Geo = { plate: Plate; sides: { a: Pt; b: Pt; left: boolean }[]; k: number };

type SlabProps = { floor: number; ink: InkState; reached: boolean; geo: Geo; onFocus: (floor: number) => void };

/** One league floor as a plain slab: the plate and its two visible sides in the division's colours. */
const Slab = memo(function Slab({ floor, ink, reached, geo, onFocus }: SlabProps) {
  const { plate, sides, k } = geo;
  const c = slabInk(floor, ink);
  const prism = ink === 'full' && divisionMeta(floor).gradient;
  const down = (p: Pt): Pt => [p[0], p[1] + SLAB / k];
  return (
    <g transform={`scale(${k})`} data-ink={ink} data-reached={reached || undefined} className="cursor-pointer" style={{ pointerEvents: 'auto' }} onClick={() => onFocus(floor)}>
      {sides.map(({ a, b, left }, i) => (
        <polygon key={i} points={[a, b, down(b), down(a)].map(pt).join(' ')} fill={left ? c.left : c.right} stroke={c.stroke} strokeWidth={1} vectorEffect="non-scaling-stroke" />
      ))}
      <polygon points={plate.corners.map(pt).join(' ')} fill={c.top} stroke={prism ? 'url(#alphane-prism)' : c.stroke} strokeWidth={c.strokeWidth} vectorEffect="non-scaling-stroke" />
    </g>
  );
});

type LabelProps = {
  ref: (el: SVGSVGElement | null) => void;
  floor: number;
  name: string;
  /** The picked floor. */
  current: boolean;
  mine: boolean;
  /** False for floors above the viewer's highest: printed pale. */
  reached: boolean;
  L: Layout;
  /** Re-renders the label to measure its name in the loaded font. */
  fontsReady: boolean;
  onFocus: (floor: number) => void;
};

/** A floor's crest and name, right-aligned left of the stack, with a leader to its plate's left corner. */
const Label = memo(function Label({ ref, floor, name, current, mine, reached, L, onFocus }: LabelProps) {
  const { colRight, restLeft, colW, fs, crestSz, hitH, label } = L;
  const meta = divisionMeta(floor);
  const weight = current ? 700 : 600;
  const nameW = nameWidth(name, fs, weight);
  const keyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onFocus(floor);
    }
  };
  return (
    <svg
      ref={ref}
      data-plane={floor}
      role="button"
      tabIndex={0}
      aria-label={name}
      aria-current={current ? 'true' : undefined}
      width={label.w}
      height={label.h}
      viewBox={`${label.x0} ${label.y0} ${label.w} ${label.h}`}
      className="group absolute top-0 block cursor-pointer outline-none"
      style={{ left: label.x0, pointerEvents: 'none', willChange: 'transform', zIndex: 10 }}
      onClick={() => onFocus(floor)}
      onKeyDown={keyDown}
    >
      <rect data-hit className="group-focus-visible:stroke-fg" strokeDasharray="3 3" x={colRight - colW} y={-8 - hitH / 2} width={colW} height={hitH} fill="transparent" style={{ pointerEvents: 'auto' }} />
      <g transform={`translate(${colRight - nameW - 5 - crestSz} ${-7 - crestSz})`}>
        <DivisionCrest floor={floor} size={crestSz} animated={false} locked={false} />
      </g>
      <text
        x={colRight}
        y={-10}
        textAnchor="end"
        fontSize={fs}
        fontWeight={weight}
        fill={current ? (meta.dark ? meta.accentText : 'var(--fg)') : meta.accentText}
        opacity={current || reached ? 1 : 0.78}
      >
        {name}
      </text>
      {mine && <rect x={colRight - nameW} y={-6} width={nameW} height="2" fill={COLOR.c} />}
      <line data-leader x1={colRight + 4} y1={0} x2={restLeft} y2={0} stroke={current ? meta.accent : meta.rimDark} strokeWidth={current ? 1.8 : 1} opacity={current || reached ? 1 : 0.72} />
    </svg>
  );
});
