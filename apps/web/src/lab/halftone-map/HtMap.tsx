// Lab prototype (throwaway, 2026-12-14): a copy of lab/world/WorldMap.tsx with two changes for the halftone takes:
// the walls can be painted one neutral paint (`paint`), and the overlay is handed each wall's faces so a canvas can
// screen them or cut the floor dots away under them.
// Original header: the real 3D gym map with an open overlay and an open camera.
// The walls, floor, camera gestures and turn-in-place writes are the app's own (IsoWall, FloorLayer, useCamera,
// placeWall, turnDom). What is copied from map/GymMap.tsx is only the view plumbing GymMap keeps to itself: the size
// observer, paint / draw / moveStages, the smallest zoom, the camera limits and frame(). GymMap could not be mounted
// as it is: it hands out no camera, has no overlay slot, and only its own grade chips can be held.
import type { GymPayload, GymSlug, GymWall } from '@vekt/shared';
import { wallParts } from '@vekt/geometry';
import { useReducedMotion } from 'motion/react';
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { SPRING_S, springEase } from '../../design/spring';
import { FloorLayer, MapPatterns, transformOf } from '../../map/GymMap';
import { IsoWall } from '../../map/IsoWall';
import { SNAP, cameraOf, clampCamera, fitTo, hold, openingAngle, viewOf, type Camera } from '../../map/camera';
import { floorOf, project, viewsFor, worldAt } from '../../map/geometry';
import { climbsByWall, type Box, type Pt, type View } from '../../map/model';
import { paintOrder } from '../../map/paintOrder';
import { indexWalls, restoreOrder, writeTurn, type TurnIndex } from '../../map/turnDom';
import { IDLE_DRAW_MS, STAGE_REST, stageTransform, useCamera } from '../../map/useCamera';
import { placeWall } from '../../map/viewWalls';
import { wallPaint, type WallPaint } from '../../map/wallColours';
import type { Face } from '@vekt/geometry';
import { zoneShapes } from '../../map/zoneOutlines';

/** What the overlay draws from: the settled view, the walls placed at its angle, and whether the camera is moving. */
export type WorldScene = {
  view: View;
  angle: number;
  /** The angle the gym opens at. */
  homeAngle: number;
  size: [number, number];
  /** The zoom at which the whole gym fits. */
  minK: number;
  /** Walls with pins, label anchors and boxes projected at `angle` (map px before the view's translate and scale). */
  walls: GymWall[];
  /** Every wall's faces at `angle` (same px as `walls`), in paint order, hidden faces left out. */
  faces: { wall: GymWall; faces: Face[] }[];
  turning: boolean;
};

export type WorldApi = {
  /** Glide to the whole gym at its opening angle. */
  home(): void;
  /** Glide to these walls, fitted into `rect` (screen px), and never further out than scale `atLeast`: a long wall runs off the sides instead. */
  toWalls(list: GymWall[], rect: Box, atLeast?: number): void;
  /** Glide so plan point `plan` sits at screen point `at`, at `k` times the whole-gym zoom. */
  toPlan(plan: Pt, at: Pt, zoom: number): void;
};

type HoldOpts = NonNullable<Parameters<typeof useCamera>[0]['hold']>;

const HALF_DEGREES = 360 / Math.PI;
const PAD = 24;
const GLIDE = { duration: 0.45, ease: springEase } as const;
const NO_EMPHASIS = new Map<string, 'hover' | 'muted'>();
const NO_VIEWER = { userId: null, crewUserIds: new Set<string>() };

