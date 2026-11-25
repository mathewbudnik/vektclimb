import type { GymPayload, LayerStateDTO } from '@vekt/shared';
import { TIERS } from '@vekt/shared/tiers';
import { isoProject } from '@vekt/geometry';
import gsap from 'gsap';
import { useReducedMotion } from 'motion/react';
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ditherFill } from '../design/patterns';
import { springEase, SPRING_S } from '../design/spring';
import { bandLabel, type TierName } from '../map/model';
import { COLOR, inkFor, PrintPatterns, type Viewer } from '../map/print';
import { tierTitle } from './model';

const PLAN_MARGIN = 12;
const SLAB = 6; // plane thickness, px
const GAP = 0.3; // resting gap between planes, as a share of plate height
const FAN = 0.24; // extra gap opened above and below the focused plane
const SHIFT = 0.018; // sideways drift per plane away from focus (the Z of the fan), share of width
const PHONE = 640;
const HIT = 44; // label hit zone height, px

type Size = { w: number; h: number };

/** Plan bounds → the floor plate as an iso diamond, in unscaled local units. */
function plateOf(gym: GymPayload) {
  const all = gym.walls.flatMap((w) => w.polyline);
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  const [x0, y0, x1, y1] = [Math.min(...xs) - PLAN_MARGIN, Math.min(...ys) - PLAN_MARGIN, Math.max(...xs) + PLAN_MARGIN, Math.max(...ys) + PLAN_MARGIN];
  const T = isoProject([x0, y0, 0]);
  const R = isoProject([x1, y0, 0]);
  const B = isoProject([x1, y1, 0]);
  const L = isoProject([x0, y1, 0]);
  const ox = L[0];
  const oy = T[1];
  const local = (x: number, y: number): [number, number] => {
    const p = isoProject([x, y, 0]);
    return [p[0] - ox, p[1] - oy];
  };
  return {
    corners: [T, R, B, L].map(([x, y]) => [x - ox, y - oy] as [number, number]),
    width: R[0] - L[0],
    height: B[1] - T[1],
    leftY: L[1] - oy,
    local,
  };
}

type Layout = { s: number; colW: number; plateW: number; plateH: number; baseX: number; baseY: number; g: number; e: number; dx: number };

function layoutFor({ w, h }: Size, plate: { width: number; height: number }): Layout {
  const colW = w < PHONE ? 56 : 104;
  const pad = w < PHONE ? 4 : 16;
  const aw = Math.max(80, w - colW - pad * 2);
  // Width-bound or height-bound, whichever bites first; the fan needs 3 gaps + 2 extra gaps of room.
  const sw = (aw * (1 - 6 * SHIFT)) / plate.width;
  const sh = (h - SLAB - pad * 2) / (plate.height * (1 + 3 * GAP + 2 * FAN));
  const s = Math.max(0.05, Math.min(sw, sh));
  const plateW = plate.width * s;
  const plateH = plate.height * s;
  const g = plateH * GAP;
  const e = plateH * FAN;
  const used = plateH + 3 * g + 2 * e + SLAB;
  return {
    s,
    colW,
    plateW,
    plateH,
    g,
    e,
    dx: aw * SHIFT,
    baseX: colW + pad + (aw - plateW) / 2,
    baseY: (h - used) / 2 + e + 3 * g + SLAB / 2, // top of BASE's plate at rest
  };
}

/** Where tier `t` (0 = BASE) sits when `f` is focused: planes above rise, planes below sink. */
function slotAt(L: Layout, t: number, f: number, collapsed = false) {
  const fan = collapsed ? 0 : t > f ? -L.e : t < f ? L.e : 0;
  const drift = collapsed ? 0 : (t - f) * L.dx;
  return { x: L.baseX + drift, y: L.baseY - t * (collapsed ? L.g * 0.25 : L.g) + fan };
}

type Props = {
  gym: GymPayload;
  layers: Map<string, LayerStateDTO>;
  viewer: Viewer;
  myTier: TierName | undefined;
  focus: TierName;
  onFocus: (t: TierName) => void;
};

