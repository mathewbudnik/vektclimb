// One wall in 3D, drawn as the climber map draws it (owner 2026-12-15: "replace that wall we have in Plastic with the wall
// we spent time developing in the main app"): dark sides, a lighter side and a darker one, its zone's colour on the top,
// its floor zone shaded as padded floor (`buildFaces` at a 45° turn), with each climb as a grade pill
// at its own spot on the wall's footprint, where Plastic's zone plan puts its dot (SpotPills); on the Arch, a climb on a
// rib sits up on the rib, its roof (spotOnWall). The picked climb's pill stays bright with the rest faded. A climb with
// no spot yet has no pill until it is placed. A tap on a face sets the spot at the foot of that face, on the side that
// was tapped; a tap on the floor sets it there. Turn buttons bring the far side of the wall round.
//
// It moves the way the gym maps do, on the same camera (map/useCamera, as setter/GymFloorMap's plan map uses it): one
// finger pans, two fingers pinch toward themselves and twist to turn it any amount, a flick glides, a double-tap on bare
// floor zooms in, and "Whole wall" brings back the fitted view. The drawing takes every touch on it (touch-none), so a
// drag no longer scrolls the page and a pinch no longer zooms it (owner 2026-12-17: "the maps for zones aren't
// interactive they make me swipe out of the app"). A pan or a pinch writes one transform on the drawing and a scale on
// each pill, with no render; a turn redraws the wall (one wall is a few dozen shapes) at most once a frame.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useReducedMotion } from 'motion/react';
import { GlassButton } from '../design/GlassButton';
import { RemixIcon } from '../design/remixIcons';
import { PILL_W, SpotPills, spotOnWall } from './GradeDots';
import { buildFaces, projector, tapOnParts, wallParts, type Part } from '@vekt/geometry';
import { accentFor, familyOfZone, plasticName, type GymSlug } from '@vekt/shared';
import { DEFAULT_ANGLE, SNAP, clampCamera, viewOf, type Camera } from '../map/camera';
import { MAP_FIRST_PAINT } from '../map/mapFirst';
import type { View } from '../map/model';
import { facesRight } from '../map/print';
import { useCamera } from '../map/useCamera';
import { PAINT_EDGE } from '../map/wallColours';
import { isThin } from '../map/zoneEdgeGeometry';
import { boxOf, fitWall, wallLimits } from './wallCamera';
import { seenAt, shrinkFor, type FaceSpot } from './zone/swipeView';
import { dragSpot } from './zone/dotDrag';
import { useDotDrag } from './zone/useDotDrag';

type Pt = [number, number];

/** A climb as the wall draws it: its spot (none yet, before it's placed), hold colours and grade label. */
type DrawnClimb = { id: string; pin: Pt | null; hex: string; hex2: string | null; label: string };

type Props = {
  polyline: Pt[];
  zone: Pt[] | null;
  pads: Pt[][];
  /** The wall's 3D pieces when it has them (the Arch); otherwise its outline stands up as one block. */
  parts?: Part[] | null;
  climbs: DrawnClimb[];
  /** The zone's colour on the wall's top, as on the map (`zoneAccent`); none, the top stays the plain lighter grey. */
  accent?: string | null;
  selectedId?: string;
  /** The climb whose dot stays bright, the rest faded (Plastic's Location view). Same as selectedId; this wins. */
  focusClimbId?: string | null;
  /** The turn it opens at; the climber map's opening turn for the gym, so the two match. */
  angle?: number;
  /** Called with the spot for a tap, in the gym-map frame. */
  onPick?: (pt: Pt) => void;
  /** Called when a dot is tapped (when there is no onPick). */
  onSelect?: (id: string) => void;
  /** Called when a dot is tapped (when there is no onPick). Same as onSelect; this wins. */
  onPickClimb?: (id: string) => void;
  /** The phone wall page's drawing, over its swipe row (zone/WallSwipe): the picked climb's pill grows and the rest keep their full colour, the climbs in `done` carry a check, each pill sits on its face (`spots`) and goes while that face is turned away, and there are no turn buttons: a new `angle` turns the wall, and so do two fingers. */
  swipe?: { done: ReadonlySet<string>; spots: FaceSpot[]; /** Select mode: the picked climbs, ringed in pink. */ picked?: ReadonlySet<string> };
  /** A shorter drawing, for inside a sheet. */
  compact?: boolean;
};

