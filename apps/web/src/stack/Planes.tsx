import type { GymClimb, GymPayload } from '@vekt/shared';
import gsap from 'gsap';
import { useReducedMotion } from 'motion/react';
import { memo, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { springEase, SPRING_S } from '../design/spring';
import { FloorLines } from '../map/FloorLines';
import { FloorZones } from '../map/FloorZones';
import { floorOf, project, worldAt } from '../map/geometry';
import { MapPatterns } from '../map/GymMap';
import { IsoWall } from '../map/IsoWall';
import { type Pt } from '../map/model';
import { COLOR, PrintPatterns, type Viewer } from '../map/print';
import { placeWall } from '../map/viewWalls';

/** The map turned a little off square, so each slab shows two sides and the stack reads in depth. */
const VIEW = { angle: Math.PI / 8 };
const SLAB = 14; // plane thickness, px: each division reads as a solid slab of the gym
const GAP = 0.3; // resting gap between planes, as a share of plate height
const FAN = 0.24; // extra gap opened above and below the focused plane
const SHIFT = 0.018; // sideways drift per plane away from focus (the Z of the fan), share of width
const PHONE = 640;
const LABEL_EM = 0.6; // generous average glyph width of the semibold labels, in ems
const HIT = 44; // label hit zone height, px

type Size = { w: number; h: number };

/**
 * The gym's floor plate and walls at the map's own view, in unscaled local units (the plate's left
 * corner at x 0, its back corner at y 0). Walls rise above the plate's back edge by `rise`.
 */
function plateOf(gym: GymPayload) {
  const f = floorOf(gym);
  const proj = project(VIEW);
  const ring = [proj(f.x0, f.y0), proj(f.x1, f.y0), proj(f.x1, f.y1), proj(f.x0, f.y1)];
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  const [ox, oy] = [Math.min(...xs), Math.min(...ys)];
  const world = worldAt(gym.walls, VIEW);
  const local = (x: number, y: number): Pt => {
    const p = proj(x, y);
    return [p[0] - ox, p[1] - oy];
  };
  const corners = ring.map(([x, y]) => [x - ox, y - oy] as Pt);
  const left = corners.reduce((a, b) => (b[0] < a[0] ? b : a));
  return {
    corners,
    ox,
    oy,
    width: Math.max(...xs) - ox,
    height: Math.max(...ys) - oy,
    rise: Math.max(0, oy - world[1]),
    leftY: left[1],
    lines: gym.gym.floorLines,
    local,
  };
}

type Layout = { s: number; fs: number; colW: number; plateW: number; plateH: number; baseX: number; baseY: number; g: number; e: number; dx: number };

function layoutFor({ w, h }: Size, plate: { width: number; height: number; rise: number }, n: number, longest: number): Layout {
  const fs = w < PHONE ? 13 : 17;
  const colW = Math.ceil(longest * fs * LABEL_EM) + 14; // the longest floor name (Sleepwalker) plus the spine's margin
  const pad = w < PHONE ? 4 : 16;
  const aw = Math.max(80, w - colW - pad * 2);
  // Width-bound or height-bound, whichever bites first; the fan needs n - 1 gaps + 2 extra gaps of room.
  const sw = (aw * (1 - 2 * (n - 1) * SHIFT)) / plate.width;
  const sh = (h - SLAB - pad * 2) / (plate.height * (1 + (n - 1) * GAP + 2 * FAN) + plate.rise);
  const s = Math.max(0.05, Math.min(sw, sh));
  const plateW = plate.width * s;
  const plateH = plate.height * s;
  const g = plateH * GAP;
  const e = plateH * FAN;
  const rise = plate.rise * s;
  const used = rise + plateH + (n - 1) * g + 2 * e + SLAB;
  return {
    s,
    fs,
    colW,
    plateW,
    plateH,
    g,
    e,
    dx: aw * SHIFT,
    baseX: colW + pad + (aw - plateW) / 2,
    baseY: (h - used) / 2 + rise + e + (n - 1) * g, // top of the bottom floor's plate at rest
  };
}

/** Where floor `t` (0 = the bottom) sits when `f` is focused: planes above rise, planes below sink. */
function slotAt(L: Layout, t: number, f: number, collapsed = false) {
  const fan = collapsed ? 0 : t > f ? -L.e : t < f ? L.e : 0;
  const drift = collapsed ? 0 : (t - f) * L.dx;
  return { x: L.baseX + drift, y: L.baseY - t * (collapsed ? L.g * 0.25 : L.g) + fan };
}

type Props = {
  gym: GymPayload;
  /** League floor names, bottom first. */
  floors: string[];
  /** The viewer's floor this week, or null (signed out, not in the league). */
  mine: number | null;
  /** Highest floor the viewer has reached; floors above it print grey. */
  maxFloor: number;
  focus: number;
  onFocus: (floor: number) => void;
};

export function Planes({ gym, floors, mine, maxFloor, focus, onFocus }: Props) {
  const reduced = useReducedMotion() ?? false;
  const wrap = useRef<HTMLDivElement>(null);
  const slots = useRef<(SVGSVGElement | null)[]>([]);
  const [size, setSize] = useState<Size>({ w: 390, h: 360 });
  const [ready, setReady] = useState(false); // true after the first real measurement
  const plate = useMemo(() => plateOf(gym), [gym]);
  const n = floors.length;
  const longest = useMemo(() => Math.max(...floors.map((f) => f.length)), [floors]);
  const L = useMemo(() => layoutFor(size, plate, n, longest), [size, plate, n, longest]);
  const seen = useRef<{ L: Layout; focus: number } | null>(null);
  // The plane drawn in full ink follows the focus once the stack has landed: repainting two planes
  // mid-spring is what stalls a frame, so the slide runs on the painted layers and the ink swaps after.
  const [inked, setInked] = useState(focus);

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
    const f = focus;
    const els = slots.current.slice(0, n).filter((e): e is SVGSVGElement => !!e);
    const prev = seen.current;
    seen.current = { L, focus };
    gsap.killTweensOf(els);
    const place = (collapsed: boolean) => floors.forEach((_, i) => {
      const el = slots.current[i];
      if (el) gsap.set(el, slotAt(L, i, f, collapsed));
    });
    const stop = () => void gsap.killTweensOf(els);
    const land = () => setInked(focus);
    if (reduced) {
      land();
      place(false);
      if (prev && prev.L === L && prev.focus !== focus) gsap.fromTo(els, { opacity: 0.4 }, { opacity: 1, duration: 0.15, ease: 'none', overwrite: true });
      else gsap.set(els, { opacity: 1 });
      return stop;
    }
    gsap.set(els, { opacity: 1 });
    if (prev && prev.L !== L) {
      land();
      place(false);
      return stop;
    }
    if (!prev) place(true);
    floors.forEach((_, i) => {
      const el = slots.current[i];
      if (el) gsap.to(el, { ...slotAt(L, i, f), duration: SPRING_S, ease: springEase, delay: prev ? 0 : i * 0.04, overwrite: true, onComplete: i === focus ? land : undefined });
    });
    return stop;
  }, [L, focus, reduced, ready, floors, n]);

  const k = L.s;
  // The slab's visible sides, in plate units: an edge shows when its outward normal points down the screen.
  const sides = useMemo(() => {
    const ring = plate.corners;
    const mid: Pt = [ring.reduce((n, p) => n + p[0], 0) / 4, ring.reduce((n, p) => n + p[1], 0) / 4];
    return ring.flatMap((a, i) => {
      const b = ring[(i + 1) % 4]!;
      const nx = b[1] - a[1];
      const ny = a[0] - b[0];
      const out = nx * ((a[0] + b[0]) / 2 - mid[0]) + ny * ((a[1] + b[1]) / 2 - mid[1]) >= 0 ? 1 : -1;
      return ny * out > 1e-3 ? [{ a, b, left: nx * out < -1e-3 }] : [];
    });
  }, [plate]);

  // The walls exactly as the map draws them: faces, caps, the Arch's ribs and platform.
  const placed = useMemo(() => gym.walls.map((w) => placeWall(w, VIEW)).sort((a, b) => a.wall.prism.depth - b.wall.prism.depth), [gym]);
  const geo = useMemo(() => ({ plate, sides, placed, k, colW: L.colW, fs: L.fs }), [plate, sides, placed, k, L.colW, L.fs]);

  return (
    <div ref={wrap} className="absolute inset-0 overflow-hidden" role="group" aria-label="The league floors, stacked">
      {/* Shared screens and the plate clip, mounted once; every plane's own SVG points at them. */}
      <svg width={0} height={0} className="absolute" aria-hidden="true">
        <PrintPatterns k={k} />
        <MapPatterns k={k} />
        <defs>
          <clipPath id="plane-plate">
            {/* In the walls' own (projected) units: it clips inside the plate's translate. */}
            <polygon points={plate.corners.map(([x, y]) => pt([x + plate.ox, y + plate.oy])).join(' ')} />
          </clipPath>
        </defs>
      </svg>
      {/* Each floor is its own SVG, moved by a CSS transform: the GPU slides the painted layer
          and nothing repaints while the stack springs. The bottom floor comes first so every plane above overlaps it. */}
      {floors.map((name, i) => (
        <svg
          key={name}
          ref={(el) => void (slots.current[i] = el)}
          data-slot={i}
          width={size.w}
          height={size.h}
          viewBox={`0 0 ${size.w} ${size.h}`}
          className="absolute top-0 left-0 block overflow-visible text-fg"
          style={{ pointerEvents: 'none', willChange: 'transform' }}
        >
          <Plane floor={i} name={name} current={i === focus} on={i === inked} mine={i === mine} reached={i <= maxFloor} geo={geo} onFocus={onFocus} />
        </svg>
      ))}
    </div>
  );
}

