import { divisionMeta, type GymClimb, type GymPayload, type LayerStateDTO } from '@vekt/shared';
import gsap from 'gsap';
import { useReducedMotion } from 'motion/react';
import { memo, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { springEase, SPRING_S } from '../design/spring';
import { FloorLines } from '../map/FloorLines';
import { FloorZones, type ZoneInk } from '../map/FloorZones';
import { floorOf, project, worldAt } from '../map/geometry';
import { MapPatterns } from '../map/GymMap';
import { IsoWall } from '../map/IsoWall';
import { type Pt, type TierName } from '../map/model';
import { COLOR, PrintPatterns, inkFor, type Viewer } from '../map/print';
import { placeWall } from '../map/viewWalls';
import { DivisionCrest } from './DivisionCrest';

/** The map turned a little off square, so each slab shows two sides and the stack reads in depth. */
const VIEW = { angle: Math.PI / 8 };
const SLAB = 14; // plane thickness, px: each division reads as a solid slab of the gym
const GAP = 0.27; // resting gap between planes, as a share of plate height
const FAN = 0.36; // extra gap opened above and below the focused plane
const FOCUS_SCALE = 1.16; // selected division grows cleanly in place (Duolingo style)
const REST_SCALE = 0.88; // unselected divisions shrink uniformly back into the stack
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

type Layout = { s: number; fs: number; colW: number; plateW: number; plateH: number; baseX: number; baseY: number; g: number; e: number };

function layoutFor({ w, h }: Size, plate: { width: number; height: number; rise: number }, n: number, longest: number): Layout {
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
  return {
    s,
    fs,
    colW,
    plateW,
    plateH,
    g,
    e,
    baseX: padL + (aw - plateW) / 2,
    baseY: (h - used) / 2 + rise * 1.08 + e + (n - 1) * g, // top of the bottom floor's plate at rest
  };
}

/** Where floor `t` (0 = the bottom) sits when `f` is focused: aligned column, symmetric scale from own center. */
function slotAt(L: Layout, t: number, f: number, collapsed = false) {
  const fan = collapsed ? 0 : t > f ? -L.e : t < f ? L.e : 0;
  return {
    x: L.baseX,
    y: L.baseY - t * (collapsed ? L.g * 0.25 : L.g) + fan,
    scale: collapsed ? 1 : t === f ? FOCUS_SCALE : REST_SCALE,
    transformOrigin: `${(L.plateW / 2).toFixed(1)}px ${(L.plateH / 2).toFixed(1)}px`,
  };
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
  /** Live layer ownership & contested state across tiers, shown on each slab's gym map. */
  layers?: Map<string, LayerStateDTO>;
  viewer?: Viewer;
};

export function Planes({ gym, floors, mine, maxFloor, focus, onFocus, layers, viewer = HOUSE }: Props) {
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
      if (!el) return;
      const reachedFloor = i <= maxFloor;
      gsap.set(el, {
        ...slotAt(L, i, f, collapsed),
        opacity: collapsed ? 1 : i === f ? 1 : reachedFloor ? 0.56 : 0.85,
        filter: collapsed ? 'saturate(1)' : i === f ? 'saturate(1)' : 'saturate(0.16)',
      });
    });
    const stop = () => void gsap.killTweensOf(els);
    const land = () => setInked(focus);
    if (reduced) {
      land();
      place(false);
      if (prev && prev.L === L && prev.focus !== focus) {
        gsap.fromTo(
          els,
          { opacity: 0.3 },
          {
            opacity: (idx: number) => (idx === f ? 1 : idx <= maxFloor ? 0.56 : 0.85),
            duration: 0.15,
            ease: 'none',
            overwrite: true,
          },
        );
      }
      return stop;
    }
    if (prev && prev.L !== L) {
      land();
      place(false);
      return stop;
    }
    if (!prev) place(true);
    setInked(focus);
    floors.forEach((_, i) => {
      const el = slots.current[i];
      if (!el) return;
      const reachedFloor = i <= maxFloor;
      gsap.to(el, {
        ...slotAt(L, i, f),
        opacity: i === f ? 1 : reachedFloor ? 0.56 : 0.85,
        filter: i === f ? 'saturate(1)' : 'saturate(0.16)',
        duration: SPRING_S,
        ease: springEase,
        delay: prev ? 0 : i * 0.04,
        overwrite: true,
        onComplete: i === focus ? land : undefined,
      });
    });
    return stop;
  }, [L, focus, reduced, ready, floors, n, maxFloor]);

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
  const geo = useMemo(() => ({ plate, sides, placed, k, colW: L.colW, fs: L.fs, g: L.g }), [plate, sides, placed, k, L.colW, L.fs, L.g]);

  return (
    <div ref={wrap} className="absolute inset-0 overflow-hidden" role="group" aria-label="The league floors, stacked">
      {/* Shared screens and the plate clip, mounted once; every plane's own SVG points at them. */}
      <svg width={0} height={0} className="absolute" aria-hidden="true">
        <PrintPatterns k={k} />
        <MapPatterns k={k} />
        <defs>
          {divisionMeta(8).gradient && (
            <linearGradient id="alphane-prism" x1="0" y1="0" x2="1" y2="1">
              {divisionMeta(8).gradient!.map((c, i) => (
                <stop key={c} offset={i / 2} stopColor={c} />
              ))}
            </linearGradient>
          )}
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
          style={{ pointerEvents: 'none', willChange: 'transform, opacity, filter', zIndex: i === focus ? 20 : i }}
        >
          <Plane floor={i} name={name} current={i === focus} on={i === inked} mine={i === mine} reached={i <= maxFloor} geo={geo} layers={layers} viewer={viewer} onFocus={onFocus} />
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
  g: number;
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
  layers?: Map<string, LayerStateDTO>;
  viewer: Viewer;
  onFocus: (floor: number) => void;
};

