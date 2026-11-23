import type { GymClimb, GymPayload, LayerStateDTO } from '@vekt/shared';
import gsap from 'gsap';
import { useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { DITHER_LEVELS, INKS, bayerPattern, type Ink } from '../design/patterns';
import { Payoff, type PayoffRun } from '../log/Payoff';
import { SPRING_S, springEase } from '../design/spring';
import { FloorLines } from './FloorLines';
import { FloorZones } from './FloorZones';
import { IsoWall } from './IsoWall';
import { GRID, MAP_VIEW, NARROW, SLAB, floorOf, iso, labelBounds, viewsFor, worldOf, type FloorBox } from './geometry';
import { PrintPatterns, type Viewer } from './print';
import { placeWall } from './viewWalls';
import { metricsFor, type PlacedLabel } from './labels';
import { StateGlyph } from './StateGlyph';
import { placeTags } from './tags';
import {
  climbsByWall,
  emphasisFor,
  planAt,
  tierOf,
  toScreen,
  zoomAt,
  type Box,
  type Pt,
  type TierName,
  type View,
} from './model';
import { freeRect, sheetRect } from './WallSheet';

type Props = {
  payload: GymPayload;
  layers: LayerStateDTO[];
  /** Per layer key: bumps when its holder flips. */
  flips?: Map<string, number>;
  tier: TierName;
  selectedWallId: string | null;
  onSelectWall: (id: string | null) => void;
  /** The LOG payoff playing on a wall, if any. */
  payoff?: PayoffRun | null;
  onPayoffDone?: () => void;
  /** Read-only TV mode: no gestures, no FIT control, fitted to its whole box. */
  tv?: boolean;
  /** Who is looking: decides cobalt (you, your crew) or vermilion (anyone else). */
  viewer?: Viewer;
};

const SIGNED_OUT: Viewer = { userId: null, crewUserIds: new Set() };
const TV_VIEWER: Viewer = { ...SIGNED_OUT, tv: true };

const LIFT_PX = -6;
const SHADOW: Pt = [4, 4];
const CELL = 2;

/** The wall an element belongs to: a wall itself, or the floor zone under it. */
const wallIdOf = (el: Element | null): string | null =>
  el?.closest('[data-wall-id]')?.getAttribute('data-wall-id') ?? el?.closest('[data-zone-of]')?.getAttribute('data-zone-of') ?? null;

const pts = (p: Pt[]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

const INK_VAR: Record<Ink, string> = {
  vermilion: 'var(--ink-vermilion)',
  cobalt: 'var(--ink-cobalt)',
  ink: 'var(--ink-ink)',
};


function Floor({ f }: { f: FloorBox }) {
  const grid: string[] = [];
  for (let x = f.x0 + GRID; x < f.x1; x += GRID) {
    const [a, b] = [iso(x, f.y0), iso(x, f.y1)];
    grid.push(`M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`);
  }
  for (let y = f.y0 + GRID; y < f.y1; y += GRID) {
    const [a, b] = [iso(f.x0, y), iso(f.x1, y)];
    grid.push(`M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`);
  }
  const T = iso(f.x0, f.y0);
  const R = iso(f.x1, f.y0);
  const B = iso(f.x1, f.y1);
  const L = iso(f.x0, f.y1);
  const down = (p: Pt): Pt => [p[0], p[1] + SLAB];
  const hair = { vectorEffect: 'non-scaling-stroke' as const, fill: 'none' };
  return (
    <g aria-hidden="true">
      <polygon points={pts([L, B, down(B), down(L)])} fill="url(#map-ink-2)" />
      <polygon points={pts([B, R, down(R), down(B)])} fill="url(#map-ink-4)" />
      <path d={grid.join('')} stroke="var(--grid)" strokeWidth={1} {...hair} />
      <polygon points={pts([T, R, B, L])} stroke="var(--hair-strong)" strokeWidth={1} {...hair} />
      <polyline points={pts([L, down(L), down(B), down(R), R])} stroke="var(--fg)" strokeWidth={1} {...hair} />
      <line x1={B[0]} y1={B[1]} x2={B[0]} y2={B[1] + SLAB} stroke="var(--fg)" strokeWidth={1} {...hair} />
    </g>
  );
}

const FRESH_PITCH = [14, 10, 7, 5];

function MapPatterns({ k }: { k: number }) {
  const t = `scale(${1 / k})`;
  return (
    <defs>
      {INKS.map((ink) =>
        DITHER_LEVELS.map((level) => (
          <pattern
            key={`${ink}-${level}`}
            id={`map-${ink}-${level}`}
            width={4 * CELL}
            height={4 * CELL}
            patternUnits="userSpaceOnUse"
            patternTransform={t}
          >
            {bayerPattern(level, 4).cells.map(([x, y]) => (
              <rect
                key={`${x}-${y}`}
                x={x * CELL}
                y={y * CELL}
                width={CELL}
                height={CELL}
                shapeRendering="crispEdges"
                style={{ fill: INK_VAR[ink] }}
              />
            ))}
          </pattern>
        )),
      )}
      {/* Fresh-set hatching: 45° rules, the setter's mark. */}
      <pattern id="map-hatch" width={6} height={6} patternUnits="userSpaceOnUse" patternTransform={`${t} rotate(45)`}>
        <rect width={1.5} height={6} style={{ fill: 'var(--fg)' }} />
      </pattern>
      {/* Fresh set: the rules close up as the break-in bar fills. */}
      {FRESH_PITCH.map((pitch, i) => (
        <pattern key={i} id={`map-hatch-fresh-${i}`} width={pitch} height={pitch} patternUnits="userSpaceOnUse" patternTransform={`${t} rotate(45)`}>
          <rect width={1.5} height={pitch} style={{ fill: 'var(--fg)' }} />
        </pattern>
      ))}
      {/* Stripped: sparse rules the other way. */}
      <pattern id="map-hatch-stripped" width={9} height={9} patternUnits="userSpaceOnUse" patternTransform={`${t} rotate(-45)`}>
        <rect width={1} height={9} style={{ fill: 'var(--fg)' }} />
      </pattern>
    </defs>
  );
}

const transformOf = (v: View) => `translate(${v.x} ${v.y}) scale(${v.k})`;

/**
 * The isometric SST floor. Layers, bottom to top: the drawing, a paper wash that drops
 * everything to 30 % ink while a wall is selected, the selected wall's hard shadow, the
 * selected wall lifted 6 px, and the callout labels. Gestures move the layers with a CSS
 * transform (compositor only) and commit to the SVG when they end.
 */
export function GymMap({ payload, layers, flips, tier, selectedWallId, onSelectWall, payoff = null, onPayoffDone, tv = false, viewer: viewerProp }: Props) {
  const viewer = viewerProp ?? (tv ? TV_VIEWER : SIGNED_OUT);
  const reduced = useReducedMotion() ?? false;
  const viewportRef = useRef<HTMLDivElement>(null);
  const stageA = useRef<HTMLDivElement>(null);
  const stageB = useRef<HTMLDivElement>(null);
  const dimRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<SVGSVGElement>(null);
  const liftRef = useRef<SVGSVGElement>(null);
  const readoutRef = useRef<HTMLSpanElement>(null);

  const [size, setSize] = useState<[number, number] | null>(null);
  /** The view the SVG is drawn at. `live` differs only mid-gesture. */
  const [committed, setCommitted] = useState<View | null>(null);
  const live = useRef<View | null>(null);
  const fitRef = useRef<View | null>(null);
  const tween = useRef<gsap.core.Tween | null>(null);

  const bands = payload.gym.config.tierBands;
  const floor = useMemo(() => floorOf(payload), [payload]);
  const byWall = useMemo(() => climbsByWall(payload.climbs), [payload]);
  // The walls at the map's view: faces from buildFaces, pins, anchors and boxes re-projected to match.
  const placed = useMemo(() => payload.walls.map((w) => placeWall(w, MAP_VIEW)), [payload]);
  const allWalls = useMemo(() => placed.map((p) => p.wall), [placed]);
  const facesOf = useMemo(() => new Map(placed.map((p) => [p.wall.id, p.faces])), [placed]);
  const walls = useMemo(() => [...allWalls].sort((a, b) => a.prism.depth - b.prism.depth), [allWalls]);
  const layerOf = useMemo(() => {
    const m = new Map<string, LayerStateDTO>();
    for (const l of layers) if (l.tier === tier) m.set(l.unit, l);
    return m;
  }, [layers, tier]);
  const inTier = useCallback((c: GymClimb) => tierOf(c.gradeNumeric, bands) === tier, [bands, tier]);
  const layerFor = (wallId: string, regionId: string | null) =>
    layerOf.get(wallId) ?? (regionId ? layerOf.get(regionId) : undefined);

  const world = useMemo<Box>(() => worldOf(allWalls), [allWalls]);

  // ----- view plumbing -----

  const paintReadout = useCallback(
    (v: View) => {
      const el = readoutRef.current;
      if (!el || !size) return;
      const [px, py] = planAt([(size[0] / 2 - v.x) / v.k, (size[1] / 2 - v.y) / v.k]);
      const n = (x: number) => String(Math.max(0, Math.round(x))).padStart(4, '0');
      el.textContent = `X ${n(px)}  Y ${n(py)}  // 1:${v.k.toFixed(2)}`;
    },
    [size],
  );

  /** Move the stages to `v` with a CSS transform relative to what is drawn. */
  const preview = useCallback(
    (v: View) => {
      live.current = v;
      const c = committed;
      if (!c) return;
      const s = v.k / c.k;
      const t = `translate(${v.x - s * c.x}px, ${v.y - s * c.y}px) scale(${s})`;
      for (const st of [stageA.current, stageB.current]) if (st) st.style.transform = t;
      paintReadout(v);
    },
    [committed, paintReadout],
  );

  const commit = useCallback(() => {
    const v = live.current;
    if (!v) return;
    for (const st of [stageA.current, stageB.current]) if (st) st.style.transform = '';
    setCommitted({ ...v });
  }, []);

  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const r = e!.contentRect;
      setSize([r.width, r.height]);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Fit the whole floor whenever the viewport size changes.
  useLayoutEffect(() => {
    if (!size) return;
    const { fit, open: v } = viewsFor(world, size, tv);
    fitRef.current = fit;
    live.current = v;
    for (const st of [stageA.current, stageB.current]) if (st) st.style.transform = '';
    setCommitted(v);
  }, [size, world, tv]);

  useEffect(() => {
    if (committed) paintReadout(committed);
  }, [committed, paintReadout]);

  /** Zoom range: a little past the whole floor out, 8× in. */
  const zoomLimits = () => {
    const fit = fitRef.current?.k ?? 1;
    return [fit * 0.8, fit * 8] as const;
  };

  const animateTo = useCallback(
    (to: View) => {
      tween.current?.kill();
      const from = { ...(live.current ?? to) };
      if (reduced) {
        preview(to);
        commit();
        return;
      }
      tween.current = gsap.to(from, {
        ...to,
        duration: SPRING_S,
        ease: springEase,
        onUpdate: () => preview({ ...from }),
        onComplete: commit,
      });
    },
    [reduced, preview, commit],
  );

  // ----- gestures: pan, pinch, wheel, tap -----

  const gesture = useRef({
    pointers: new Map<number, Pt>(),
    moved: false,
    start: [0, 0] as Pt,
    downWall: null as string | null,
    pinch: null as { d: number; mid: Pt } | null,
  });

  const local = (e: { clientX: number; clientY: number }): Pt => {
    const r = viewportRef.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (tween.current?.isActive()) {
      tween.current.kill();
      commit();
    }
    g.pointers.set(e.pointerId, local(e));
    if (g.pointers.size === 1) {
      g.moved = false;
      g.start = local(e);
      g.downWall = wallIdOf(e.target as Element);
    }
    if (g.pointers.size === 2) {
      const [a, b] = [...g.pointers.values()] as [Pt, Pt];
      g.pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] };
      g.moved = true;
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const g = gesture.current;
    const prev = g.pointers.get(e.pointerId);
    if (!prev || !live.current) return;
    const p = local(e);
    if (g.pointers.size === 1) {
      // Under a 6 px slop a press is still a tap; past it, the drag takes the whole distance.
      if (!g.moved) {
        if (Math.hypot(p[0] - g.start[0], p[1] - g.start[1]) < 6) return;
        g.moved = true;
        viewportRef.current?.setPointerCapture(e.pointerId);
      }
      g.pointers.set(e.pointerId, p);
      const dx = p[0] - prev[0];
      const dy = p[1] - prev[1];
      preview({ ...live.current, x: live.current.x + dx, y: live.current.y + dy });
    } else if (g.pointers.size === 2 && g.pinch) {
      g.pointers.set(e.pointerId, p);
      const [a, b] = [...g.pointers.values()] as [Pt, Pt];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const [min, max] = zoomLimits();
      const z = zoomAt(live.current, g.pinch.mid, d / g.pinch.d, min, max);
      preview({ ...z, x: z.x + mid[0] - g.pinch.mid[0], y: z.y + mid[1] - g.pinch.mid[1] });
      g.pinch = { d, mid };
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g.pointers.has(e.pointerId)) return;
    g.pointers.delete(e.pointerId);
    if (g.pointers.size === 1) g.pinch = null;
    if (g.pointers.size > 0) return;
    if (g.moved) commit();
    else if (e.type === 'pointerup') onSelectWall(g.downWall);
  };

  // The wheel listener registers once (it must be non-passive, so it can't be a React prop);
  // it reaches the current handlers through a ref. Its settle timer survives re-renders,
  // so a render mid-zoom can't cancel the commit.
  const handlers = useRef({ preview, commit, zoomLimits });
  handlers.current = { preview, commit, zoomLimits };
  const wheelIdle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || tv) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (!live.current) return;
      tween.current?.kill();
      const h = handlers.current;
      const [min, max] = h.zoomLimits();
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
      const r = el.getBoundingClientRect();
      h.preview(zoomAt(live.current, [e.clientX - r.left, e.clientY - r.top], factor, min, max));
      clearTimeout(wheelIdle.current);
      wheelIdle.current = setTimeout(() => handlers.current.commit(), 140);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      clearTimeout(wheelIdle.current);
    };
  }, [tv]);

  // Nothing pans after unmount (the selection effect below cleans up its own tweens).
  useEffect(() => () => void tween.current?.kill(), []);

  // ----- selection: lift, shadow, wash -----

  const [liftId, setLiftId] = useState<string | null>(selectedWallId);
  useEffect(() => {
    if (selectedWallId) setLiftId(selectedWallId);
  }, [selectedWallId]);

  useEffect(() => {
    const lift = liftRef.current;
    const shadow = shadowRef.current;
    const dim = dimRef.current;
    if (!lift || !shadow || !dim) return;
    const on = selectedWallId !== null;
    gsap.killTweensOf([lift, shadow, dim]);

    if (reduced) {
      // No transforms: the lifted copy and its shadow cross-fade in place.
      gsap.set([lift, shadow], { clearProps: 'transform' });
      const fade = gsap.to([lift, shadow, dim], {
        opacity: (i: number) => (on ? (i === 2 ? 0.7 : 1) : 0),
        duration: 0.15,
        ease: 'none',
        onComplete: () => !on && setLiftId(null),
      });
      return () => {
        fade.kill();
        gsap.killTweensOf([lift, shadow, dim]);
      };
    }

    performance.mark('wall-lift-start');
    const tl = gsap.timeline({
      onComplete: () => {
        performance.measure('wall-lift', 'wall-lift-start');
        if (!on) setLiftId(null);
      },
    });
    if (on) {
      tl.fromTo(lift, { y: 0, opacity: 1 }, { y: LIFT_PX, duration: SPRING_S, ease: springEase }, 0)
        .fromTo(shadow, { x: 0, y: 0, opacity: 0 }, { x: SHADOW[0], y: LIFT_PX + SHADOW[1], opacity: 1, duration: SPRING_S, ease: springEase }, 0)
        .to(dim, { opacity: 0.7, duration: 0.18, ease: 'power1.out' }, 0);
    } else {
      tl.to([lift, shadow], { y: 0, x: 0, duration: 0.16, ease: 'power2.in' }, 0)
        .to([lift, shadow], { opacity: 0, duration: 0.08 }, 0.12)
        .to(dim, { opacity: 0, duration: 0.2, ease: 'power1.in' }, 0);
    }
    return () => {
      tl.kill();
      gsap.killTweensOf([lift, shadow, dim]);
    };
  }, [selectedWallId, reduced]);

  // Bring the selected wall into the part of the map the sheet leaves visible.
  useEffect(() => {
    if (!selectedWallId || !size || !live.current) return;
    const wall = allWalls.find((w) => w.id === selectedWallId);
    if (!wall) return;
    const v = live.current;
    const free = freeRect(size);
    const [bx0, by0, bx1, by1] = wall.iso.bbox;
    const c = toScreen(v, [(bx0 + bx1) / 2, (by0 + by1) / 2]);
    const inset = 0.18;
    const fw = free[2] - free[0];
    const fh = free[3] - free[1];
    const inside =
      c[0] > free[0] + fw * inset && c[0] < free[2] - fw * inset && c[1] > free[1] + fh * inset && c[1] < free[3] - fh * inset;
    if (inside) return;
    const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
    const target: Pt = [
      clamp(c[0], free[0] + fw * 0.3, free[2] - fw * 0.3),
      clamp(c[1], free[1] + fh * 0.3, free[3] - fh * 0.3),
    ];
    animateTo({ ...v, x: v.x + target[0] - c[0], y: v.y + target[1] - c[1] });
    // Only on selection change; later pans are the player's.
  }, [selectedWallId]);

  // ----- labels (screen space, laid out at the committed view) -----

  const labels = useMemo<PlacedLabel[]>(() => {
    if (!committed || !size) return [];
    return placeTags({
      walls,
      layerFor,
      tier,
      view: committed,
      bounds: labelBounds(size, tv),
      tv,
      selectedId: selectedWallId,
      avoid: selectedWallId ? [sheetRect(size)] : [],
      busy: (id) => (byWall.get(id) ?? []).filter(inTier).length,
    });
    // layerFor reads layerOf, so listing layerOf covers it.
  }, [committed, size, walls, tier, selectedWallId, byWall, inTier, layerOf, tv]);

  // Pointer devices also get the full readout on hover (never on touch, never on the TV).
  const [hoverId, setHoverId] = useState<string | null>(null);
  const emphasis = useMemo(
    () => emphasisFor(tv ? null : hoverId, selectedWallId, allWalls.map((w) => w.id)),
    [tv, hoverId, selectedWallId, allWalls],
  );
  const hover = useMemo(() => {
    if (!hoverId || hoverId === selectedWallId || tv || !committed) return null;
    const w = allWalls.find((x) => x.id === hoverId);
    if (!w) return null;
    const tag = labels.find((l) => l.id === hoverId);
    return { text: w.name, at: tag ? tag.box : null, anchor: toScreen(committed, w.iso.labelAnchor) };
  }, [hoverId, selectedWallId, tv, allWalls, labels, committed, tier, layerOf]);

  const liftWall = liftId ? allWalls.find((w) => w.id === liftId) : undefined;
  const payoffWall = payoff ? allWalls.find((w) => w.id === payoff.wallId) : undefined;
  const k = committed?.k ?? 1;
  const worldStyle = { ['--ik' as string]: String(1 / k) };

  return (
    <div
      ref={viewportRef}
      data-map-viewport
      className="map-viewport relative h-full w-full touch-none overflow-hidden select-none"
      onPointerOver={tv ? undefined : (e) => setHoverId(e.pointerType === 'mouse' ? wallIdOf(e.target as Element) : null)}
      onPointerLeave={tv ? undefined : () => setHoverId(null)}
      onPointerDown={tv ? undefined : onPointerDown}
      onPointerMove={tv ? undefined : onPointerMove}
      onPointerUp={tv ? undefined : onPointerUp}
      onPointerCancel={tv ? undefined : onPointerUp}
      onKeyDown={(e) => {
        const id = wallIdOf(e.target as Element);
        if (id && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onSelectWall(id);
        }
      }}
    >
      {committed && (
        <>
          <div ref={stageA} data-stage className="absolute inset-0 origin-top-left will-change-transform">
            <svg data-layer="base" className="absolute inset-0 size-full overflow-visible" style={worldStyle}>
              <MapPatterns k={k} />
              <PrintPatterns k={k} />
              <g transform={transformOf(committed)}>
                <Floor f={floor} />
                <FloorLines lines={payload.gym.floorLines} />
                <FloorZones walls={walls} emphasis={emphasis} />
                {walls.map((w) => (
                  <IsoWall
                    key={w.id}
                    wall={w}
                    faces={facesOf.get(w.id) ?? []}
                    viewer={viewer}
                    climbs={byWall.get(w.id) ?? []}
                    inTier={inTier}
                    tier={tier}
                    layer={layerFor(w.id, w.regionId)}
                    mode="base"
                    emphasis={emphasis.get(w.id)}
                    flipSeq={flips?.get(layerFor(w.id, w.regionId)?.key ?? '') ?? 0}
                  />
                ))}
              </g>
            </svg>
          </div>
          <div ref={dimRef} aria-hidden="true" className="pointer-events-none absolute inset-0 bg-bg opacity-0" />
          <div ref={stageB} data-stage className="pointer-events-none absolute inset-0 origin-top-left will-change-transform">
            <svg ref={shadowRef} aria-hidden="true" className="absolute inset-0 size-full overflow-visible opacity-0" style={worldStyle}>
              <g transform={transformOf(committed)}>
                {liftWall && (
                  <IsoWall wall={liftWall} faces={facesOf.get(liftWall.id) ?? []} viewer={viewer} climbs={[]} inTier={inTier} tier={tier} layer={undefined} mode="shadow" />
                )}
              </g>
            </svg>
            <svg
              ref={liftRef}
              data-layer="lift"
              data-wall={liftId ?? ''}
              aria-hidden="true"
              className="absolute inset-0 size-full overflow-visible opacity-0 will-change-transform"
              style={worldStyle}
            >
              <g transform={transformOf(committed)}>
                {liftWall && (
                  <IsoWall
                    wall={liftWall}
                    faces={facesOf.get(liftWall.id) ?? []}
                    viewer={viewer}
                    climbs={byWall.get(liftWall.id) ?? []}
                    inTier={inTier}
                    tier={tier}
                    layer={layerFor(liftWall.id, liftWall.regionId)}
                    mode="lift"
                  />
                )}
              </g>
            </svg>
            <Callouts labels={labels} selected={selectedWallId} tv={tv} hover={hover} bounds={size ? labelBounds(size, tv) : undefined} />
            {payoffWall && payoff && (
              <Payoff
                key={payoff.id}
                run={payoff}
                wall={payoffWall}
                view={committed}
                lift={reduced ? 0 : LIFT_PX}
                reduced={reduced}
                onDone={() => onPayoffDone?.()}
              />
            )}
          </div>
        </>
      )}
      {!tv && <div className="pointer-events-none absolute inset-x-0 bottom-0 flex h-10 items-center justify-between px-4 lg:px-8">
        <span ref={readoutRef} data-readout className="vekt-mono text-[11px] tracking-[0.06em] whitespace-pre text-fg-muted" />
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => fitRef.current && animateTo(fitRef.current)}
          className="vekt-mono vekt-press pointer-events-auto -mr-3 h-11 px-3 text-[11px] tracking-[0.06em] text-fg hover:underline"
        >
          FIT
        </button>
      </div>}
    </div>
  );
}