export function Planes({ gym, layers, viewer, myTier, focus, onFocus }: Props) {
  const reduced = useReducedMotion() ?? false;
  const wrap = useRef<HTMLDivElement>(null);
  const slots = useRef<Partial<Record<TierName, SVGGElement | null>>>({});
  const [size, setSize] = useState<Size>({ w: 390, h: 360 });
  const [ready, setReady] = useState(false); // true after the first real measurement
  const plate = useMemo(() => plateOf(gym), [gym]);
  const L = useMemo(() => layoutFor(size, plate), [size, plate]);
  const seen = useRef<{ L: Layout; focus: TierName } | null>(null);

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
  useLayoutEffect(() => {
    if (!ready) return; // the intro waits for the first real size, or the resize would snap it
    const f = TIERS.indexOf(focus);
    const els = TIERS.map((t) => slots.current[t]).filter((e): e is SVGGElement => !!e);
    const prev = seen.current;
    seen.current = { L, focus };
    gsap.killTweensOf(els);
    const place = (collapsed: boolean) => TIERS.forEach((t, i) => {
      const el = slots.current[t];
      if (el) gsap.set(el, slotAt(L, i, f, collapsed));
    });
    const stop = () => void gsap.killTweensOf(els);
    if (reduced) {
      place(false);
      if (prev && prev.L === L && prev.focus !== focus) gsap.fromTo(els, { opacity: 0.4 }, { opacity: 1, duration: 0.15, ease: 'none', overwrite: true });
      else gsap.set(els, { opacity: 1 });
      return stop;
    }
    gsap.set(els, { opacity: 1 });
    if (prev && prev.L !== L) {
      place(false);
      return stop;
    }
    if (!prev) place(true);
    TIERS.forEach((t, i) => {
      const el = slots.current[t];
      if (el) gsap.to(el, { ...slotAt(L, i, f), duration: SPRING_S, ease: springEase, delay: prev ? 0 : i * 0.04, overwrite: true });
    });
    return stop;
  }, [L, focus, reduced, ready]);

  const bands = gym.gym.config.tierBands;
  const pt = (c: [number, number]) => `${(c[0] * L.s).toFixed(1)},${(c[1] * L.s).toFixed(1)}`;
  const diamond = plate.corners.map(pt).join(' ');
  const [T, R, B, Lc] = plate.corners.map(([x, y]) => [x * L.s, y * L.s] as [number, number]) as [[number, number], [number, number], [number, number], [number, number]];
  const leftY = plate.leftY * L.s;
  const down = (p: [number, number]) => `${p[0].toFixed(1)},${(p[1] + SLAB).toFixed(1)}`;
  const at = (p: [number, number]) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
  const spineX = -L.colW + 2;
  const band = Math.max(4, L.s * 22); // territory band drawn along each wall

  const wallPolys = useMemo(
    () => gym.walls.map((w) => ({ w, pts: w.polyline.map(([x, y]) => plate.local(x, y)) })),
    [gym, plate],
  );

  const keyDown = (t: TierName) => (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onFocus(t);
    }
  };

  return (
    <div ref={wrap} className="absolute inset-0">
      <svg width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`} className="block text-fg" role="group" aria-label="The four tiers, stacked">
        <PrintPatterns k={1} />
        {/* BASE is drawn first so every plane above it overlaps what is below. */}
        {TIERS.map((tier, t) => {
          const on = tier === focus;
          const stroke = on ? 'var(--fg)' : 'var(--hair-strong)';
          const range = bandLabel(tier, bands).replace(/–(\d)/, '–V$1');
          const fs = L.colW < 80 ? 15 : 19;
          return (
            <g
              key={tier}
              ref={(el) => void (slots.current[tier] = el)}
              data-plane={tier}
              role="button"
              tabIndex={0}
              aria-label={`${tier} ${range}`}
              aria-current={on ? 'true' : undefined}
              className="group cursor-pointer outline-none"
              onClick={() => onFocus(tier)}
              onKeyDown={keyDown(tier)}
            >
              <rect data-hit className="group-focus-visible:stroke-fg" strokeDasharray="3 3" x={-L.colW} y={leftY - 4 - HIT / 2} width={L.colW} height={HIT} fill="transparent" />
              {/* Dimension leader from the spine to the plane's left corner, tier and band above it. */}
              <polyline points={`${spineX},${leftY} 0,${leftY}`} fill="none" stroke={on ? 'var(--fg)' : 'var(--hair-strong)'} />
              <line x1={spineX} y1={leftY - 6} x2={spineX} y2={leftY + 6} stroke="var(--fg)" />
              <text x={spineX + 8} y={leftY - 24} fontSize={fs} fontWeight={600} fill={on ? 'var(--fg)' : 'var(--fg-muted)'}>
                {tierTitle(tier)}
              </text>
              <text x={spineX + 8} y={leftY - 6} fontSize="12" fontWeight={400} fill="var(--fg-muted)">
                {range}
              </text>
              {tier === myTier && <rect x={spineX + 8} y={leftY - 20} width={Math.round(tier.length * fs * 0.62)} height="2" fill={COLOR.c} />}
              {/* Slab: the plane's thickness, dithered darker on the right. */}
              <polygon points={`${at(Lc)} ${at(B)} ${down(B)} ${down(Lc)}`} fill={ditherFill('ink', 0.25)} stroke={stroke} />
              <polygon points={`${at(B)} ${at(R)} ${down(R)} ${down(B)}`} fill={ditherFill('ink', 0.5)} stroke={stroke} />
              <polygon points={diamond} fill="var(--bg)" stroke={stroke} strokeWidth={on ? 1.5 : 1} />
              {/* Plan grid: two hairlines through the centre read as the floor datum. */}
              <path d={`M${T[0] / 2 + B[0] / 2} ${T[1] / 2 + B[1] / 2 - 0}L${(T[0] + Lc[0]) / 2} ${(T[1] + Lc[1]) / 2}M${(T[0] + R[0]) / 2} ${(T[1] + R[1]) / 2}L${(B[0] + Lc[0]) / 2} ${(B[1] + Lc[1]) / 2}`} stroke="var(--grid)" fill="none" />
              {wallPolys.map(({ w, pts }) => {
                const layer = layers.get(`${w.id}:${tier}`) ?? (w.regionId ? layers.get(`${w.regionId}:${tier}`) : undefined);
                const d = pts.map(pt).join(' ');
                const ink = inkFor(layer, viewer);
                const held = ink.faces !== 'k';
                const solid = held ? 0.55 + 0.45 * (layer?.heldPct ?? 0) : 0;
                const both = ink.faces === 'both';
                return (
                  <g key={w.id} data-wall={w.id}>
                    {held && (
                      <g opacity={on ? solid : solid * 0.6}>
                        <polygon points={d} fill={`url(#ht-d-${both ? 'v' : ink.faces})`} stroke={`url(#ht-d-${both ? 'v' : ink.faces})`} strokeWidth={band} strokeLinejoin="round" />
                        {both && <polygon points={d} fill="url(#ht-d-c)" mask="url(#mL)" stroke="url(#ht-d-c)" strokeWidth={band} strokeLinejoin="round" />}
                      </g>
                    )}
                    <polygon points={d} fill="none" stroke={on ? 'var(--fg)' : 'var(--hair-strong)'} strokeWidth="1" strokeDasharray={layer?.fading ? '3 2' : undefined} />
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