const NO_EMPHASIS = new Map<string, 'hover' | 'muted'>();
const EMPTY_LAYERS = new Map<string, LayerStateDTO>();
const tierForFloor = (floor: number): TierName => (floor <= 2 ? 'BASE' : floor <= 4 ? 'CORE' : floor <= 6 ? 'PRIME' : 'APEX');

/** One league floor: its crest & name on the spine, its tier-styled slab, gym floor, and walls. */
const Plane = memo(function Plane({ floor, name, current, on, mine, reached, geo, layers, viewer, onFocus }: PlaneProps) {
  const { plate, k, colW, fs, g } = geo;
  const meta = divisionMeta(floor);
  const crestSz = fs <= 13 ? 17 : 20;
  const stroke = on ? meta.accent : meta.rimDark;
  const leftY = plate.leftY * k;
  const hitH = Math.min(HIT, Math.max(8, Math.floor(g * 0.78)));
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
      <rect data-hit className="group-focus-visible:stroke-fg" strokeDasharray="3 3" x={-colW} y={leftY - 8 - hitH / 2} width={colW} height={hitH} fill="transparent" />
      {/* Dimension leader from the spine to the plane's left corner, prominent tier crest + floor name above it. */}
      <polyline points={`${spineX},${leftY} 0,${leftY}`} fill="none" stroke={stroke} strokeWidth={on ? 1.8 : 1} opacity={on || reached ? 1 : 0.72} />
      <line x1={spineX} y1={leftY - 6} x2={spineX} y2={leftY + 6} stroke={meta.accent} strokeWidth={on ? 2.4 : 1.4} />
      <g transform={`translate(${spineX + 5} ${leftY - 7 - crestSz})`}>
        <DivisionCrest floor={floor} size={crestSz} animated={false} locked={false} />
      </g>
      <text
        x={spineX + 10 + crestSz}
        y={leftY - 10}
        fontSize={fs}
        fontWeight={on ? 700 : 600}
        fill={on ? (meta.dark ? meta.accentText : 'var(--fg)') : meta.accentText}
        opacity={on || reached ? 1 : 0.78}
      >
        {name}
      </text>
      {mine && <rect x={spineX + 10 + crestSz} y={leftY - 6} width={Math.round(name.length * fs * 0.56)} height="2" fill={COLOR.c} />}
      <PlaneArt floor={floor} on={on} reached={reached} geo={geo} layers={layers} viewer={viewer} />
    </g>
  );
});

const NO_CLIMBS: GymClimb[] = [];
const NO_TIER = () => false;
const HOUSE: Viewer = { userId: null, crewUserIds: new Set() };