export function HtMap({
  payload,
  places,
  holdOpts,
  tapTarget,
  onTap,
  onMoving,
  api,
  paint: onePaint,
  paintOf,
  fill = false,
  bare = false,
  crop = 1,
  children,
}: {
  /** The home view this much closer than "every wall on screen", about the middle of the screen: the gym runs a little past the sides. */
  crop?: number;
  /** Open at the eighth turn of the gym that fills the screen best (a tall phone takes the gym on its long side). */
  fill?: boolean;
  /** No floor at all (no outline, no zone pads): the walls stand on the page. */
  bare?: boolean;
  /** One paint for every wall (the halftone takes keep the walls quiet); the gym's own colours when left out. */
  paint?: WallPaint;
  /** Round 5: a paint per wall, over `paint` (zone tones); `paint` where it gives none. */
  paintOf?: (wallId: string) => WallPaint | undefined;
  payload: GymPayload;
  /** Plan points off the walls the camera must be able to reach. */
  places: Pt[];
  holdOpts: HoldOpts;
  tapTarget: (el: Element | null) => string | null;
  onTap: (id: string | null) => void;
  /** The camera began to move (true) or settled (false). `away`: it settled somewhere other than the whole-gym view. */
  onMoving: (moving: boolean, away: boolean) => void;
  api: Ref<WorldApi>;
  /** Drawn over the walls in the layer that follows the camera. */
  children: (scene: WorldScene) => ReactNode;
}) {
  const reduced = useReducedMotion() ?? false;
  const viewportRef = useRef<HTMLDivElement>(null);
  const stageA = useRef<HTMLDivElement>(null);
  const stageB = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number] | null>(null);
  const [committed, setCommitted] = useState<View | null>(null);
  const [baseView, setBaseView] = useState<View | null>(null);
  const opening = openingAngle(payload.gym.slug);
  const home = useMemo(() => {
    if (!fill || !size) return opening;
    const turns = Array.from({ length: 24 }, (_, i) => opening + (i * SNAP) / 3);
    return turns.reduce(
      (best, a) => (viewsFor(worldAt(payload.walls, { angle: a }), size, false).fit.k > viewsFor(worldAt(payload.walls, { angle: best }), size, false).fit.k + 1e-6 ? a : best),
      opening,
    );
  }, [fill, size, opening, payload]);
  const [angle, setAngle] = useState(opening);
  const homeRef = useRef(home);
  homeRef.current = home;
  const [turning, setTurning] = useState(false);
  const drawn = useRef<{ view: View; angle: number } | null>(null);

  const floor = useMemo(() => floorOf(payload), [payload]);
  const byWall = useMemo(() => climbsByWall(payload.climbs), [payload]);
  const placed = useMemo(() => payload.walls.map((w) => placeWall(w, { angle }, { all: true })), [payload, angle]);
  const allWalls = useMemo(() => placed.map((p) => p.wall), [placed]);
  const facesOf = useMemo(() => new Map(placed.map((p) => [p.wall.id, p.faces])), [placed]);
  const paints = useMemo(() => new Map(payload.walls.map((w) => [w.id, paintOf?.(w.id) ?? onePaint ?? wallPaint(payload.gym.slug as GymSlug, w.name)])), [payload, onePaint, paintOf]);
  const walls = useMemo(() => paintOrder(allWalls, { angle }), [allWalls, angle]);
  const faceList = useMemo(
    () =>
      walls.map((w) => ({
        wall: w,
        faces: (facesOf.get(w.id) ?? []).filter((f) => !f.hidden),
      })),
    [walls, facesOf],
  );
  const zones = useMemo(() => zoneShapes(payload.walls, payload.gym.pads), [payload]);

  // ----- view plumbing (copied from GymMap) -----

  const pending = useRef<{
    view: View;
    angle: number;
    settled: boolean;
  } | null>(null);
  const raf = useRef(0);
  const floorLive = useRef<((a: number | null) => void) | null>(null);
  const turnDom = useRef<{
    ix: TurnIndex | null;
    cam: Camera | null;
    raf: number;
  } | null>(null);
  const moving = useRef(false);
  const onMovingRef = useRef(onMoving);
  onMovingRef.current = onMoving;
  const minKRef = useRef(0);
  const setMoving = (m: boolean, view?: View, at?: number) => {
    // Every settle reports (a reduced-motion glide settles without ever moving); a move reports once.
    if (m && moving.current) return;
    moving.current = m;
    onMovingRef.current(m, !m && view !== undefined && minKRef.current > 0 && (view.k > minKRef.current * 1.06 || Math.abs((at ?? homeRef.current) - homeRef.current) > 1e-3));
  };

  const draw = useCallback(() => {
    raf.current = 0;
    const p = pending.current;
    pending.current = null;
    if (!p) return;
    const before = drawn.current;
    drawn.current = { view: p.view, angle: p.angle };
    const keepBase = p.settled && before !== null && before.angle === p.angle;
    const set = () => {
      setCommitted(p.view);
      setBaseView((b) => (keepBase && b !== null && b.k === p.view.k ? b : p.view));
      if (p.settled) setAngle(p.angle);
      setTurning(!p.settled);
    };
    if (p.settled) {
      if (viewportRef.current) viewportRef.current.dataset.scaling = '';
      floorLive.current?.(null);
      set();
      setMoving(false, p.view, p.angle);
    } else flushSync(set);
  }, []);

  const baseRef = useRef<View | null>(null);
  baseRef.current = baseView;
  const moveStages = useCallback((v: View) => {
    const d = drawn.current;
    if (!d) return;
    if (stageA.current) stageA.current.style.transform = stageTransform(v, baseRef.current ?? d.view);
    if (stageB.current) stageB.current.style.transform = stageTransform(v, d.view);
    // A picture scaled mid-glide goes soft: the overlay can fade its dots while the zoom is changing (see .htm CSS).
    if (viewportRef.current) viewportRef.current.dataset.scaling = Math.abs(v.k - d.view.k) > 1e-4 ? '1' : '';
  }, []);

  const turnFrame = useCallback(() => {
    const t = turnDom.current;
    if (!t?.cam) return;
    t.raf = 0;
    const c = t.cam;
    t.ix ??= indexWalls(viewportRef.current!);
    if (t.ix)
      writeTurn(
        t.ix,
        payload.walls.map((w) => placeWall(w, { angle: c.angle }, { all: true })),
        { angle: c.angle },
      );
    floorLive.current?.(c.angle);
  }, [payload]);

  const endTurn = (final?: Camera) => {
    const t = turnDom.current;
    if (!t) return;
    cancelAnimationFrame(t.raf);
    turnDom.current = null;
    if (!t.ix) return;
    t.ix.flat = false;
    if (final)
      writeTurn(
        t.ix,
        payload.walls.map((w) => placeWall(w, { angle: final.angle }, { all: true })),
        { angle: final.angle },
        false,
      );
    restoreOrder(t.ix);
  };

  const idleDraw = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const paint = useCallback(
    (c: Camera, settled: boolean, idle = false) => {
      if (!size) return;
      const v = viewOf(c, size);
      const d = drawn.current;
      clearTimeout(idleDraw.current);
      if (!settled) setMoving(true);
      if (settled && idle && !turnDom.current && d && Math.abs(c.angle - d.angle) < 1e-5 && v.k !== d.view.k) {
        moveStages(v);
        idleDraw.current = setTimeout(() => {
          pending.current = { view: v, angle: c.angle, settled: true };
          cancelAnimationFrame(raf.current);
          draw();
        }, IDLE_DRAW_MS);
        return;
      }
      if (settled) {
        endTurn(c);
        pending.current = { view: v, angle: c.angle, settled };
        cancelAnimationFrame(raf.current);
        draw();
        return;
      }
      const t = turnDom.current;
      if (t) {
        moveStages(v);
        t.cam = c;
        if (!t.raf) t.raf = requestAnimationFrame(turnFrame);
      } else if (d && Math.abs(c.angle - d.angle) < 1e-5) {
        moveStages(v);
      } else {
        pending.current = { view: v, angle: c.angle, settled };
        draw();
        turnDom.current = {
          ix: null,
          cam: c,
          raf: requestAnimationFrame(turnFrame),
        };
      }
    },
    [size, payload, draw, moveStages, turnFrame],
  );
  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current);
      clearTimeout(idleDraw.current);
      endTurn();
    },
    [],
  );

  useLayoutEffect(() => {
    if (stageA.current) stageA.current.style.transform = committed && baseView ? stageTransform(committed, baseView) : STAGE_REST;
    if (stageB.current) stageB.current.style.transform = STAGE_REST;
  }, [committed, baseView]);

  const minK = useMemo(() => {
    if (!size) return 0;
    return Math.min(...Array.from({ length: 24 }, (_, i) => viewsFor(worldAt(payload.walls, { angle: (i * SNAP) / 3 }), size, false).fit.k));
  }, [payload, size]);
  // "Away" is measured from the view the gym opens at, which at some angles sits a little above the smallest zoom.
  minKRef.current = size ? viewsFor(worldAt(payload.walls, { angle: home }), size, false).fit.k * (size[1] > size[0] ? crop : 1) : 0;
  const homeView = (v: View, sz: [number, number]): View => {
    // Only a tall screen needs it: on a wide one the whole gym already fills the width.
    if (crop === 1 || sz[1] <= sz[0]) return v;
    // Zoom about a point right of centre: at Silver Street the busiest wall (Comp) runs down the right-hand side.
    const [cx, cy] = [sz[0] * 0.64, sz[1] * 0.52];
    return { k: v.k * crop, x: cx - (cx - v.x) * crop, y: cy - (cy - v.y) * crop };
  };

  // The world box per angle, widened to hold the places on the floor: the camera can centre on any of them.
  const limitsAt = useMemo(() => {
    const worlds = new Map<number, Box>();
    return (at: number) => {
      const a = Math.round(at * HALF_DEGREES) / HALF_DEGREES;
      let world = worlds.get(a);
      if (!world) {
        if (worlds.size > 1024) worlds.clear();
        const w = worldAt(payload.walls, { angle: a });
        const proj = project({ angle: a });
        const pts = places.map(([x, y]) => proj(x, y));
        world = [Math.min(w[0], ...pts.map((p) => p[0])), Math.min(w[1], ...pts.map((p) => p[1])), Math.max(w[2], ...pts.map((p) => p[0])), Math.max(w[3], ...pts.map((p) => p[1]))];
        worlds.set(a, world);
      }
      return { world, min: minK };
    };
  }, [payload, minK, places]);

  const { handle, bind } = useCamera({
    viewportRef,
    screen: size,
    limitsAt,
    paint,
    wallOf: tapTarget,
    hold: holdOpts,
    onTap,
    enabled: true,
    reduced,
    home,
  });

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

  useLayoutEffect(() => {
    if (!size) return;
    const a = drawn.current?.angle ?? home;
    handle.set(cameraOf(homeView(viewsFor(worldAt(payload.walls, { angle: a }), size, false).open, size), a, size));
  }, [size, payload, handle]);

  useImperativeHandle(
    api,
    () => ({
      home() {
        if (!size) return;
        handle.tween(cameraOf(homeView(viewsFor(worldAt(payload.walls, { angle: home }), size, false).fit, size), home, size), { duration: SPRING_S * 1.5, ease: springEase });
      },
      toWalls(list, rect, atLeast = 0) {
        if (!size) return;
        // frame() from GymMap: the walls' floor outline fitted into the rect, with room for their height.
        const plan = list.flatMap((w) => wallParts(w).flatMap((p): Pt[] => (p.kind === 'block' ? p.poly : p.line)));
        if (plan.length === 0) return;
        const [x0, y0, x1, y1] = rect;
        const [fw, fh] = [x1 - x0, y1 - y0];
        const a = handle.get().angle;
        const proj = project({ angle: a });
        const xs = plan.map(([x, y]) => proj(x, y)[0]);
        const ys = plan.map(([x, y]) => proj(x, y)[1]);
        const [pw, ph] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
        const height = Math.max(...list.map((w) => w.prism.height));
        const fit = {
          ...fitTo(plan, { angle: a }, [fw, fh], PAD),
          k: Math.max(atLeast, Math.min((fw - 2 * PAD) / Math.max(pw, 1e-6), (fh - 2 * PAD) / Math.max(ph + height, 1e-6))),
        };
        const mid: Pt = [(x0 + x1) / 2, (y0 + y1) / 2 + (height * fit.k) / 2];
        const { world, min } = limitsAt(a);
        handle.tween(clampCamera(hold(size, [fit.cx, fit.cy], mid, fit.k, a), world, size, { min }), GLIDE);
      },
      toPlan(plan, at, zoom) {
        if (!size) return;
        const a = handle.get().angle;
        const { world, min } = limitsAt(a);
        handle.tween(
          clampCamera(hold(size, plan, at, min * zoom, a), world, size, {
            min,
          }),
          GLIDE,
        );
      },
    }),
    [size, payload, handle, limitsAt, home],
  );

  const k = committed?.k ?? 1;
  const worldStyle = { ['--ik' as string]: String(1 / k) };

  return (
    <div
      ref={viewportRef}
      data-map-viewport
      className="map-viewport relative h-full w-full touch-none overflow-hidden select-none"
      data-angle={Math.round(((((angle * 180) / Math.PI) % 360) + 360) % 360)}
      tabIndex={0}
      onPointerDown={bind.onPointerDown}
      onPointerMove={bind.onPointerMove}
      onPointerUp={bind.onPointerUp}
      onPointerCancel={bind.onPointerCancel}
      onKeyDown={bind.onKeyDown}
      // A hold can start anywhere here, so the browser's own long-press menu stays out of it.
      onContextMenu={(e) => e.preventDefault()}
      style={{ WebkitTouchCallout: 'none' }}
    >
      {committed && size && (
        <>
          <div ref={stageA} data-stage className="absolute inset-0 origin-top-left will-change-transform">
            <svg data-layer="base" className="absolute inset-0 size-full overflow-visible" style={worldStyle}>
              <MapPatterns k={k} />
              <g transform={transformOf(baseView ?? committed)}>
                {!bare && <FloorLayer
                  floor={floor}
                  lines={payload.gym.floorLines}
                  walls={walls}
                  emphasis={NO_EMPHASIS}
                  dimmed={false}
                  areaDim={false}
                  k={k}
                  blank
                  angle={angle}
                  liveRef={floorLive}
                  zones={zones}
                  plain
                />}
                <g data-walls>
                  {walls.map((w) => (
                    <IsoWall
                      key={w.id}
                      wall={w}
                      faces={facesOf.get(w.id) ?? []}
                      viewer={NO_VIEWER}
                      climbs={byWall.get(w.id) ?? []}
                      layer={undefined}
                      mode="base"
                      view="individual"
                      flat
                      paint={paints.get(w.id)}
                    />
                  ))}
                </g>
              </g>
            </svg>
          </div>
          <div ref={stageB} data-stage className="pointer-events-none absolute inset-0 origin-top-left will-change-transform">
            {children({
              view: committed,
              angle,
              homeAngle: home,
              size,
              minK,
              walls: allWalls,
              faces: faceList,
              turning,
            })}
          </div>
        </>
      )}
    </div>
  );
}