const pt = (p: Pt) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;

type Geo = {
  plate: ReturnType<typeof plateOf>;
  sides: { a: Pt; b: Pt; left: boolean }[];
  placed: ReturnType<typeof placeWall>[];
  k: number;
  colW: number;
  fs: number;
};

type PlaneProps = {
  floor: number;
  name: string;
  /** The picked floor (for assistive tech, at once). */
  current: boolean;
  /** Drawn in full ink: the picked floor, once the stack has landed. */
  on: boolean;
  mine: boolean;
  /** False for floors above the viewer's highest: printed grey. */
  reached: boolean;
  geo: Geo;
  onFocus: (floor: number) => void;
};

const NO_EMPHASIS = new Map<string, 'hover' | 'muted'>();

/** One league floor: its name on the spine, the slab, the gym floor with its pads, and the walls in house ink. */
const Plane = memo(function Plane({ floor, name, current, on, mine, reached, geo, onFocus }: PlaneProps) {
  const { plate, k, colW, fs } = geo;
  const stroke = on ? 'var(--fg)' : 'var(--hair-strong)';
  const leftY = plate.leftY * k;
  const spineX = -colW + 2;
  const keyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onFocus(floor);
    }
  };
  return (
    <g
      data-plane={floor}
      role="button"
      tabIndex={0}
      aria-label={name}
      aria-current={current ? 'true' : undefined}
      className="group cursor-pointer outline-none"
      style={{ pointerEvents: 'auto' }}
      onClick={() => onFocus(floor)}
      onKeyDown={keyDown}
    >
      <rect data-hit className="group-focus-visible:stroke-fg" strokeDasharray="3 3" x={-colW} y={leftY - 4 - HIT / 2} width={colW} height={HIT} fill="transparent" />
      {/* Dimension leader from the spine to the plane's left corner, the floor's name above it. */}
      <polyline points={`${spineX},${leftY} 0,${leftY}`} fill="none" stroke={stroke} />
      <line x1={spineX} y1={leftY - 6} x2={spineX} y2={leftY + 6} stroke="var(--fg)" />
      <text x={spineX + 8} y={leftY - 10} fontSize={fs} fontWeight={600} fill={on ? 'var(--fg)' : 'var(--fg-muted)'} opacity={reached || on ? 1 : 0.6}>
        {name}
      </text>
      {mine && <rect x={spineX + 8} y={leftY - 6} width={Math.round(name.length * fs * 0.56)} height="2" fill={COLOR.c} />}
      <PlaneArt on={on} reached={reached} geo={geo} />
    </g>
  );
});