type Hover = { text: string; at: Box | null; anchor: Pt } | null;

/** Short tags with a state glyph. The full readout shows only for the selected wall, and on hover. */
function Callouts({ labels, selected, tv, hover, bounds }: { labels: PlacedLabel[]; selected: string | null; tv: boolean; hover: Hover; bounds?: Box }) {
  const m = metricsFor(tv);
  const row = (l: PlacedLabel) => {
    const midY = (l.box[1] + l.box[3]) / 2;
    return { gx: l.box[0] + m.pad, tx: l.box[0] + m.pad + (l.glyph ? m.glyph + m.pad : 0), ty: midY + m.fontSize * 0.36, gy: midY - m.glyph / 2 };
  };
  return (
    <svg aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
      {labels.map((l) => {
        const active = l.mode === 'focus';
        const dim = selected !== null && !active;
        const r = row(l);
        const midY = (l.box[1] + l.box[3]) / 2;
        return (
          <g
            key={`${l.id}:${l.mode}`}
            data-wall-id={l.id}
            data-label={l.mode}
            data-glyph={l.glyph ?? 'none'}
            opacity={dim ? 0.3 : 1}
            className={tv ? undefined : 'pointer-events-auto cursor-pointer'}
            pointerEvents={tv ? 'none' : undefined}
            style={{ transition: 'opacity var(--fade-ms) linear' }}
          >
            {/* Invisible touch target, at least 44 px square around the tag. */}
            <rect
              x={Math.min(l.box[0], (l.box[0] + l.box[2]) / 2 - 22)}
              y={midY - 22}
              width={Math.max(l.box[2] - l.box[0], 44)}
              height={44}
              fill="transparent"
            />
            {l.leader && <polyline points={pts(l.leader)} fill="none" stroke="var(--fg)" strokeWidth={0.75} />}
            {l.leader && <circle cx={l.anchor[0]} cy={l.anchor[1]} r={1.5} fill="var(--fg)" />}
            {/* Knockout: the tag sits on paper, never on top of a wall's dither. */}
            <rect x={l.box[0]} y={l.box[1]} width={l.box[2] - l.box[0]} height={l.box[3] - l.box[1]} fill={active ? 'var(--fg)' : 'var(--bg)'} />
            {l.glyph && <StateGlyph kind={l.glyph} x={r.gx} y={r.gy} size={m.glyph} inverse={active} />}
            <text
              x={r.tx}
              y={r.ty}
              className="vekt-mono"
              fontSize={m.fontSize}
              letterSpacing="0.02em"
              fill={active ? 'var(--bg)' : 'var(--fg)'}
              fontWeight={active ? 500 : 400}
            >
              {l.text}
            </text>
          </g>
        );
      })}
      {hover && bounds && <HoverReadout hover={hover} bounds={bounds} m={m} />}
    </svg>
  );
}

function HoverReadout({ hover, bounds, m }: { hover: NonNullable<Hover>; bounds: Box; m: ReturnType<typeof metricsFor> }) {
  const w = hover.text.length * 7.5;
  const cx = hover.at ? (hover.at[0] + hover.at[2]) / 2 : hover.anchor[0];
  const top = hover.at ? hover.at[1] : hover.anchor[1];
  const x = Math.min(bounds[2] - w, Math.max(bounds[0], cx - w / 2));
  const y = Math.max(bounds[1] + 14, top - 8);
  return (
    <text
      data-label="hover"
      x={x}
      y={y}
      pointerEvents="none"
      fontSize={m.fontSize + 2}
      fontWeight={500}
      fill="var(--fg)"
      stroke="var(--bg)"
      strokeWidth={3}
      paintOrder="stroke"
    >
      {hover.text}
    </text>
  );
}