/**
 * The floor's drawing: every floor retains its signature Bronze->Alphane tier material at all times;
 * Spectre+ add rising particle & energy vector animations (zero CSS blur/drop-shadow).
 */
const PlaneArt = memo(function PlaneArt({ floor, on, reached, geo, layers = EMPTY_LAYERS, viewer }: Pick<PlaneProps, 'floor' | 'on' | 'reached' | 'geo' | 'layers' | 'viewer'>) {
  const reduced = useReducedMotion() ?? false;
  const { plate, sides, placed, k } = geo;
  const meta = divisionMeta(floor);
  const stroke = on ? meta.accent : meta.rimDark;
  const down = (p: Pt): Pt => [p[0], p[1] + SLAB / k];
  const plateLocal = plate.corners.map(pt).join(' ');
  const innerPoly = (() => {
    const cx = plate.corners.reduce((s, p) => s + p[0], 0) / 4;
    const cy = plate.corners.reduce((s, p) => s + p[1], 0) / 4;
    return plate.corners.map(([x, y]) => pt([cx + (x - cx) * 0.88, cy + (y - cy) * 0.88])).join(' ');
  })();
  const inPlate = `translate(${-plate.ox} ${-plate.oy})`;
  const at = project(VIEW);
  const corners = plate.corners;
  const topCorner = corners.reduce((a, b) => (b[1] < a[1] ? b : a));
  const rightCorner = corners.reduce((a, b) => (b[0] > a[0] ? b : a));
  const bottomCorner = corners.reduce((a, b) => (b[1] > a[1] ? b : a));
  const leftCorner = corners.reduce((a, b) => (b[0] < a[0] ? b : a));
  const finLen = 12 / k;
  const anim = !reduced;
  const edgeMidBottomRight: Pt = [(bottomCorner[0] + rightCorner[0]) / 2, (bottomCorner[1] + rightCorner[1]) / 2];
  const edgeMidBottomLeft: Pt = [(leftCorner[0] + bottomCorner[0]) / 2, (leftCorner[1] + bottomCorner[1]) / 2];
  const edgeMidTopRight: Pt = [(topCorner[0] + rightCorner[0]) / 2, (topCorner[1] + rightCorner[1]) / 2];

  return (
    <g transform={`scale(${k})`} opacity={reached || on ? 1 : 0.35} data-reached={reached || undefined}>
      {/* Slab sides: always dressed in the division's true material */}
      {sides.map(({ a, b, left }, i) => {
        const p = [a, b, down(b), down(a)].map(pt).join(' ');
        return (
          <g key={i} data-slab>
            <polygon points={p} fill={left ? meta.rimLight : meta.rimDark} />
            <polygon
              points={p}
              fill={left ? 'url(#map-ink-2)' : 'url(#map-ink-4)'}
              opacity={meta.dark ? 0.32 : 0.38}
              stroke={stroke}
              strokeWidth={on ? 1.8 : 1}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        );
      })}
      {/* Floor plate: tinted Warm Bronze -> Steel -> Sovereign Gold -> Cyan -> Obsidian / Jade / Crimson / Prism */}
      <polygon
        points={plateLocal}
        fill={meta.topFill}
        stroke={meta.gradient ? 'url(#alphane-prism)' : stroke}
        strokeWidth={on ? 2.4 : 1.3}
        vectorEffect="non-scaling-stroke"
      />

      {/* Platinum+ right/top/bottom corner brackets (kept right of leftCorner[0] so spine labels stay aligned) */}
      {floor >= 3 && (
        <g pointerEvents="none">
          <polygon
            points={`${pt([rightCorner[0] + finLen * 0.55, rightCorner[1]])} ${pt([rightCorner[0], rightCorner[1] - finLen * 0.35])} ${pt([rightCorner[0] - finLen * 0.25, rightCorner[1] + finLen * 0.2])}`}
            fill={meta.id === 'jade' ? '#DFB247' : meta.accent}
            opacity={on ? 0.96 : 0.72}
          />
          <polygon
            points={`${pt([topCorner[0], topCorner[1] - finLen * 0.45])} ${pt([topCorner[0] - finLen * 0.3, topCorner[1] + finLen * 0.15])} ${pt([topCorner[0] + finLen * 0.3, topCorner[1] + finLen * 0.15])}`}
            fill={meta.id === 'jade' ? '#DFB247' : meta.accent}
            opacity={on ? 0.96 : 0.72}
          />
        </g>
      )}

      {/* Spectre (5): dark obsidian-magenta inner trace + floating Riso Magenta ion sparks */}
      {floor === 5 && (
        <g pointerEvents="none">
          <polygon points={innerPoly} fill="none" stroke="#E82C8A" strokeWidth={on ? 1.6 : 1.1} vectorEffect="non-scaling-stroke" className={anim ? 'div-bolt-a' : undefined} />
          <g transform={`translate(${edgeMidTopRight[0]} ${edgeMidTopRight[1]}) scale(${1 / k})`}>
            <circle cx="0" cy="0" r={on ? 3.2 : 2.3} fill="#FF94CA" className={anim ? 'div-mote-a' : undefined} />
          </g>
          <g transform={`translate(${edgeMidBottomLeft[0]} ${edgeMidBottomLeft[1]}) scale(${1 / k})`}>
            <circle cx="0" cy="0" r={on ? 2.8 : 2} fill="#E82C8A" className={anim ? 'div-mote-b' : undefined} />
          </g>
        </g>
      )}

      {/* Jade (6): carved gold inner inlay + twinkling gold corner stars + rising emerald sparks */}
      {floor === 6 && (
        <g pointerEvents="none">
          <polygon points={innerPoly} fill="none" stroke="#DFB247" strokeWidth={on ? 1.8 : 1.1} vectorEffect="non-scaling-stroke" opacity={0.85} />
          <g transform={`translate(${topCorner[0]} ${topCorner[1]}) scale(${1 / k})`}>
            <path className={anim ? 'div-twinkle' : undefined} d="M0 -6 L1.8 -1.8 L6 0 L1.8 1.8 L0 6 L-1.8 1.8 L-6 0 L-1.8 -1.8 Z" fill="#FFE68C" />
          </g>
          <g transform={`translate(${bottomCorner[0]} ${bottomCorner[1]}) scale(${1 / k})`}>
            <path className={anim ? 'div-twinkle' : undefined} d="M0 -5 L1.5 -1.5 L5 0 L1.5 1.5 L0 5 L-1.5 1.5 L-5 0 L-1.5 -1.5 Z" fill="#70FFBA" />
          </g>
          <g transform={`translate(${edgeMidTopRight[0]} ${edgeMidTopRight[1]}) scale(${1 / k})`}>
            <circle cx="0" cy="0" r={on ? 3.2 : 2.4} fill="#70FFBA" className={anim ? 'div-mote-a' : undefined} />
          </g>
          <g transform={`translate(${edgeMidBottomRight[0]} ${edgeMidBottomRight[1]}) scale(${1 / k})`}>
            <circle cx="0" cy="0" r={on ? 3 : 2.2} fill="#FFE68C" className={anim ? 'div-mote-b' : undefined} />
          </g>
        </g>
      )}

      {/* Terranova (7): obsidian crimson corona outline + rising solar ember sparks */}
      {floor === 7 && (
        <g pointerEvents="none">
          <polygon points={innerPoly} fill="none" stroke="#FF6B3D" strokeWidth={on ? 2 : 1.2} vectorEffect="non-scaling-stroke" className={anim ? 'div-bolt-b' : undefined} />
          <g transform={`translate(${topCorner[0]} ${topCorner[1]}) scale(${1 / k})`}>
            <circle cx="0" cy="0" r={on ? 3.4 : 2.5} fill="#FFB866" className={anim ? 'div-mote-a' : undefined} />
          </g>
          <g transform={`translate(${edgeMidBottomRight[0]} ${edgeMidBottomRight[1]}) scale(${1 / k})`}>
            <circle cx="0" cy="0" r={on ? 3.2 : 2.4} fill="#FF4E2A" className={anim ? 'div-mote-b' : undefined} />
          </g>
          <g transform={`translate(${edgeMidTopRight[0]} ${edgeMidTopRight[1]}) scale(${1 / k})`}>
            <circle cx="0" cy="0" r={on ? 2.8 : 2.1} fill="#FFE0A3" className={anim ? 'div-mote-a' : undefined} />
          </g>
        </g>
      )}

      {/* Alphane (8): prominent prismatic (cyan / magenta / gold) jagged arcs + plasma sparks */}
      {floor === 8 && (
        <g pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <polyline points={plateLocal} stroke={meta.gradient![1]} strokeWidth={on ? 2.8 : 1.8} vectorEffect="non-scaling-stroke" />
          <polygon points={innerPoly} stroke={meta.gradient![0]} strokeWidth={on ? 1.3 : 0.9} opacity={on ? 0.85 : 0.55} vectorEffect="non-scaling-stroke" className={anim ? 'div-bolt-b' : undefined} />
          <path
            className={anim ? 'div-bolt-a' : undefined}
            d={`M ${leftCorner[0] + (bottomCorner[0] - leftCorner[0]) * 0.14} ${leftCorner[1] + (bottomCorner[1] - leftCorner[1]) * 0.14} l ${8 / k} ${-6 / k} l ${6 / k} ${9 / k} l ${10 / k} ${-6 / k} l ${6 / k} ${7 / k}`}
            stroke={meta.gradient![0]}
            strokeWidth={on ? 2.4 : 1.6}
            vectorEffect="non-scaling-stroke"
          />
          <path
            className={anim ? 'div-bolt-b' : undefined}
            d={`M ${bottomCorner[0] + (rightCorner[0] - bottomCorner[0]) * 0.35} ${bottomCorner[1] + (rightCorner[1] - bottomCorner[1]) * 0.35} l ${9 / k} ${-7 / k} l ${5 / k} ${8 / k} l ${9 / k} ${-6 / k}`}
            stroke={meta.gradient![2]}
            strokeWidth={on ? 2.4 : 1.6}
            vectorEffect="non-scaling-stroke"
          />
          <path
            className={anim ? 'div-bolt-a' : undefined}
            d={`M ${topCorner[0] + (rightCorner[0] - topCorner[0]) * 0.25} ${topCorner[1] + (rightCorner[1] - topCorner[1]) * 0.25} l ${7 / k} ${5 / k} l ${-4 / k} ${7 / k} l ${9 / k} ${4 / k}`}
            stroke={meta.gradient![0]}
            strokeWidth={on ? 2.1 : 1.4}
            vectorEffect="non-scaling-stroke"
          />
          <g transform={`translate(${edgeMidTopRight[0]} ${edgeMidTopRight[1]}) scale(${1 / k})`}>
            <circle cx="0" cy="0" r={on ? 3.5 : 2.5} fill={meta.gradient![2]} className={anim ? 'div-mote-a' : undefined} />
          </g>
          <g transform={`translate(${edgeMidBottomLeft[0]} ${edgeMidBottomLeft[1]}) scale(${1 / k})`}>
            <circle cx="0" cy="0" r={on ? 3.2 : 2.4} fill={meta.gradient![0]} className={anim ? 'div-mote-b' : undefined} />
          </g>
        </g>
      )}

      <g transform={inPlate}>
        {(() => {
          const tier = tierForFloor(floor);
          const layerFor = (wallId: string, regionId: string | null) =>
            layers.get(`${wallId}:${tier}`) ?? (regionId ? layers.get(`${regionId}:${tier}`) : undefined);
          const zoneInk = new Map<string, ZoneInk>();
          for (const { wall } of placed) {
            const l = layerFor(wall.id, wall.regionId);
            const { top } = inkFor(wall.setStatus === 'turf' ? l : undefined, viewer);
            if (top) zoneInk.set(wall.id, top);
          }
          return (
            <>
              <g opacity={meta.dark ? 0.58 : on ? 1 : 0.72}>
                <g clipPath="url(#plane-plate)">
                  <FloorLines lines={plate.lines} at={at} />
                </g>
                <FloorZones walls={placed.map((p) => p.wall)} emphasis={NO_EMPHASIS} zoneInk={zoneInk} at={at} />
              </g>
              <g opacity={on ? 1 : 0.85}>
                {placed.map(({ wall, faces }) => (
                  <g key={wall.id} data-wall={wall.id}>
                    <IsoWall wall={wall} faces={faces} viewer={viewer} climbs={NO_CLIMBS} inTier={NO_TIER} tier={tier} layer={layerFor(wall.id, wall.regionId)} mode="lift" />
                  </g>
                ))}
              </g>
            </>
          );
        })()}
      </g>
    </g>
  );
});