/** Wall height in plan units: the height the climber map stands every wall at (the worker's WALL_HEIGHT). */
export const WALL_HEIGHT = 40;

/** A grade pill's height on screen, in CSS pixels (its width is PILL_W times that): readable at phone width. */
const DOT_PX = 20;

/**
 * A strip this wide at the screen's left edge stays out of the drawing's gestures: a touch there scrolls the page as
 * before, and in Safari the edge swipe back still belongs to the browser (the web can't turn it off). Only where the
 * drawing reaches the edge (full-bleed on a phone).
 */
export const EDGE_PX = 20;

/** Kept clear at the foot of the full drawing for the turn buttons in its corner, px, so a pill never opens under them. */
const BUTTONS_PX = 60;

/** A panned or zoomed wall runs off the drawing's box: each edge fades out over this many px instead of slicing the
 *  wall with a straight line (the same fade as the chip rows, design/ChipRow.tsx). */
const EDGE_FADE_PX = 16;
const edgeFade = (to: 'bottom' | 'right') => {
  const mask = `linear-gradient(to ${to}, transparent, #000 ${EDGE_FADE_PX}px, #000 calc(100% - ${EDGE_FADE_PX}px), transparent)`;
  return { maskImage: mask, WebkitMaskImage: mask };
};
/** Top and bottom on the stage, the sides on the drawing inside it: two masks, one inside the other, fade all four edges. */
const FADE_Y = edgeFade('bottom');
const FADE_X = edgeFade('right');

const poly = (pts: Pt[]) => pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ');

const round1 = (n: number) => Math.round(n * 10) / 10 + 0;

const sameTurn = (a: number, b: number) => Math.abs(Math.sin((a - b) / 2)) < 1e-5;

/** A wall's zone colour on the map (wallTops.ts): its colour family's medium accent, or none for a wall with no family. */
export function zoneAccent(slug: string, wallName: string): string | null {
  const family = familyOfZone(slug as GymSlug, plasticName(wallName));
  return family ? accentFor(family, 'medium') : null;
}

/** Plastic's padded floor, as the climber map shades it: a cool slate over the dark page. */
const FLOOR_INK = '#8FA3BF';
const FLOOR_ALPHA = 0.16;
/** A thick top's (Pearl's) coloured band inside its outline, screen px. */
const RIM_PX = 3;