const NO_CLIMBS: GymClimb[] = [];
const NO_TIER = () => false;
const HOUSE: Viewer = { userId: null, crewUserIds: new Set() };

/** The floor's drawing: slab, gym floor, pads, walls in house ink. Memoised apart from the label, so a tap repaints nothing until the stack lands. */
const PlaneArt = memo(function PlaneArt({ on, reached, geo }: Pick<PlaneProps, 'on' | 'reached' | 'geo'>) {
  const { plate, sides, placed, k } = geo;
  const stroke = on ? 'var(--fg)' : 'var(--hair-strong)';
  const down = (p: Pt): Pt => [p[0], p[1] + SLAB / k];
  const plateLocal = plate.corners.map(pt).join(' ');
  const inPlate = `translate(${-plate.ox} ${-plate.oy})`;
  const at = project(VIEW);
  // Unreached floors print grey, except the one in focus: that one is always in full ink.
  return (
      <g transform={`scale(${k})`} opacity={reached || on ? 1 : 0.35} data-reached={reached || undefined}>
        {/* Slab: the floor's thickness, its light and shaded sides in the map's floor dither. */}
        {sides.map(({ a, b, left }, i) => {
          const p = [a, b, down(b), down(a)].map(pt).join(' ');
          return (
            <g key={i} data-slab>
              <polygon points={p} fill="var(--bg)" />
              <polygon points={p} fill={left ? 'url(#map-ink-2)' : 'url(#map-ink-4)'} stroke={stroke} vectorEffect="non-scaling-stroke" />
            </g>
          );
        })}
        <polygon points={plateLocal} fill="var(--bg)" stroke={stroke} strokeWidth={on ? 1.5 : 1} vectorEffect="non-scaling-stroke" />
        <g transform={inPlate}>
          <g opacity={on ? 1 : 0.7}>
            <g clipPath="url(#plane-plate)">
              <FloorLines lines={plate.lines} at={at} />
            </g>
            <FloorZones walls={placed.map((p) => p.wall)} emphasis={NO_EMPHASIS} at={at} />
          </g>
          <g opacity={on ? 1 : 0.75}>
            {placed.map(({ wall, faces }) => (
              <g key={wall.id} data-wall={wall.id}>
                <IsoWall wall={wall} faces={faces} viewer={HOUSE} climbs={NO_CLIMBS} inTier={NO_TIER} tier="BASE" layer={undefined} mode="lift" />
              </g>
            ))}
          </g>
        </g>
      </g>
  );
});
