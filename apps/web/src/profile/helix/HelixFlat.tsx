// Light SVG helix for phones (<1024 px): the same nav refs and ProjectionFrame seam as HelixCanvas,
// drawn with a 2D projection instead of three.js. Motion is one rAF loop writing attributes via refs,
// so React never re-renders per frame and no CSS or WAAPI animation runs.
import { useEffect, useLayoutEffect, useMemo, useRef, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { ProjectionFrame } from './HelixCanvas';
import { edgeArcPoints, frontFacingRung, inspectPanRatio, nodePosition, rungClosestToY, rungY, type Vec3 } from './geometry';
import {
  HELIX_EDGE,
  HELIX_INDIGO,
  PILLAR_COLOR,
  RUNG_COUNT,
  helixMetrics,
  nodeState,
  type HelixMastery,
  type StyleNode,
} from './model';
import { flatCamera, projectFrame, projectPoint, strandRuns, type FlatCamera, type FlatView, type StrandRun } from './projection2d';
import { DEFAULT_PITCH, startRung, type HelixNavControls } from './useHelixNav';

type Props = {
  mastery: HelixMastery;
  controls: HelixNavControls;
  reduced: boolean;
  onProject: (f: ProjectionFrame) => void;
  onRungFocus: (rung: number) => void;
  /** The overlay: inside the drawing, so a drag that starts on a label still turns the helix. */
  children?: ReactNode;
};

// Same feel as HelixCanvas (not exported there, and a value import would pull three.js into this chunk).
const TAP_SLOP_PX = 6;
const AUTO_SPIN_RAD_PER_SEC = 0.2;
const YAW_PER_PX = 0.0085;
const WHEEL_PAN_PER_DELTA = -0.004;
/** Pooled strand paths per layer; three strands split into front/back and lit/unlit runs need far fewer. */
const RUN_POOL = 24;
const POOL_SLOTS = Array.from({ length: RUN_POOL }, (_, i) => i);
/** Inspect and Node: strands outside the spotlit pillar, and links in Inspect, step back this far. */
const DIM_STRAND_OPACITY = 0.22;
const INSPECT_LINK_OPACITY = 0.16;
const NODE_LINK_OPACITY = 0.6;
const ORBIT_LINK_OPACITY = 0.4;

const angleDiff = (target: number, current: number): number =>
  Math.atan2(Math.sin(target - current), Math.cos(target - current));

type StrandStyle = { stroke: string; width: number; opacity: number };

const mix = (color: string, pct: number, into = 'var(--bg)') => `color-mix(in srgb, ${color} ${pct}%, ${into})`;

/** Lit strands are thick and full colour; unlit ones are thinner and a little paler. The back of the helix recedes. */
function strandStyle(run: StrandRun): StrandStyle {
  const color = PILLAR_COLOR[run.pillar];
  if (run.solid) return run.front ? { stroke: color, width: 10, opacity: 1 } : { stroke: mix(color, 70), width: 7, opacity: 1 };
  return run.front ? { stroke: mix(color, 82, 'var(--tile)'), width: 6, opacity: 1 } : { stroke: mix(color, 45), width: 4, opacity: 1 };
}

/** Eases yaw/pitch/panY toward their targets like HelixScene's useFrame. Returns true while a target is pending. */
function stepMotion(c: HelixNavControls, dt: number, reduced: boolean, dragging: boolean): boolean {
  const k = Math.min(1, dt * 8);
  if (c.targetYaw.current != null && !dragging) {
    const diff = angleDiff(c.targetYaw.current, c.yaw.current);
    if (reduced || Math.abs(diff) < 0.004) {
      c.yaw.current = c.targetYaw.current;
      c.targetYaw.current = null;
    } else {
      c.yaw.current += diff * k;
    }
  } else if (c.nav.depth === 'orbit' && !reduced && !dragging) {
    c.yaw.current += AUTO_SPIN_RAD_PER_SEC * dt;
  }

  if (c.targetPitch.current != null && !dragging) {
    const dp = c.targetPitch.current - c.pitch.current;
    if (reduced || Math.abs(dp) < 0.004) {
      c.pitch.current = c.targetPitch.current;
      c.targetPitch.current = null;
    } else {
      c.pitch.current += dp * k;
    }
  }

  if (c.targetPanY.current != null && !dragging) {
    const dy = c.targetPanY.current - c.panY.current;
    if (reduced || Math.abs(dy) < 0.005) {
      c.panY.current = c.targetPanY.current;
      c.targetPanY.current = null;
    } else {
      c.panY.current += dy * k;
    }
  }

  return c.targetYaw.current != null || c.targetPitch.current != null || c.targetPanY.current != null;
}

function NodeMark({ node, dayOne }: { node: StyleNode; dayOne: boolean }) {
  const state = nodeState(node);
  if (state === 'mastered') {
    return (
      <>
        <circle r={7.5} fill={HELIX_INDIGO} stroke="#fff" strokeWidth={1.5} />
        <path d="M-3.2 0.2 L-1 2.4 L3.2 -2" fill="none" stroke="#fff" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      </>
    );
  }
  if (state === 'progress') return <circle r={5.5} fill="#fff" stroke={HELIX_INDIGO} strokeWidth={2.5} />;
  // Day one: the three V0 styles are the way in, so they stand out from the rest.
  if (dayOne && node.rung === 0) return <circle r={8} fill={PILLAR_COLOR[node.pillar]} stroke={HELIX_EDGE} strokeWidth={2} />;
  return <circle r={3} style={{ fill: 'var(--tile)' }} stroke={HELIX_EDGE} strokeWidth={1.5} />;
}

type Gesture = { id: number; x: number; y: number; moved: number; yaw0: number; panY0: number; active: boolean; abandoned: boolean };

export function HelixFlat({ mastery, controls, reduced, onProject, onRungFocus, children }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const backRunEls = useRef<(SVGPathElement | null)[]>([]);
  const frontRunEls = useRef<(SVGPathElement | null)[]>([]);
  const frontGapEls = useRef<(SVGPathElement | null)[]>([]);
  const edgeEls = useRef<(SVGPathElement | null)[]>([]);
  const frontNodeEls = useRef(new Map<string, SVGGElement>());
  const camRef = useRef<FlatCamera | null>(null);
  const dragging = useRef(false);
  const gesture = useRef<Gesture | null>(null);
  /** True from the start of a drag until the next press: the click it ends with must not open a label. */
  const draggedRef = useRef(false);
  const requestDraw = useRef<() => void>(() => {});

  // Pitch dragged in 3D has no meaning here; ease back to the default so it cannot stick until Back.
  useLayoutEffect(() => {
    controls.targetPitch.current = DEFAULT_PITCH;
  }, [controls.targetPitch]);

  const { nav } = controls;
  const orbit = nav.depth === 'orbit';
  const metrics = useMemo(() => helixMetrics(mastery), [mastery]);
  const dayOne = metrics.totalSends === 0;
  const shownNodes = mastery.nodes;
  const litArcs = useMemo(() => {
    const byId = new Map(mastery.nodes.map((n) => [n.id, n]));
    const arcs: { id: string; a: string; b: string; pts: Vec3[] }[] = [];
    for (const e of mastery.edges) {
      const a = byId.get(e.a);
      const b = byId.get(e.b);
      if (!e.lit || !a || !b) continue;
      arcs.push({ id: e.id, a: e.a, b: e.b, pts: edgeArcPoints(nodePosition(a.pillar, a.rung), nodePosition(b.pillar, b.rung)) });
    }
    return arcs;
  }, [mastery]);
  const panBounds = useMemo(
    () => ({ min: rungY(0), max: rungY(RUNG_COUNT - 1) }),
    [],
  );
  const clampPan = (y: number) => Math.max(panBounds.min, Math.min(panBounds.max, y));

  // The rAF loop reads the newest props through this ref, so it never restarts on a render.
  const latest = useRef({ mastery, controls, reduced, onProject, onRungFocus, metrics, shownNodes, litArcs });
  useLayoutEffect(() => {
    latest.current = { mastery, controls, reduced, onProject, onRungFocus, metrics, shownNodes, litArcs };
  });

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    // Sized by the ResizeObserver's first callback: reading clientWidth here would force a layout of the whole
    // new screen inside the tap that opened it.
    const size = { w: 0, h: 0 };
    const frame: ProjectionFrame = { nodes: {}, frontRung: 0, width: 0, height: 0 };
    let raf = 0;
    let last: number | null = null;
    let onScreen = true;
    let lastRung = -1;

    const draw = (dt: number): boolean => {
      const L = latest.current;
      const c = L.controls;
      const pending = stepMotion(c, dt, L.reduced, dragging.current);
      if (size.w <= 0 || size.h <= 0) return pending;

      const view: FlatView = {
        yaw: c.yaw.current,
        pitch: c.pitch.current,
        panY: c.panY.current,
        depth: c.nav.depth,
        width: size.w,
        height: size.h,
        wireHeight: L.metrics.wireHeight,
        focusPillar: c.nav.focusPillar,
      };
      const cam = flatCamera(view);
      camRef.current = cam;

      // Not while easing to a picked grade: the grades passed on the way would replace the pick.
      if (c.nav.depth === 'inspect' && c.targetPanY.current == null) {
        const nearest = rungClosestToY(c.panY.current);
        if (nearest !== lastRung) {
          lastRung = nearest;
          L.onRungFocus(nearest);
        }
      }

      const { depth, focusPillar, nodeId } = c.nav;
      // Orbit packs ten grades into a short stage, so its strands are thinner.
      const thick = depth === 'orbit' ? 0.7 : 1;
      const spotlit = depth !== 'orbit' ? focusPillar : null;
      let back = 0;
      let front = 0;
      for (const run of strandRuns(view, cam, L.metrics.solidHeight)) {
        const i = run.front ? front++ : back++;
        const el = (run.front ? frontRunEls : backRunEls).current[i];
        if (!el) continue;
        const s = strandStyle(run);
        el.setAttribute('d', run.d);
        el.style.stroke = s.stroke;
        el.style.strokeWidth = String(s.width * thick);
        const dim = spotlit != null && run.pillar !== spotlit;
        el.style.opacity = String(dim ? DIM_STRAND_OPACITY : s.opacity);
        // Front strands carry an aubergine edge, as the faceted icons do, so the three read as woven and citron holds on periwinkle.
        if (run.front) {
          const gap = frontGapEls.current[i];
          gap?.setAttribute('d', dim ? '' : run.d);
          if (gap) gap.style.strokeWidth = String((s.width + 3.5) * thick);
        }
      }
      for (let i = back; i < RUN_POOL; i++) backRunEls.current[i]?.setAttribute('d', '');
      for (let i = front; i < RUN_POOL; i++) {
        frontRunEls.current[i]?.setAttribute('d', '');
        frontGapEls.current[i]?.setAttribute('d', '');
      }

      L.litArcs.forEach((arc, i) => {
        const el = edgeEls.current[i];
        if (!el) return;
        // Node depth draws only the selected style's links; Inspect keeps the rest quiet behind the labels.
        if (depth === 'node' && arc.a !== nodeId && arc.b !== nodeId) {
          el.setAttribute('d', '');
          return;
        }
        el.style.strokeOpacity = String(
          depth === 'orbit' ? ORBIT_LINK_OPACITY : depth === 'inspect' ? INSPECT_LINK_OPACITY : NODE_LINK_OPACITY,
        );
        let d = '';
        for (const pt of arc.pts) {
          const p = projectPoint(pt, view, cam);
          d += `${d ? ' L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        }
        el.setAttribute('d', d);
      });

      projectFrame(L.mastery, view, cam, frame);
      for (const n of L.shownNodes) {
        const slot = frame.nodes[n.id];
        const frontEl = frontNodeEls.current.get(n.id);
        if (!slot || !frontEl) continue;
        const isFront = slot.frontness > 0;
        const transform = `translate(${slot.x.toFixed(1)} ${slot.y.toFixed(1)})`;
        frontEl.setAttribute('transform', transform);
        frontEl.setAttribute('visibility', isFront ? 'visible' : 'hidden');
      }
      L.onProject(frame);
      return pending;
    };

    // Only the orbit auto-spin needs every frame; Inspect and Node redraw when a target, drag or wheel asks.
    const continuous = () =>
      latest.current.controls.nav.depth === 'orbit' && !latest.current.reduced && onScreen && document.visibilityState === 'visible';

    const tick = (now: number) => {
      raf = 0;
      const dt = last == null ? 1 / 60 : Math.min(0.05, (now - last) / 1000);
      last = now;
      const pending = draw(dt);
      if (continuous() || pending) {
        raf = requestAnimationFrame(tick);
      } else {
        last = null;
      }
    };

    const request = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    requestDraw.current = request;

    const resize = new ResizeObserver((entries) => {
      const box = entries[entries.length - 1]?.contentRect;
      if (!box) return;
      size.w = box.width;
      size.h = box.height;
      request();
    });
    resize.observe(root);

    const intersect =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver((entries) => {
            onScreen = entries[entries.length - 1]?.isIntersecting ?? onScreen;
            request();
          })
        : null;
    intersect?.observe(root);

    document.addEventListener('visibilitychange', request);
    request();

    return () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      intersect?.disconnect();
      document.removeEventListener('visibilitychange', request);
      requestDraw.current = () => {};
    };
  }, []);

  // Draw on demand after any nav, data or motion-preference change (also restarts the loop when it may run).
  useEffect(() => {
    requestDraw.current();
  }, [nav, mastery, reduced]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || nav.depth !== 'inspect') return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      controls.targetPanY.current = null;
      controls.panY.current = Math.max(panBounds.min, Math.min(panBounds.max, controls.panY.current + e.deltaY * WHEEL_PAN_PER_DELTA));
      requestDraw.current();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [nav.depth, controls.panY, controls.targetPanY, panBounds]);

  const endGesture = () => {
    gesture.current = null;
    dragging.current = false;
    requestDraw.current();
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary) return;
    // A new press always starts fresh: a mouse released outside the helix never sent its pointerup.
    dragging.current = false;
    draggedRef.current = false;
    gesture.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      moved: 0,
      yaw0: controls.yaw.current,
      panY0: controls.panY.current,
      active: false,
      abandoned: false,
    };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId || g.abandoned) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    g.moved = Math.max(g.moved, Math.hypot(dx, dy));
    const panning = nav.depth === 'inspect';
    const sy = camRef.current?.sy ?? 0;

    if (!g.active) {
      if (g.moved <= TAP_SLOP_PX) return;
      // A mostly vertical swipe in Orbit belongs to the page scroll: let it go, no rotation and no tap.
      if (nav.depth === 'orbit' && Math.abs(dy) > Math.abs(dx)) {
        g.abandoned = true;
        return;
      }
      g.active = true;
      draggedRef.current = true;
      dragging.current = true;
      controls.targetYaw.current = null;
      if (panning) controls.targetPanY.current = null;
      // Rebase so the helix continues from where it is now (auto-spin or easing ran since pointer down).
      g.yaw0 = controls.yaw.current - dx * YAW_PER_PX;
      g.panY0 = sy > 0 ? controls.panY.current - dy / (sy * inspectPanRatio) : controls.panY.current;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Pointer already gone: nothing to capture.
      }
    }

    controls.yaw.current = g.yaw0 + dx * YAW_PER_PX;
    if (panning && sy > 0) controls.panY.current = clampPan(g.panY0 + dy / (sy * inspectPanRatio));
    requestDraw.current();
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    const tap = !g.active && !g.abandoned && g.moved <= TAP_SLOP_PX;
    endGesture();
    if (!tap || nav.depth !== 'orbit' || (e.target as Element).closest('button, a')) return;
    controls.enterInspect({ rung: dayOne ? startRung(mastery) : frontFacingRung(controls.yaw.current) });
  };

  // Cancel (the browser took the touch for scrolling) and lost capture end the gesture without a tap.
  const handlePointerCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (gesture.current?.id === e.pointerId) endGesture();
  };

  const swallowDragClick = (e: ReactMouseEvent) => {
    if (!draggedRef.current) return;
    draggedRef.current = false;
    e.preventDefault();
    e.stopPropagation();
  };

  const nodeRef = (map: Map<string, SVGGElement>, id: string) => (el: SVGGElement | null) => {
    if (el) map.set(id, el);
    else map.delete(id);
  };

  return (
    <div
      ref={rootRef}
      data-helix-canvas
      data-helix-renderer="flat"
      onClickCapture={swallowDragClick}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handlePointerCancel}
      // Orbit keeps vertical page scroll over the helix; Inspect owns every gesture.
      style={{ touchAction: orbit ? 'pan-y' : 'none' }}
      className="relative h-full w-full select-none"
    >
      <svg className="block size-full" aria-hidden="true">
        <g>
          {POOL_SLOTS.map((i) => (
            <path
              key={i}
              ref={(el) => {
                backRunEls.current[i] = el;
              }}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </g>
        <g>
          {POOL_SLOTS.map((i) => (
            <path
              key={i}
              ref={(el) => {
                frontGapEls.current[i] = el;
              }}
              fill="none"
              stroke={HELIX_EDGE}
              strokeLinecap="round"
            />
          ))}
        </g>
        <g>
          {litArcs.map((arc, i) => (
            <path
              key={arc.id}
              ref={(el) => {
                edgeEls.current[i] = el;
              }}
              fill="none"
              stroke={HELIX_INDIGO}
              strokeWidth={1}
              strokeLinecap="round"
            />
          ))}
        </g>
        <g>
          {POOL_SLOTS.map((i) => (
            <path
              key={i}
              ref={(el) => {
                frontRunEls.current[i] = el;
              }}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </g>
        {orbit && (
          <g>
            {shownNodes.map((n) => (
              <g key={n.id} ref={nodeRef(frontNodeEls.current, n.id)} visibility="hidden">
                <NodeMark node={n} dayOne={dayOne} />
              </g>
            ))}
          </g>
        )}
      </svg>
      {children}
    </div>
  );
}