export function WallView3D({ polyline, zone, pads, parts, climbs, accent = null, selectedId: selectedProp, focusClimbId, angle = DEFAULT_ANGLE, onPick, onSelect: selectProp, onPickClimb, swipe, compact = false }: Props) {
  const selectedId = focusClimbId ?? selectedProp ?? undefined;
  const onSelect = onPickClimb ?? selectProp;
  const reduced = useReducedMotion() ?? false;
  const frame = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const world = useRef<SVGGElement>(null);
  // The drawing's size on screen. Before it is measured (and in tests), a phone's.
  const [screen, setScreen] = useState<[number, number]>([390, compact ? 260 : 420]);
  // How much of the screen's left edge strip the drawing covers (EDGE_PX), px.
  const [gutter, setGutter] = useState(0);
  // The phone wall page's drawing takes the height its page has left over the swipe row, so the row's button stays on the
  // screen on a small phone and while the "No connection" line shows.
  const [room, setRoom] = useState<number | null>(null);
  const roomy = !!swipe;
  useLayoutEffect(() => {
    const el = viewport.current;
    const page = el?.closest('main');
    if (!roomy || !el || !page) return setRoom(null);
    const measure = () => {
      const row = page.querySelector('[data-wall-swipe]');
      if (!row) return;
      const rest = row.getBoundingClientRect().bottom + ((row.nextElementSibling as HTMLElement | null)?.offsetHeight ?? 0) - page.getBoundingClientRect().top + page.scrollTop - el.getBoundingClientRect().height;
      setRoom(Math.round(Math.max(110, Math.min(400, page.clientHeight - rest))));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(page);
    for (const child of page.children) ro.observe(child);
    return () => ro.disconnect();
  }, [roomy]);
  // Measured before the first paint, so the wall doesn't flash at the wrong size.
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setScreen((s) => (s[0] === r.width && s[1] === r.height ? s : [r.width, r.height]));
      setGutter(Math.max(0, Math.min(EDGE_PX, EDGE_PX - r.left)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pieces = wallParts({ polyline, parts });
  const placedPins = climbs.flatMap((c) => (c.pin ? [c.pin] : []));
  /** The box round the wall at a turn: its faces, its zone and its climbs' spots, projected. */
  const boxAt = (a: number) => {
    const view = { angle: a };
    const proj = projector(view);
    return boxOf([...buildFaces(pieces, WALL_HEIGHT, view).flatMap((f) => f.pts), ...(swipe ? [] : [...(zone ?? []).map((p) => proj(p[0], p[1], 0)), ...placedPins.map((p) => proj(...spotOnWall(p, parts, WALL_HEIGHT)))])]);
  };
  const bottom = compact || swipe ? 0 : BUTTONS_PX;
  // The geometry, as a key: callers hand a new climbs array each render, and the camera must only re-fit when it changes.
  const shapeKey = JSON.stringify([polyline, zone, parts ?? null, placedPins]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the geometry
  const homeCam = useMemo(() => fitWall(boxAt(angle), angle, screen, bottom), [shapeKey, angle, screen, bottom]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the geometry
  const limitsAt = useMemo(() => {
    const kept = new Map<number, ReturnType<typeof wallLimits>>();
    return (a: number) => {
      const r = Math.round(a * 1000) / 1000;
      let hit = kept.get(r);
      if (!hit) {
        if (kept.size > 512) kept.clear();
        kept.set(r, (hit = wallLimits(boxAt(r), screen, bottom)));
      }
      return hit;
    };
  }, [shapeKey, screen, bottom]);

  /** The view and turn the SVG was last drawn at by React. Between draws `place` moves the drawing itself. */
  const [shown, setShown] = useState<{ view: View; angle: number }>(() => ({ view: viewOf(homeCam, screen), angle }));
  const drawn = useRef(shown);
  drawn.current = shown;
  /** The camera has left the fitted view: "Whole wall" shows. */
  const [away, setAway] = useState(false);
  const turnFrame = useRef(0);
  const homeRef = useRef(homeCam);
  homeRef.current = homeCam;
  const screenRef = useRef(screen);
  screenRef.current = screen;

  /** The pills, and the scale last written on them. */
  const sized = useRef<{ els: SVGGElement[]; ik: string }>({ els: [], ik: '1' });
  /** Put the drawing at view `v`: one transform, and the scale that keeps the pills the size they were drawn at. */
  const place = (v: View) => {
    const g = world.current;
    if (!g) return;
    g.setAttribute('transform', `translate(${v.x} ${v.y}) scale(${v.k})`);
    const ik = String(drawn.current.view.k / v.k);
    if (ik !== sized.current.ik) {
      sized.current.ik = ik;
      for (const el of sized.current.els) el.style.scale = ik;
    }
  };
  /** Draw the wall afresh at this camera (React): its turn, and the pills at their size on screen. */
  const commit = (c: Camera, v: View) => {
    cancelAnimationFrame(turnFrame.current);
    turnFrame.current = 0;
    const d = drawn.current;
    // A pan alone leaves the drawing as it is.
    if (d.view.k === v.k && d.angle === c.angle) return;
    drawn.current = { view: v, angle: c.angle };
    setShown(drawn.current);
  };
  const paint = (c: Camera, settled: boolean) => {
    const v = viewOf(c, screenRef.current);
    place(v);
    if (settled) {
      commit(c, v);
      const h = homeRef.current;
      const hv = viewOf(h, screenRef.current);
      setAway(!(sameTurn(c.angle, h.angle) && Math.abs(v.k / hv.k - 1) < 1e-3 && Math.abs(v.x - hv.x) < 0.5 && Math.abs(v.y - hv.y) < 0.5));
      return;
    }
    // Mid-turn: the wall is drawn again at the new angle, at most once a frame.
    if (!sameTurn(c.angle, drawn.current.angle) && !turnFrame.current) {
      turnFrame.current = requestAnimationFrame(() => {
        turnFrame.current = 0;
        const now = handle.get();
        commit(now, viewOf(now, screenRef.current));
      });
    }
  };
  useEffect(() => () => cancelAnimationFrame(turnFrame.current), []);

  const { handle, bind, dragged, turnStep } = useCamera({
    viewportRef: viewport,
    screen,
    limitsAt,
    paint,
    // A press on a pill is a tap for it (its own click answers), and in place mode every press is a tap that places the
    // climb; only bare floor elsewhere takes the double-tap zoom.
    wallOf: (el) => (onPick || el?.closest('[data-dot]') ? 'on' : null),
    onTap: () => {},
    enabled: true,
    reduced,
    home: angle,
  });
  const clamp = (c: Camera) => {
    const l = limitsAt(c.angle);
    return clampCamera(c, l.world, screen, { min: l.min, nearest: l.nearest });
  };

  // After every draw: each pill scales about its own centre, and the drawing sits at the camera (a pan made since the
  // last draw is kept).
  useLayoutEffect(() => {
    const els = [...(world.current?.querySelectorAll<SVGGElement>('[data-dot]') ?? [])];
    for (const el of els) {
      const at = el.querySelector('[data-pill]');
      const x = Number(at?.getAttribute('x')) + Number(at?.getAttribute('width') ?? 0) / 2;
      const y = Number(at?.getAttribute('y')) + Number(at?.getAttribute('height') ?? 0) / 2;
      el.style.transformOrigin = `${x}px ${y}px`;
    }
    sized.current = { els, ik: '' };
    place(viewOf(handle.get(), screenRef.current));
  });

  /** Back to the fitted view, the short way round. */
  const goHome = () => {
    const round = 2 * Math.PI * Math.round((handle.get().angle - homeCam.angle) / (2 * Math.PI));
    handle.tween({ ...homeCam, angle: homeCam.angle + round }, { duration: reduced ? 0 : 0.35, ease: 'power2.inOut' });
  };

  // The fitted view when the drawing changes size or a climb's spot moves the box; a wall the setter has moved keeps its
  // place. Another wall (the same page shown for the next wall or climb) always opens fitted.
  const awayRef = useRef(away);
  awayRef.current = away;
  const wallKey = JSON.stringify([polyline, parts ?? null, angle]);
  const lastWall = useRef(wallKey);
  const lastPiece = useRef(JSON.stringify([polyline, parts ?? null]));
  useLayoutEffect(() => {
    const other = lastWall.current !== wallKey;
    lastWall.current = wallKey;
    const pieceKey = JSON.stringify([polyline, parts ?? null]);
    const turned = other && lastPiece.current === pieceKey;
    lastPiece.current = pieceKey;
    if (swipe && turned) return void goHome();
    handle.set(awayRef.current && !other ? clamp(handle.get()) : homeCam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeCam]);

  // A climb swiped to that the setter has turned away from, or zoomed or moved past, brings the fitted view back, which shows it.
  useEffect(() => {
    const spot = swipe?.spots.find((s) => s.id === selectedId);
    if (!spot || !awayRef.current) return;
    const c = handle.get();
    const v = viewOf(c, screenRef.current);
    const [x, y] = projector({ angle: c.angle })(...spot.at).map((n, i) => n * v.k + (i ? v.y : v.x)) as Pt;
    const [w, h] = screenRef.current;
    if (!seenAt(spot, c.angle) || x < 30 || x > w - 30 || y < 30 || y > h - 30) goHome();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  // In a page that scrolls, a plain wheel over the drawing scrolls the page as it always did; a trackpad pinch (ctrlKey)
  // still zooms the wall and a sideways swipe still turns it (useCamera's own wheel rules).
  useEffect(() => {
    const el = frame.current;
    if (!el) return;
    const pass = (e: WheelEvent) => {
      if (!e.ctrlKey && Math.abs(e.deltaY) >= Math.abs(e.deltaX)) e.stopPropagation();
    };
    el.addEventListener('wheel', pass, { capture: true });
    return () => el.removeEventListener('wheel', pass, { capture: true });
  }, []);

  const view = { angle: shown.angle };
  const proj = projector(view);
  const faces = buildFaces(pieces, WALL_HEIGHT, view);
  const floor = (p: Pt): Pt => proj(p[0], p[1], 0);

  // Where a screen point lands on the wall: the same spot a tap gives, and on a plain wall kept on its line. Read through
  // the drawing's own transform, so it holds at any zoom, pan or turn.
  const planAt = (clientX: number, clientY: number): Pt | null => {
    const m = world.current?.getScreenCTM();
    if (!m) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
    const { pin } = tapOnParts(pieces, WALL_HEIGHT, view, [p.x, p.y]);
    return pin;
  };
  const spotAt = (clientX: number, clientY: number): Pt | null => {
    const pin = planAt(clientX, clientY);
    if (!pin) return null;
    const spot: Pt = [round1(pin[0]), round1(pin[1])];
    return parts?.length ? spot : dragSpot(polyline, [pin[0], pin[1]]);
  };
  const drag = useDotDrag({ spotAt, onDrop: (spot) => onPick?.(spot) });
  // The picked climb's dot can be dragged along the wall when the drawing takes a pick; it follows the finger until it is let go.
  const dragId = onPick ? selectedId : undefined;
  const placed = climbs.filter((c): c is DrawnClimb & { pin: Pt } => c.pin !== null).map((c) => (c.id === dragId && drag.spot ? { ...c, pin: drag.spot } : c));
  const grabbed = dragId ? placed.find((c) => c.id === dragId) : undefined;
  const items = [...faces].sort((a, b) => a.depth - b.depth);

  // Pills are sized in screen pixels, so they read the same however close the wall is.
  const full = DOT_PX / shown.view.k;
  const dot = swipe
    ? full *
      shrinkFor(
        swipe.spots.filter((s) => seenAt(s, shown.angle)).map((s) => proj(...s.at)),
        [full * PILL_W, full],
      )
    : full;

  const pick = (e: MouseEvent<SVGSVGElement>) => {
    if (!onPick || dragged()) return;
    const pin = planAt(e.clientX, e.clientY);
    if (pin) onPick([round1(pin[0]), round1(pin[1])]);
  };
  // A press on the picked climb's dot drags the dot, never the wall under it.
  const grab = (e: ReactPointerEvent<Element>) => {
    e.stopPropagation();
    drag.handle.onPointerDown(e);
  };

  const buttons = (
    <>
      {away && (
        <GlassButton data-control="whole-wall" className="size-11 text-fg" onClick={goHome} aria-label="Whole wall" title="Whole wall">
          <RemixIcon name="fit" className="size-[22px]" />
        </GlassButton>
      )}
      {/* A bigger angle turns the drawing clockwise (map/camera.ts: mapTurns are 45° steps clockwise). */}
      {!swipe && (
        <>
          <GlassButton className="size-11 text-fg" onClick={() => turnStep(-1)} aria-label="Turn the wall left" title="Turn left">
            <RemixIcon name="anticlockwise" className="size-[22px]" />
          </GlassButton>
          <GlassButton className="size-11 text-fg" onClick={() => turnStep(1)} aria-label="Turn the wall right" title="Turn right">
            <RemixIcon name="clockwise" className="size-[22px]" />
          </GlassButton>
        </>
      )}
    </>
  );

  return (
    <div ref={frame} className="relative">
      <div
        ref={viewport}
        data-wall-view
        style={room === null ? undefined : { height: room }}
        data-zoom={(shown.view.k / homeCam.k).toFixed(2)}
        className={`relative ${compact ? 'h-[32dvh] max-h-[300px]' : swipe ? 'h-[200px]' : 'h-[50dvh] max-h-[460px]'} w-full touch-none overflow-hidden bg-bg select-none`}
        onPointerDown={bind.onPointerDown}
        onPointerMove={bind.onPointerMove}
        onPointerUp={bind.onPointerUp}
        onPointerCancel={bind.onPointerCancel}
      >
        <div data-stage className="absolute inset-0" style={FADE_Y}>
          <svg
            className={`absolute inset-0 block size-full overflow-visible ${onPick ? 'cursor-crosshair' : ''}`}
            onClick={pick}
            onClickCapture={drag.handle.onClickCapture}
            role={onPick ? 'button' : 'img'}
            aria-label={onPick ? 'The wall in 3D: tap a face or the floor where the climb starts, or drag its dot along the wall' : 'The wall in 3D'}
            data-turn={Math.round((shown.angle - angle) / SNAP)}
            style={FADE_X}
          >
            <g ref={world} transform={`translate(${shown.view.x} ${shown.view.y}) scale(${shown.view.k})`}>
              {pads.map((p, i) => (
                <polygon key={i} points={poly(p.map(floor))} fill="var(--color-hair)" stroke="none" />
              ))}
              {zone && <polygon data-floor-zone points={poly(zone.map(floor))} fill={FLOOR_INK} fillOpacity={FLOOR_ALPHA} />}
              {items.map((face) => {
                const part = pieces[Number.parseInt(face.key.split('.')[0]!, 10)];
                // A thick top (Pearl, an island seen from above) keeps its grey with a coloured band inside its outline, as on the map.
                const thick = face.cap && !face.floor && part?.kind === 'block' && !isThin(part.poly);
                const fill = face.floor ? MAP_FIRST_PAINT.cap : face.cap ? (thick || !accent ? MAP_FIRST_PAINT.cap : accent) : MAP_FIRST_PAINT.base[facesRight(face) ? 0 : 1];
                const clip = `wv-cap-${face.key}`;
                return (
                  <g key={face.key} data-face={face.key}>
                    <polygon points={poly(face.pts)} fill={fill} stroke={face.cap && !thick && accent ? accent : PAINT_EDGE} strokeWidth={1} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
                    {thick && accent && (
                      <>
                        <clipPath id={clip}>
                          <polygon points={poly(face.pts)} />
                        </clipPath>
                        <polygon data-cap-rim points={poly(face.pts)} fill="none" stroke={accent} strokeWidth={2 * RIM_PX} vectorEffect="non-scaling-stroke" strokeLinejoin="miter" clipPath={`url(#${clip})`} />
                      </>
                    )}
                  </g>
                );
              })}
              <SpotPills
                dots={placed.flatMap((c) => {
                  const face = swipe?.spots.find((s) => s.id === c.id);
                  if (face && !seenAt(face, shown.angle)) return [];
                  const [x, y] = proj(...(face?.at ?? spotOnWall(c.pin, parts, WALL_HEIGHT)));
                  return [{ id: c.id, hex: c.hex, hex2: c.hex2, label: c.label, x, y }];
                })}
                size={dot}
                selectedId={selectedId}
                grow={!!swipe}
                done={swipe?.done}
                picked={swipe?.picked}
                onSelect={onPick || !onSelect ? undefined : (id) => !dragged() && onSelect(id)}
              />
              {grabbed && (
                <circle
                  data-dot-handle
                  cx={proj(...spotOnWall(grabbed.pin, parts, WALL_HEIGHT))[0]}
                  cy={proj(...spotOnWall(grabbed.pin, parts, WALL_HEIGHT))[1]}
                  r={dot * 1.1}
                  fill="transparent"
                  className="cursor-grab"
                  style={{ WebkitTouchCallout: 'none', userSelect: 'none' }}
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={grab}
                />
              )}
            </g>
          </svg>
        </div>
      </div>
      {/* The screen's left edge strip, over the drawing where it reaches the edge: a touch there is the page's, not the wall's. */}
      {gutter > 0 && <div data-edge-gutter aria-hidden="true" className="absolute top-0 left-0 hidden pointer-coarse:block" style={{ width: gutter, height: screen[1] }} />}
      {/* Round icon buttons in the drawing's corner, as the map's zoom buttons sit, instead of a row of text pills. In the
          shorter drawing (a climb's Location row) the wall reaches the corner, so they sit under it, clear of the pills;
          in the full one the wall opens fitted above them (BUTTONS_PX). */}
      <div data-glass-layer className={compact ? 'flex justify-end gap-2 px-4 pt-2' : 'absolute right-3 bottom-3 flex gap-2'}>{buttons}</div>
    </div>
  );
}
