// The whole gym in 3D. With the map-first switch on (map/mapFirst.ts) it is the climber map's own renderer in the look the
// owner approved (map/GymMap.tsx with bare, one flat paint, the zone colour on each wall's top, filled and cropped to
// the phone, quiet), with the setter's own layer over it: each wall labelled with its name, the date its set went up
// and how old that set is, picked walls marked, and the picked wall's climbs as grade pills at their spots. With the
// switch off it is the plan map below, as before.
//
// The plan map: Plastic's traced floor, every wall stood up, turned the way Plastic's plan is drawn so each wall sits
// where setters know it, and each wall labelled as Plastic labels a zone: its name, the date its set went up, and how
// old that set is. No climbs show until a wall is picked; then each of that wall's climbs is a grade dot at its own
// spot, as on Plastic's map: the spot on the floor plan, so close climbs overlap just as they do there. It opens, and
// comes back when a picked wall is cleared, with the whole gym and its labels inside the map area (gymFit).
//
// It moves the way the climber map does, on the same camera (map/useCamera): drag to pan, pinch to zoom toward the
// fingers, twist to turn it any amount, flick to glide; a mouse drags, scrolls to zoom and Shift-drags to turn. None of
// that renders: a pan or a pinch writes one transform on the drawing (and a scale on each name and dot, so they hold
// their size on screen), a turn writes the new corner points straight into the SVG once a frame, and React redraws only
// when the map comes to rest, to place the names afresh.
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useQuery } from '@tanstack/react-query';
import { buildFaces, projector, wallParts, type Face } from '@vekt/geometry';
import type { GymPayload, GymSlug, LayerStateDTO, SetterColor, SetterFloor } from '@vekt/shared';
import { GlassButton } from '../design/GlassButton';
import { RemixIcon } from '../design/remixIcons';
import { fetchGym, noRetryIfMissing } from '../gym/fetchGym';
import { DEFAULT_ANGLE, SNAP, cameraOf, clampCamera, viewOf, type Camera } from '../map/camera';
import { GymMap, type MapApi, type MapOverlay } from '../map/GymMap';
import { liveAttrs } from '../map/liveOverlay';
import type { PlacedWall } from '../map/viewWalls';
import { MAP_FIRST_CROP, MAP_FIRST_PAINT, mapFirstOn } from '../map/mapFirst';
import { toScreen, type Box as WorldBox, type View } from '../map/model';
import { IDLE_DRAW_MS, useCamera } from '../map/useCamera';
import { PAINT_EDGE, faceShapes, shapePoints, wallPaint } from '../map/wallColours';
import { PILL_W, SpotPills, spotOnWall, type SpotDot } from './GradeDots';
import { FIT_MARGIN, inset, openingView, placeLabels, shortName, viewOfBox, type Box, type Label, type Placed, type Pt } from './gymFit';

type Wall = SetterFloor['walls'][number];

type Props = {
  floor: SetterFloor;
  /** The gym: its walls are painted like the real ones, as on the climber map. Without it they are plain. */
  slug?: string;
  colors: Map<string, SetterColor>;
  /** A climb's grade as the map writes it (V3, 5.10a). */
  label: (wallId: string, grade: number | null) => string;
  /**
   * The climber map's opening turn. Not used: the setter map always opens on Plastic's plan (PLASTIC_ANGLE), so walls
   * sit where setters know them. Kept so today's callers still compile; drop it from them when they are next touched.
   */
  angle?: number;
  /** A wall's name as the setter app writes it. */
  nameOf: (name: string) => string;
  /** Called with a wall's id when it is tapped. */
  onWall: (id: string) => void;
  /** Walls drawn as picked (the accent). */
  picked?: ReadonlySet<string>;
  /** The wall that's picked: it is tinted and its climbs show as grade dots at their spots. No wall, no dots. */
  selectedWallId?: string | null;
  /** The climb that stands out among the picked wall's dots (the rest fade). */
  selectedClimbId?: string | null;
  /** Called when one of the picked wall's dots is tapped. */
  onClimb?: (id: string) => void;
  /** Show the picked wall's grade dots; off, only walls and names. */
  chips?: boolean;
  /** Colours a wall's age line, as Plastic does (amber, red), when the caller knows the wall's rotation. */
  ageToneOf?: (wallId: string, ageDays: number) => AgeTone;
  /** Today, for the age lines (tests pin it). */
  now?: number;
  /** Who is setting a wall ("You, Juliana"): shown under its name in place of the date and age. Null keeps the date. */
  whoOf?: (wallId: string) => string | null;
  /** The walls the map is about (a setting day's): only they are named, and each is outlined. Default: every wall named. */
  focus?: ReadonlySet<string>;
  className?: string;
  /** Always the map-first map, whatever the switch says (the map board is built on it). */
  mapFirst?: boolean;
  /**
   * The map board (map-first only): a tag drawn beside a lit wall's name (the initials of who sets there), with its width
   * in characters so names keep clear of each other. With it, names show alone (no date or age lines), and a tap on a
   * name reaches `onWall` as `name:<id>`, apart from a tap on the wall itself. `line` is a plain fact shown under the name
   * when there is room, in place of the date line.
   */
  nameTag?: (wallId: string) => { node: ReactNode; chars: number; line?: string } | null;
  /** The map board's own layer over the map (its spots), and the boxes on screen the names keep clear of. */
  layer?: (o: MapOverlay, walls: Stood[]) => { node: ReactNode; taken: Box[] };
  /** A tap on the bare map, off every wall and name. */
  onBare?: () => void;
  /** How dark the screen over the walls the map is not about (map-first only; default LIT_SCREEN). */
  dim?: number;
  /** Where `focus` is framed, as px kept clear at the left, top, right and bottom (default: the middle of the map, with room round it). */
  focusInset?: [number, number, number, number];
  /** Where a picked wall is framed, the same way (default: the whole map, less a small margin). */
  wallInset?: [number, number, number, number];
  /**
   * The map board: the part of the picked wall to frame when it is picked (plan points along it) and how close at least
   * (px per projected unit), so a long wall opens close enough to read every grade. Default: the whole wall.
   * `angle`: the turn it reads best at, reached in the same move; `n`: a new number frames it again.
   */
  wallFocus?: { points: [number, number][]; atLeast: number; angle?: number; n?: number } | null;
  /** The gym to draw, when the caller holds it (the setting day keeps one copy, so a climb coming down never moves the camera). */
  climber?: GymPayload;
  /** The map board: the map's pan, once (map-first only). `panBy` answers how far the drawing really moved, px. */
  onReady?: (api: { panBy(dx: number, dy: number): [number, number] }) => void;
  /** Map-first: press and hold on a climb of `layer`'s (map/GymMap.tsx `hold`). Left out: no hold. */
  hold?: ComponentProps<typeof GymMap>['hold'];
  /** Zones to draw a line round, and its color: where you are working. */
  outline?: { ids: ReadonlySet<string>; color: string };
  /** The whole-gym button hands over to the caller, which sends the camera through `wallFocus`. */
  onWhole?: () => void;
  /** The map board: walls lit with the picked wall (the day's other zones in its structure, opened together). */
  alsoLit?: ReadonlySet<string>;
  /** Map-first: how far down the whole-gym button sits, px, clear of the screen's corner controls; the turn buttons go under it. */
  cornerTop?: number;
  /** Map-first, on a phone: no wall shows as a bare number, and at the whole gym a name shows with its who line only (no date or age). */
  compact?: boolean;
};

type AgeTone = 'none' | 'orange' | 'red';

/** Plastic's plan: plan x to the right and plan y down the screen (two 45° steps back from the climber map's default). */
export const PLASTIC_ANGLE = DEFAULT_ANGLE - 2 * SNAP;

const WALL_HEIGHT = 40;
const MARGIN = 20;
/** The setter accent (setter.css, light electric indigo): who sets where, and picked walls on the plan map. */
const ACCENT = 'var(--setter-accent)';
/** A grade pill's height on screen, in CSS pixels (its width is PILL_W times that). */
const DOT_PX = 20;
const DAY = 86_400_000;

const poly = (pts: Pt[]) => pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
const shortDate = (ms: number) => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** A set's age the way Plastic writes it: "9+ weeks old"; under a week, in days. A plain fact. */
export function ageLine(setDate: number, now: number): string {
  const days = Math.max(0, Math.floor((now - setDate) / DAY));
  if (days < 7) return days === 0 ? 'Set today' : `${days} ${days === 1 ? 'day' : 'days'} old`;
  const weeks = Math.floor(days / 7);
  return `${weeks}+ ${weeks === 1 ? 'week' : 'weeks'} old`;
}

const TONE_FILL: Record<AgeTone, string> = { none: 'var(--color-fg-muted)', orange: 'var(--color-age-orange-text)', red: 'var(--color-age-red-text)' };

type Item = { kind: 'face'; wall: Wall; face: Face; depth: number };

/** The floor on Plastic's plan: every wall's faces back to front, the box around the walls and floor lines, and each wall's label. */
export function floorLayout(floor: SetterFloor, nameOf: (name: string) => string, angle = PLASTIC_ANGLE, all = false): { items: Item[]; geom: Box; labels: Label[] } {
  const view = { angle };
  const proj = projector(view);
  const items: Item[] = [];
  const labels: Label[] = [];
  const pts: Pt[] = [];
  for (const wall of floor.walls) {
    if (wall.polyline.length < 2) continue;
    // `all` keeps the sides turned away too (flagged hidden), so a turn has every side's element to write to.
    const faces = buildFaces(wallParts({ polyline: wall.polyline, parts: wall.parts }), WALL_HEIGHT, view, { all });
    for (const face of faces) {
      items.push({ kind: 'face', wall, face, depth: face.depth });
      if (!face.hidden) pts.push(...face.pts);
    }
    const name = nameOf(wall.name);
    labels.push({ id: wall.id, at: proj(wall.labelAt[0], wall.labelAt[1], WALL_HEIGHT), chars: name.length, short: shortName(name).length || undefined, most: wall.setDate == null ? 2 : 3 });
  }
  for (const l of floor.floorLines) pts.push(...l.map((p) => proj(p[0], p[1], 0)));
  items.sort((a, b) => a.depth - b.depth);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const geom: Box = pts.length ? [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)] : [0, 0, 100, 100];
  return { items, geom, labels };
}

const faceKey = (wallId: string, key: string) => `${wallId}|${key}`;
const shadeOf = (face: Face) => 0.22 - face.shade * 0.16;
const sameTurn = (a: number, b: number) => Math.abs(Math.sin((a - b) / 2)) < 1e-5;
const HALF_DEGREES = 360 / Math.PI;

/** The elements a turn writes to, found once when it starts. */
type TurnDom = {
  walls: Element;
  faces: Map<string, { g: Element; polys: Element[]; shapes: { el: Element; uv: number[] }[]; shade: Element | null; hidden: boolean }>;
  pads: Element[];
  lines: Element[];
  labels: Map<string, Element>;
  dots: Map<string, Element>;
  order: string;
};

function indexTurn(root: Element): TurnDom | null {
  const walls = root.querySelector('[data-walls]');
  if (!walls) return null;
  const faces: TurnDom['faces'] = new Map();
  for (const g of walls.querySelectorAll(':scope > [data-fk]')) {
    faces.set(g.getAttribute('data-fk')!, { g, polys: [...g.querySelectorAll('polygon:not([data-uv])')], shapes: [...g.querySelectorAll('polygon[data-uv]')].map((el) => ({ el, uv: el.getAttribute('data-uv')!.split(' ').map(Number) })), shade: g.querySelector('[data-shade]'), hidden: g.getAttribute('display') === 'none' });
  }
  const byAttr = (sel: string, attr: string) => new Map([...root.querySelectorAll(sel)].map((el) => [el.getAttribute(attr)!, el]));
  return { walls, faces, pads: [...root.querySelectorAll('[data-pad]')], lines: [...root.querySelectorAll('[data-floor-line]')], labels: byAttr('[data-label]', 'data-label'), dots: byAttr('[data-dot]', 'data-dot'), order: '' };
}

/** Put `els` at the end of `parent` in this order, moving only the ones out of place (two walls swapping depth moves one element). */
function arrange(parent: Element, els: Element[]): void {
  let next: Element | null = null;
  for (let i = els.length - 1; i >= 0; i--) {
    const el = els[i]!;
    if (el.nextElementSibling !== next) parent.insertBefore(el, next);
    next = el;
  }
}

/** The plan map: Plastic's plan, drawn here (the map as it was before the map-first look; still the map with the switch off). */
function PlanFloorMap({ floor, slug, colors, label, nameOf, onWall, picked, selectedWallId, selectedClimbId, onClimb, chips = true, ageToneOf, whoOf, focus, now = Date.now(), className = '' }: Props) {
  const reduced = useReducedMotion() ?? false;
  const viewport = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const world = useRef<SVGGElement>(null);
  // The map area in screen pixels. The opening view is fitted to it, and names keep one size on screen at any zoom.
  const [size, setSize] = useState({ w: 400, h: 400 });
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setSize((s) => (s.w === r.width && s.h === r.height ? s : { w: r.width, h: r.height }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const screen = useMemo<[number, number]>(() => [size.w, size.h], [size]);

  // The map as it opens, on Plastic's plan: the whole gym with every label inside the map area. What "Whole gym" goes back to.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const opening = useMemo(() => floorLayout(floor, nameOf, PLASTIC_ANGLE, true), [floor]);
  const homeCam = useMemo(() => cameraOf(viewOfBox(openingView(opening.geom, opening.labels, size), size), PLASTIC_ANGLE, screen), [opening, size, screen]);

  /** The view and turn the SVG was last drawn at by React. Between draws `place` moves the drawing itself. */
  const [shown, setShown] = useState<{ view: View; angle: number; gen: number }>(() => ({ view: viewOf(homeCam, screen), angle: PLASTIC_ANGLE, gen: 0 }));
  const drawn = useRef(shown);
  /** The camera has left the opening view: "Whole gym" shows. */
  const [away, setAway] = useState(false);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { items, geom, labels } = useMemo(() => (sameTurn(shown.angle, PLASTIC_ANGLE) ? opening : floorLayout(floor, nameOf, shown.angle, true)), [opening, shown.angle]);
  // Where labels may go: the whole-gym view at this turn, less its margin, so none is cut by the edge when the gym fills the screen.
  const within = useMemo(() => {
    const fit = openingView(geom, labels, size);
    return inset(fit, size.w);
  }, [geom, labels, size]);
  const walls = new Map(floor.walls.map((w) => [w.id, w]));
  const paints = useMemo(() => (slug ? new Map(floor.walls.map((w) => [w.id, wallPaint(slug as GymSlug, w.name)])) : null), [floor, slug]);
  const view = { angle: shown.angle };
  const proj = projector(view);
  const flat = (p: Pt): Pt => proj(p[0], p[1], 0);
  // Plan units per screen pixel, so names and dots keep one size on screen at any zoom.
  const u = 1 / shown.view.k;

  // The picked wall's dots, each at its climb's spot on the plan (as Plastic draws them), sized in screen pixels so they
  // read the same at any zoom. A climb with no spot yet has no dot; its card still lists it.
  const selected = chips && selectedWallId ? floor.walls.find((w) => w.id === selectedWallId) : undefined;
  const dotSize = DOT_PX * u;
  const spots = (selected?.climbs ?? []).flatMap((c) => (c.pin ? [{ climb: c, spot: spotOnWall(c.pin, selected!.parts, WALL_HEIGHT) }] : []));
  const dots: SpotDot[] = spots.map(({ climb: c, spot }) => {
    const col = colors.get(c.colorId ?? '');
    const [x, y] = proj(...spot);
    return { id: c.id, x, y, hex: col?.hex ?? '#888888', hex2: col?.hex2 ?? null, label: label(selected!.id, c.grade) };
  });

  // No label covers another (placeLabels). The picked wall's label goes first, whole, so it always shows.
  const selectedLabel = selected ? labels.find((l) => l.id === selected.id) : undefined;
  const ordered: Label[] = selectedLabel ? [{ ...selectedLabel, fixed: true }, ...labels.filter((l) => l !== selectedLabel)] : labels;
  const shownLabels = placeLabels(focus ? ordered.filter((l) => focus.has(l.id)) : ordered, u, [], within).map((p) => ({ ...p, wall: walls.get(p.id)! }));

  // ----- the camera -----

  // How far the middle of the screen may go and how far out the zoom goes, at any turn: the walls and floor lines with a little room.
  const limitsAt = useMemo(() => {
    const plan: [number, number, number][] = [];
    for (const w of floor.walls) for (const p of w.polyline) plan.push([p[0], p[1], 0], [p[0], p[1], WALL_HEIGHT]);
    for (const l of floor.floorLines) for (const p of l) plan.push([p[0], p[1], 0]);
    const kept = new Map<number, { world: WorldBox; min: number }>();
    return (at: number) => {
      const a = Math.round(at * HALF_DEGREES) / HALF_DEGREES;
      let hit = kept.get(a);
      if (!hit) {
        const pr = projector({ angle: a });
        let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
        for (const [x, y, z] of plan) {
          const q = pr(x, y, z);
          x0 = Math.min(x0, q[0]);
          y0 = Math.min(y0, q[1]);
          x1 = Math.max(x1, q[0]);
          y1 = Math.max(y1, q[1]);
        }
        const world: WorldBox = plan.length ? [x0 - MARGIN, y0 - MARGIN, x1 + MARGIN, y1 + MARGIN] : [0, 0, 100, 100];
        // Out as far as the whole gym with room to spare, and never tighter than the opening view.
        const fit = Math.min(size.w / (world[2] - world[0]), size.h / (world[3] - world[1]));
        if (kept.size > 1024) kept.clear();
        kept.set(a, (hit = { world, min: Math.min(fit * 0.8, homeCam.k) }));
      }
      return hit;
    };
  }, [floor, size, homeCam.k]);

  const turn = useRef<{ dom: TurnDom | null; cam: Camera; raf: number; /** The angle the walls were last written at. */ written: number } | null>(null);
  const idle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // What a turn frame projects again: the floor, each label's foot and each dot's spot, with where React last drew them.
  const live = useRef({ floor, labels: shownLabels.map((l) => ({ id: l.id, at: labels.find((x) => x.id === l.id)!.at })), spots, dots });
  live.current = { floor, labels: shownLabels.map((l) => ({ id: l.id, at: labels.find((x) => x.id === l.id)!.at })), spots, dots };
  const homeRef = useRef(homeCam);
  homeRef.current = homeCam;

  /** One frame of a turn: every wall projected at the camera's angle and written into the SVG, with no render. */
  const turnFrame = () => {
    const t = turn.current;
    const root = stage.current;
    if (!t || !root) return;
    t.raf = 0;
    t.dom ??= indexTurn(root);
    const dom = t.dom;
    if (!dom) return;
    const v = { angle: t.cam.angle };
    t.written = v.angle;
    const pr = projector(v);
    const { floor: f, labels: drawnLabels, spots: drawnSpots, dots: drawnDots } = live.current;
    f.pads.forEach((p, i) => dom.pads[i]?.setAttribute('points', poly(p.map((q) => pr(q[0], q[1], 0)))));
    f.floorLines.forEach((l, i) => dom.lines[i]?.setAttribute('points', poly(l.map((q) => pr(q[0], q[1], 0)))));
    const front: { g: Element; depth: number; key: string }[] = [];
    for (const wall of f.walls) {
      if (wall.polyline.length < 2) continue;
      for (const face of buildFaces(wallParts({ polyline: wall.polyline, parts: wall.parts }), WALL_HEIGHT, v, { all: true })) {
        const key = faceKey(wall.id, face.key);
        const fd = dom.faces.get(key);
        if (!fd) continue;
        const hidden = face.hidden ?? false;
        if (hidden !== fd.hidden) {
          if (hidden) fd.g.setAttribute('display', 'none');
          else fd.g.removeAttribute('display');
          fd.hidden = hidden;
        }
        if (hidden) continue;
        const points = poly(face.pts);
        for (const el of fd.polys) el.setAttribute('points', points);
        for (const sh of fd.shapes) sh.el.setAttribute('points', shapePoints(face.pts, sh.uv));
        fd.shade?.setAttribute('fill-opacity', String(shadeOf(face)));
        front.push({ g: fd.g, depth: face.depth, key });
      }
    }
    // Back to front, as the settled drawing is.
    front.sort((a, b) => a.depth - b.depth);
    const order = front.map((x) => x.key).join(' ');
    if (order !== dom.order) {
      dom.order = order;
      arrange(dom.walls, front.map((x) => x.g));
    }
    // Labels and dots ride with their walls; they are placed afresh when the map comes to rest.
    const wallOf = new Map(f.walls.map((w) => [w.id, w]));
    for (const l of drawnLabels) {
      const w = wallOf.get(l.id);
      if (!w) continue;
      const at = pr(w.labelAt[0], w.labelAt[1], WALL_HEIGHT);
      const el = dom.labels.get(l.id) as SVGElement | undefined;
      if (el) el.style.translate = `${(at[0] - l.at[0]).toFixed(1)}px ${(at[1] - l.at[1]).toFixed(1)}px`;
    }
    drawnSpots.forEach(({ climb, spot }, i) => {
      const at = pr(...spot);
      const el = dom.dots.get(climb.id) as SVGElement | undefined;
      if (el) el.style.translate = `${(at[0] - drawnDots[i]!.x).toFixed(1)}px ${(at[1] - drawnDots[i]!.y).toFixed(1)}px`;
    });
  };

  /** Redraw the SVG at this camera: the labels and dots get their size on screen back, and a turn's in-place writes are replaced. */
  const commit = (c: Camera, v: View) => {
    const turned = turn.current !== null;
    if (turn.current) cancelAnimationFrame(turn.current.raf);
    turn.current = null;
    const h = homeRef.current;
    const hv = viewOf(h, screenRef.current);
    setAway(!(sameTurn(c.angle, h.angle) && Math.abs(v.k / hv.k - 1) < 1e-3 && Math.abs(v.x - hv.x) < 0.5 && Math.abs(v.y - hv.y) < 0.5));
    const d = drawn.current;
    // A pan alone leaves the drawing as it is.
    if (!turned && d.view.k === v.k && d.angle === c.angle) return;
    // After a turn the walls are drawn anew (a new `gen`), so nothing written in place is left behind.
    drawn.current = { view: v, angle: c.angle, gen: d.gen + (turned ? 1 : 0) };
    setShown(drawn.current);
  };

  const screenRef = useRef(screen);
  screenRef.current = screen;
  /** The names and dots, and the scale last written on them. */
  const sized = useRef<{ els: SVGGElement[]; ik: string }>({ els: [], ik: '1' });
  /** Put the drawing at view `v`: one transform, and the scale that keeps names and dots the size they were drawn at. */
  const place = (v: View) => {
    const g = world.current;
    if (!g) return;
    g.setAttribute('transform', `translate(${v.x} ${v.y}) scale(${v.k})`);
    // Each name and dot is scaled on its own element: a variable on the drawing would restyle every wall each frame.
    const ik = String(drawn.current.view.k / v.k);
    if (ik !== sized.current.ik) {
      sized.current.ik = ik;
      for (const el of sized.current.els) el.style.scale = ik;
    }
  };
  const paint = (c: Camera, settled: boolean, idleNow = false) => {
    const v = viewOf(c, screenRef.current);
    const d = drawn.current;
    clearTimeout(idle.current);
    place(v);
    if (!settled) {
      if (turn.current || !sameTurn(c.angle, d.angle)) {
        // Mid-turn: the walls are rewritten in place, at most once a frame, and only when the angle has moved.
        const t = (turn.current ??= { dom: null, cam: c, raf: 0, written: d.angle });
        t.cam = c;
        if (c.angle !== t.written) t.raf ||= requestAnimationFrame(turnFrame);
      }
      return;
    }
    // Fingers just lifted: the map already shows where it is, so placing the names afresh waits for a pause (another
    // gesture often follows at once, and carries on from the same drawing).
    if (idleNow) idle.current = setTimeout(() => commit(c, v), IDLE_DRAW_MS);
    else commit(c, v);
  };
  useEffect(
    () => () => {
      clearTimeout(idle.current);
      if (turn.current) cancelAnimationFrame(turn.current.raf);
    },
    [],
  );
  // After every draw: each name and dot scales about its own spot, and the drawing sits at the camera (a pan made
  // since the last draw is kept).
  useLayoutEffect(() => {
    const els = [...(world.current?.querySelectorAll<SVGGElement>('[data-label], [data-dot]') ?? [])];
    for (const el of els) {
      const at = el.getAttribute('data-label') !== null ? el.querySelector('text:last-of-type') : el.querySelector('[data-pill]');
      const x = Number(at?.getAttribute('x')) + Number(at?.getAttribute('width') ?? 0) / 2;
      const y = Number(at?.getAttribute('y')) + Number(at?.getAttribute('height') ?? 0) / 2;
      el.style.transformOrigin = `${x}px ${y}px`;
    }
    sized.current = { els, ik: '' };
    place(viewOf(handle.get(), screenRef.current));
  });

  const { handle, bind, dragged } = useCamera({
    viewportRef: viewport,
    screen,
    limitsAt,
    paint,
    // A press on a wall, a label or a dot is a tap for it (their own click handlers answer); only bare floor takes the double-tap zoom.
    wallOf: (el) => (el?.closest('[data-wall],[data-label],[data-dot]') ? 'on' : null),
    onTap: () => {},
    enabled: true,
    reduced,
    home: PLASTIC_ANGLE,
  });
  const clamp = (c: Camera) => clampCamera(c, limitsAt(c.angle).world, screen, { min: limitsAt(c.angle).min });

  // The whole gym when the map area changes size (a wall picked or cleared makes it shorter or taller) or its floor
  // loads; a map the setter has moved keeps its place.
  const awayRef = useRef(away);
  awayRef.current = away;
  useLayoutEffect(() => {
    handle.set(awayRef.current ? clamp(handle.get()) : homeCam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeCam]);
  // Clearing the picked wall goes back to the whole gym.
  useEffect(() => {
    if (!selectedWallId) handle.set(homeRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedWallId]);

  const zoom = (by: number) => {
    const c = handle.rest();
    handle.tween(clamp({ ...c, k: c.k * by }), { duration: 0.2, ease: 'power2.out' });
  };
  const tapWall = (id: string) => {
    if (dragged()) return;
    onWall(id);
  };

  return (
    <div className={`relative ${className}`}>
      <div
        ref={viewport}
        data-setter-map
        data-angle={Math.round((((shown.angle * 180) / Math.PI) % 360 + 360) % 360)}
        data-zoom={shown.view.k.toFixed(2)}
        className="absolute inset-0 touch-none overflow-hidden bg-bg select-none"
        onPointerDown={bind.onPointerDown}
        onPointerMove={bind.onPointerMove}
        onPointerUp={bind.onPointerUp}
        onPointerCancel={bind.onPointerCancel}
      >
        <div ref={stage} data-stage className="absolute inset-0">
          <svg className="absolute inset-0 block size-full overflow-visible" role="img" aria-label="The gym map">
            <g ref={world} key={shown.gen} transform={`translate(${shown.view.x} ${shown.view.y}) scale(${shown.view.k})`}>
              {floor.pads.map((p, i) => (
                <polygon key={i} data-pad points={poly(p.map(flat))} fill="var(--color-hair)" stroke="none" />
              ))}
              <g fill="none" stroke="var(--color-fg)" strokeOpacity={0.28} strokeWidth={0.6} vectorEffect="non-scaling-stroke">
                {floor.floorLines.map((l, i) => (
                  <polyline key={i} data-floor-line points={poly(l.map(flat))} vectorEffect="non-scaling-stroke" />
                ))}
              </g>
              <g data-walls>
                {items.map((it) => {
                  const on = picked?.has(it.wall.id) ?? false;
                  const chosen = it.wall.id === selectedWallId;
                  const paint = paints?.get(it.wall.id);
                  const side = !it.face.cap || it.face.floor;
                  return (
                    <g
                      key={faceKey(it.wall.id, it.face.key)}
                      data-fk={faceKey(it.wall.id, it.face.key)}
                      data-wall={it.wall.id}
                      data-picked-wall={chosen || undefined}
                      display={it.face.hidden ? 'none' : undefined}
                      className="cursor-pointer"
                      onClick={() => tapWall(it.wall.id)}
                    >
                      <polygon points={poly(it.face.pts)} fill={on ? ACCENT : paint ? (side ? paint.base[0] : paint.cap) : side ? 'var(--color-tile)' : 'var(--color-bg)'} fillOpacity={on ? 0.85 : 1} />
                      {!on && paint && !it.face.cap &&
                        faceShapes(paint, it.face.key, it.face.span).map((sh, i) => (
                          <polygon key={i} data-uv={sh.uv.join(' ')} points={shapePoints(it.face.pts, sh.uv)} fill={paint[sh.paint]![0]} />
                        ))}
                      {!on && !it.face.cap && <polygon data-shade points={poly(it.face.pts)} fill={paint ? PAINT_EDGE : 'var(--color-fg)'} fillOpacity={shadeOf(it.face)} />}
                      {chosen && !on && <polygon points={poly(it.face.pts)} fill={ACCENT} fillOpacity={0.3} />}
                      <polygon points={poly(it.face.pts)} fill="none" stroke={chosen ? ACCENT : paint ? PAINT_EDGE : 'var(--color-fg)'} strokeWidth={chosen ? 1.6 : 0.8} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
                    </g>
                  );
                })}
              </g>
              {shownLabels.map(({ wall, at, lines, short }) => {
                const age = wall.setDate == null ? null : Math.max(0, Math.floor((now - wall.setDate) / DAY));
                const who = whoOf?.(wall.id) ?? null;
                // Lines stack up from the label's foot: the name on top, then the date, then the age.
                const baseline = (i: number) => at[1] - (3 + (lines - 1 - i) * 11) * u;
                const halo = { stroke: 'var(--color-bg)', strokeWidth: 3 * u, paintOrder: 'stroke' as const };
                return (
                  <g key={wall.id} data-label={wall.id} data-short={short || undefined} className="cursor-pointer" onClick={() => tapWall(wall.id)}>
                    {/* A crowded wall shows its number alone; the full name is its title (hover, screen readers). */}
                    {short && <title>{nameOf(wall.name)}</title>}
                    <text x={at[0]} y={baseline(0)} textAnchor="middle" fontSize={12 * u} fontWeight={600} fill="var(--color-fg)" {...halo}>
                      {short ? shortName(nameOf(wall.name)) : nameOf(wall.name)}
                    </text>
                    {lines > 1 && (
                      <text data-who-line={who ? '' : undefined} x={at[0]} y={baseline(1)} textAnchor="middle" fontSize={(who ? 12 : 10) * u} fontWeight={who ? 600 : undefined} fill={who ? ACCENT : 'var(--color-fg-muted)'} {...halo}>
                        {who ?? (wall.setDate == null ? 'Nothing up' : shortDate(wall.setDate))}
                      </text>
                    )}
                    {lines > 2 && !who && wall.setDate != null && age != null && (
                      <text data-age-line x={at[0]} y={baseline(2)} textAnchor="middle" fontSize={10 * u} fontWeight={600} fill={TONE_FILL[ageToneOf?.(wall.id, age) ?? 'none']} {...halo}>
                        {ageLine(wall.setDate, now)}
                      </text>
                    )}
                  </g>
                );
              })}
              <SpotPills dots={dots} size={dotSize} selectedId={selectedClimbId} onSelect={onClimb ? (id) => !dragged() && onClimb(id) : undefined} />
            </g>
          </svg>
        </div>
      </div>
      <div data-glass-layer className="absolute right-3 bottom-3 flex gap-2">
        {away && (
          <GlassButton aria-label="Whole gym" onClick={() => handle.tween(homeCam, { duration: reduced ? 0 : 0.35, ease: 'power2.inOut' })} className="size-11 text-fg">
            <RemixIcon name="fit" className="size-[22px]" />
          </GlassButton>
        )}
        <GlassButton aria-label="Zoom out" onClick={() => zoom(1 / 1.4)} className="size-11 text-fg">
          <RemixIcon name="subtract" className="size-[22px]" />
        </GlassButton>
        <GlassButton aria-label="Zoom in" onClick={() => zoom(1.4)} className="size-11 text-fg">
          <RemixIcon name="add" className="size-[22px]" />
        </GlassButton>
      </div>
    </div>
  );
}

/**
 * The setter's gym map. With the map-first switch on, the climber map's renderer in the approved look (it needs the
 * gym's climber map, `/api/gyms/:slug`; until that loads the area stays dark, and if it fails the plan map shows); with
 * the switch off, the plan map as before.
 */
export function GymFloorMap(props: Props) {
  const [first] = useState(mapFirstOn);
  return (first || props.mapFirst) && props.slug ? <SetterGymMap {...props} slug={props.slug} /> : <PlanFloorMap {...props} />;
}

function SetterGymMap(props: Props & { slug: string }) {
  if (props.climber) return <MapFirstFloor {...props} climber={props.climber} />;
  return <ReadGymMap {...props} />;
}

function ReadGymMap(props: Props & { slug: string }) {
  // The climber map's own query: the same key, so a map already loaded on the climber side is used at once.
  const gym = useQuery({ queryKey: ['gym', props.slug], queryFn: () => fetchGym(props.slug as GymSlug), retry: noRetryIfMissing });
  if (gym.isError) return <PlanFloorMap {...props} />;
  if (!gym.data) return <div data-setter-map data-pending className={`relative bg-bg ${props.className ?? ''}`} />;
  return <MapFirstFloor {...props} climber={gym.data} />;
}

// ----- the map-first map -----

const NO_LAYERS: LayerStateDTO[] = [];
const NO_FLIPS = new Map<string, number>();
/** A grade pill's height on the map-first map, px (as on the plan map). */
const PILL_PX = DOT_PX;
/** The climber map's name ink and the halo that lets it read over any wall (map/WallNames.tsx). */
const NAME_INK = '#F2F2F3';
const HALO = '0 0 3px #121214, 0 0 3px #121214, 0 1px 6px #121214';
/** How dark the screen over the faces of the walls the map is not about. */
const LIT_SCREEN = 0.55;
/** The light wash over a lit wall's sides. */
const LIT_WASH = 0.22;
const TONE_INK: Record<AgeTone, string> = { none: '#9A99A2', orange: 'var(--color-age-orange-text)', red: 'var(--color-age-red-text)' };

/** A floor wall with the height the map stands it at. */
export type Stood = { wall: Wall; height: number };

/**
 * Where the labels and the picked wall's grade pills go over the map-first map, in screen pixels at the view the map is
 * drawn at. Each wall's label stands on its label point at the top of the wall (name, then the set date and the age
 * where there is room, as on the plan map); each placed climb of the picked wall is a pill at its own spot. Labels keep
 * clear of the pills and of each other and stay inside the map area; the picked wall's label always shows.
 */
export function overlayLayout(
  o: { view: View; angle: number; size: [number, number] },
  walls: Stood[],
  opts: { nameOf: (name: string) => string; selectedWallId?: string | null; chips?: boolean; colors: Map<string, SetterColor>; label: (wallId: string, grade: number | null) => string; whoOf?: (wallId: string) => string | null; focus?: ReadonlySet<string>; tagChars?: (wallId: string) => number; tagLine?: (wallId: string) => string | undefined; taken?: Box[]; compact?: boolean; noShort?: boolean },
): { labels: Placed[]; dots: SpotDot[] } {
  const proj = projector({ angle: o.angle });
  const at = (x: number, y: number, z: number): Pt => toScreen(o.view, proj(x, y, z));
  const sel = (opts.chips ?? true) && opts.selectedWallId ? walls.find((w) => w.wall.id === opts.selectedWallId) : undefined;
  const dots: SpotDot[] = sel
    ? sel.wall.climbs.flatMap((c) => {
        if (!c.pin) return [];
        const p = spotOnWall(c.pin, sel.wall.parts, sel.height);
        const [x, y] = at(...p);
        const col = opts.colors.get(c.colorId ?? '');
        return [{ id: c.id, x, y, p, hex: col?.hex ?? '#888888', hex2: col?.hex2 ?? null, label: opts.label(sel.wall.id, c.grade) }];
      })
    : [];
  const pw = PILL_PX * PILL_W;
  const taken: Box[] = [...dots.map((d): Box => [d.x - pw / 2, d.y - PILL_PX / 2, pw, PILL_PX]), ...(opts.taken ?? [])];
  const labels: Label[] = (opts.focus ? walls.filter((w) => opts.focus!.has(w.wall.id)) : walls).map(({ wall, height }) => ({
    id: wall.id,
    at: at(wall.labelAt[0], wall.labelAt[1], height),
    // A who line ("You, Juliana") can be wider than the name, and takes the place of the date and age.
    // A tag's line is in the smaller type, so it counts for less than a name's characters.
    chars: Math.max(opts.nameOf(wall.name).length + (opts.tagChars?.(wall.id) ?? 0), Math.ceil((opts.whoOf?.(wall.id)?.length ?? 0) * 0.85), Math.ceil((opts.tagLine?.(wall.id)?.length ?? 0) * 0.8)),
    // A phone (compact, noShort): a name with no room is left off, not shortened to a bare number ("8"); at the whole
    // gym (compact) a name keeps only its who line ("3 of 5 set"), and the date and age come back from the first zoom in.
    short: opts.compact || opts.noShort ? undefined : shortName(opts.nameOf(wall.name)).length || undefined,
    most: opts.whoOf?.(wall.id) ? 2 : opts.compact ? 1 : opts.tagChars ? 2 : wall.setDate == null ? 2 : 3,
    fixed: wall.id === opts.selectedWallId || undefined,
    // The map board's names are its controls: each lit one always shows, in full.
    always: (!!opts.tagChars && !!opts.focus?.has(wall.id)) || undefined,
  }));
  const within: Box = [FIT_MARGIN, FIT_MARGIN, o.size[0] - 2 * FIT_MARGIN, o.size[1] - 2 * FIT_MARGIN];
  return { labels: placeLabels(labels, 1, taken, within), dots };
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * The lit walls' wash and edge, and the dark screen over the other walls' faces. Drawn by hand, not by React, so the same
 * code draws them for the settled view and for each frame while the map moves (map/liveOverlay.ts): they turn with the walls.
 */
function LitFaces({ o, litIds, dim, selectedWallId }: { o: MapOverlay; litIds: ReadonlySet<string>; dim: number; selectedWallId: string | null }) {
  const screen = useRef<SVGGElement>(null);
  const lit = useRef<SVGGElement>(null);
  const ids = useRef(litIds);
  ids.current = litIds;
  const draw = useCallback((painted: PlacedWall[], view: View) => {
    if (!screen.current || !lit.current) return;
    const dark: SVGPolygonElement[] = [];
    const lights: SVGPolygonElement[] = [];
    for (const w of painted) {
      for (const f of w.faces) {
        if (f.hidden) continue;
        const el = document.createElementNS(SVG_NS, 'polygon');
        el.setAttribute('points', f.pts.map((p) => toScreen(view, p).map((n) => n.toFixed(1)).join(',')).join(' '));
        if (ids.current.has(w.wall.id)) {
          el.setAttribute('data-ringed', w.wall.id);
          el.setAttribute('fill-opacity', String(f.cap ? 0 : LIT_WASH));
          lights.push(el);
        } else dark.push(el);
      }
    }
    screen.current.replaceChildren(...dark);
    lit.current.replaceChildren(...lights);
  }, []);
  useLayoutEffect(() => draw(o.painted, o.view));
  useEffect(() => o.live.subscribe(({ cam, painted }) => draw(painted(), cam.view)), [o.live, draw]);
  return (
    <svg aria-hidden="true" data-picked-wall={selectedWallId ?? undefined} className="pointer-events-none absolute inset-0 size-full overflow-visible">
      <g ref={screen} data-lit-screen fill="#121214" fillOpacity={dim} />
      {/* A light wash only: no white edge round the lit wall (owner 2026-12-17: it read as the rejected selection box); its own top line keeps its colour. */}
      <g ref={lit} fill={NAME_INK} />
    </svg>
  );
}

/** A line round the zones being worked on, in one shape, going behind whatever stands in front, with a light wash on their faces. */
function ZoneOutline({ o, ids, color }: { o: MapOverlay; ids: ReadonlySet<string>; color: string }) {
  const id = useId();
  const line = useRef<SVGPathElement>(null);
  const cut = useRef<SVGPathElement>(null);
  const wash = useRef<SVGPathElement>(null);
  const now = useRef(ids);
  now.current = ids;
  const draw = useCallback((painted: PlacedWall[], view: View) => {
    const [own, over, faces]: [string[], string[], string[]] = [[], [], []];
    for (const w of painted) {
      const mine = now.current.has(w.wall.id);
      if (!mine && !own.length) continue; // painted first, so behind
      for (const f of w.faces) {
        if (f.hidden) continue;
        const d = `M${f.pts.map((p) => toScreen(view, p).map((n) => n.toFixed(1)).join(' ')).join('L')}Z`;
        over.push(d);
        if (mine) own.push(d);
        if (mine && !f.cap) faces.push(d);
      }
    }
    line.current?.setAttribute('d', own.join(''));
    cut.current?.setAttribute('d', over.join(''));
    wash.current?.setAttribute('d', faces.join(''));
  }, []);
  useLayoutEffect(() => draw(o.painted, o.view));
  useEffect(() => o.live.subscribe(({ cam, painted }) => draw(painted(), cam.view)), [o.live, draw]);
  return (
    <svg aria-hidden="true" data-zone-outline={[...ids].join(' ')} className="pointer-events-none absolute inset-0 size-full">
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width={o.size[0]} height={o.size[1]}>
        <rect width={o.size[0]} height={o.size[1]} fill="#fff" />
        <path ref={cut} fill="#000" />
      </mask>
      <path ref={wash} fill={color} fillOpacity={0.12} />
      <path ref={line} mask={`url(#${id})`} fill="none" stroke={color} strokeWidth={6} strokeLinejoin="round" />
    </svg>
  );
}

function MapFirstFloor({ climber, floor, colors, label, nameOf, onWall, picked, selectedWallId = null, selectedClimbId = null, onClimb, chips = true, ageToneOf, whoOf, focus, now = Date.now(), className = '', nameTag, layer, onBare, focusInset, wallInset, wallFocus, onReady, dim = LIT_SCREEN, alsoLit, cornerTop, hold, outline, onWhole, compact = false }: Props & { climber: GymPayload }) {
  const reduced = useReducedMotion() ?? false;
  // The climber map's walls that the setter's floor has (it leaves retired walls out), with their climbs: a wall with
  // none up recedes, as on the climber map. The map draws no chips of its own here (rowMarks, chipsOff); the setter's
  // own climbs are drawn over it. Keyed on the walls alone, so a refetch or a filter that keeps them doesn't send the
  // camera home (GymMap fits the gym again whenever its payload changes).
  const ids = floor.walls.map((w) => w.id).join(' ');
  const payload = useMemo<GymPayload>(() => {
    const keep = new Set(ids.split(' '));
    return { ...climber, walls: climber.walls.filter((w) => keep.has(w.id)), climbs: climber.climbs.filter((c) => keep.has(c.wallId)) };
  }, [climber, ids]);
  const walls = useMemo<Stood[]>(() => {
    const height = new Map(payload.walls.map((w) => [w.id, w.prism.height]));
    return floor.walls.flatMap((w) => (height.has(w.id) ? [{ wall: w, height: height.get(w.id)! }] : []));
  }, [floor, payload]);

  const api = useRef<MapApi>(null);
  const ready = useRef(onReady);
  useEffect(() => {
    ready.current?.({ panBy: (dx, dy) => api.current?.panBy(dx, dy) ?? [0, 0] });
  }, []);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number] | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize((s) => (s && s[0] === e!.contentRect.width && s[1] === e!.contentRect.height ? s : [e!.contentRect.width, e!.contentRect.height])));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // A picked wall: the camera glides to it (again once the map area has its new height). Let go: back to the whole gym.
  // The part of it to frame is read when the wall is picked, not watched: a re-read of the day never moves the camera.
  const was = useRef<string | null>(null);
  const part = useRef(wallFocus);
  part.current = wallFocus;
  // With a numbered `wallFocus` the camera moves for each new number and for nothing else: not for another wall being
  // the picked one (it flew back to the last wall framed), nor for a re-read of the gym or the browser's bar sliding away.
  const told = useRef<number | undefined>(undefined);
  useEffect(() => {
    const to = part.current;
    if (to?.n !== undefined) {
      const m = api.current;
      if (!m || !size || told.current === to.n) return;
      told.current = to.n;
      const base = payload.walls[0];
      if (!to.points.length) return m.home(true, to.angle);
      if (base) m.toWalls([{ ...base, polyline: to.points, parts: null, prism: { ...base.prism, height: 0 } }], wallInset ? [wallInset[0], wallInset[1], size[0] - wallInset[2], size[1] - wallInset[3]] : [28, 64, size[0] - 28, size[1] - 28], to.atLeast, { angle: to.angle, nearer: true });
      return;
    }
    const before = was.current;
    was.current = selectedWallId;
    const m = api.current;
    if (!m || !size) return;
    const wall = selectedWallId ? payload.walls.find((w) => w.id === selectedWallId) : undefined;
    // The walls the map is about, framed in the middle with room round them, so where they are in the gym still reads.
    const about = focus ? payload.walls.filter((w) => focus.has(w.id)) : [];
    const frameAbout = () =>
      m.toWalls(about, focusInset ? [focusInset[0], focusInset[1], size[0] - focusInset[2], size[1] - focusInset[3]] : [size[0] * 0.22, size[1] * 0.3, size[0] * 0.78, size[1] * 0.88]);
    const rect: [number, number, number, number] = wallInset ? [wallInset[0], wallInset[1], size[0] - wallInset[2], size[1] - wallInset[3]] : [28, 64, size[0] - 28, size[1] - 28];
    // A part of the wall is framed as its line of boulders (no height to leave room for), so they sit in the middle; its
    // chips may need the camera nearer than the climber map's closest.
    if (wall) m.toWalls(part.current ? [{ ...wall, polyline: part.current.points, parts: null, prism: { ...wall.prism, height: 0 } }] : [wall], rect, part.current?.atLeast, { angle: part.current?.angle, nearer: true });
    else if (about.length) frameAbout();
    else if (before) m.home();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the inset is a constant of the caller's
  }, [selectedWallId, size, payload, focus, wallFocus?.n]);

  const [away, setAway] = useState(false);
  const moving = useCallback((m: boolean, isAway: boolean) => {
    if (!m) setAway(isAway);
  }, []);
  // Taps reach the map's own tap handling through data attributes on the overlay (data-wall-id, data-chip-wall).
  const tapWall = useCallback(
    (id: string | null) => {
      if (id) onWall(id);
      else onBare?.();
    },
    [onWall, onBare],
  );
  const tapClimb = useCallback((_wall: string, id: string) => onClimb?.(id), [onClimb]);

  // The layer stays up while the map moves: names and pills follow the camera (map/liveOverlay.ts), the lit faces redraw.
  const overlay = (o: MapOverlay) => {
    const extra = layer?.(o, walls);
    const layout = overlayLayout(o, walls, { nameOf, selectedWallId, chips, colors, label, whoOf, focus, tagChars: nameTag ? (id) => nameTag(id)?.chars ?? 0 : undefined, tagLine: nameTag ? (id) => nameTag(id)?.line : undefined, taken: extra?.taken, compact: compact && o.level === 'gym', noShort: compact });
    const byId = new Map(walls.map((w) => [w.wall.id, w.wall]));
    const heightOf = new Map(walls.map((w) => [w.wall.id, w.height]));
    // What the map is about, lit (owner 2026-12-15: "quite difficult to determine what's being selected, the only change is
    // the text that gets highlighted"): the tapped wall, else the picked walls (Plan a day), the day's walls (Board) or the
    // walls the filter covers (Gym). The other walls go under a dark screen, their own faces only, so the floor lines and
    // zone outlines stay at full strength (owner, same day: keep the floor outlines); the lit walls take a light wash and
    // edge. Brightness, not a hue: turquoise, blue and white are already the zones' colours.
    const litIds = selectedWallId ? new Set([selectedWallId, ...(alsoLit ?? [])]) : new Set([...(picked ?? []), ...(focus ?? [])]);
    const anyLit = litIds.size > 0 && litIds.size < walls.length;
    return (
      <>
        {outline && outline.ids.size > 0 && <ZoneOutline o={o} ids={outline.ids} color={outline.color} />}
        {anyLit && <LitFaces o={o} litIds={litIds} dim={dim} selectedWallId={selectedWallId} />}
        {/* On the map board an opened wall needs no names: its chip in the corner says which it is (owner 2026-12-17). */}
        {layout.labels.filter(() => !(nameTag && selectedWallId)).map(({ id, at, lines, short }) => {
          const wall = byId.get(id)!;
          const age = wall.setDate == null ? null : Math.max(0, Math.floor((now - wall.setDate) / DAY));
          const on = picked?.has(id) ?? false;
          const who = whoOf?.(id) ?? null;
          const tag = nameTag?.(id) ?? null;
          return (
            <div
              key={id}
              data-wall-id={nameTag ? `name:${id}` : id}
              data-setter-label={id}
              data-short={short || undefined}
              data-picked={on || undefined}
              title={short ? nameOf(wall.name) : undefined}
              aria-hidden="true"
              {...liveAttrs([wall.labelAt[0], wall.labelAt[1], heightOf.get(id) ?? 0], `s:${id}`)}
              className="pointer-events-auto absolute flex -translate-x-1/2 -translate-y-full cursor-pointer flex-col items-center pb-1 leading-none whitespace-nowrap"
              style={{ left: at[0], top: at[1], textShadow: HALO, zIndex: id === selectedWallId ? 6 : 5, opacity: anyLit && !litIds.has(id) ? 0.45 : 1 }}
            >
              {litIds.has(id) && anyLit ? (
                <span data-lit-name className="flex items-center gap-1 rounded-full bg-fg px-2 py-[3px] text-[12px] font-semibold text-bg" style={{ textShadow: 'none', boxShadow: '0 1px 6px rgb(0 0 0 / 0.6)' }}>
                  {on && !selectedWallId && <RemixIcon name="check" className="size-[13px]" />}
                  {short ? shortName(nameOf(wall.name)) : nameOf(wall.name)}
                  {tag?.node}
                </span>
              ) : (
                <span className="text-[12px] font-semibold" style={{ color: NAME_INK }}>
                  {short ? shortName(nameOf(wall.name)) : nameOf(wall.name)}
                </span>
              )}
              {lines > 1 && tag?.line && <span data-tag-line className="mt-[3px] text-[10px] font-semibold text-fg">{tag.line}</span>}
              {lines > 1 && who && !nameTag && <span data-who-line className="mt-[3px] text-[12px] font-semibold" style={{ color: ACCENT }}>{who}</span>}
              {lines > 1 && !who && !nameTag && <span className="mt-[3px] text-[10px] text-fg-muted">{wall.setDate == null ? 'Nothing up' : shortDate(wall.setDate)}</span>}
              {lines > 2 && !who && !nameTag && wall.setDate != null && age != null && (
                <span data-age-line className="mt-[2px] text-[10px] font-semibold" style={{ color: TONE_INK[ageToneOf?.(id, age) ?? 'none'] }}>
                  {ageLine(wall.setDate, now)}
                </span>
              )}
            </div>
          );
        })}
        {layout.dots.length > 0 && selectedWallId && (
          <svg className="pointer-events-none absolute inset-0 size-full overflow-visible" style={{ zIndex: 7 }}>
            <SpotPills dots={layout.dots} size={PILL_PX} selectedId={selectedClimbId} chipWall={selectedWallId} />
          </svg>
        )}
        {extra?.node}
      </>
    );
  };

  return (
    <div ref={box} data-setter-map data-map-first className={`relative overflow-hidden bg-bg ${className}`}>
      <div className="absolute inset-0">
        <GymMap
          key={payload.gym.slug}
          payload={payload}
          layers={NO_LAYERS}
          flips={NO_FLIPS}
          selectedWallId={null}
          onSelectWall={tapWall}
          onSelectClimb={onClimb ? tapClimb : undefined}
          view="individual"
          rowMarks
          chipsOff
          bare
          paint={MAP_FIRST_PAINT}
          fill
          crop={MAP_FIRST_CROP}
          quiet
          zoneTops
          sheetUp={false}
          api={api}
          onMoving={moving}
          hold={hold}
          overlay={overlay}
        />
      </div>
      <AnimatePresence>
        {away && (
          <motion.div
            key="home"
            data-glass-layer
            className="absolute top-3 right-3 z-10"
            style={cornerTop === undefined ? undefined : { top: cornerTop }}
            initial={{ opacity: 0, scale: reduced ? 1 : 0.85 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, transition: { duration: reduced ? 0 : 0.1 } }}
            transition={{ duration: reduced ? 0 : 0.25 }}
          >
            <GlassButton data-control="whole-gym" aria-label="Whole gym" onClick={() => (onWhole ? onWhole() : api.current?.home(part.current?.n !== undefined))} className="size-11 text-fg">
              <RemixIcon name="fit" className="size-[22px]" />
            </GlassButton>
          </motion.div>
        )}
      </AnimatePresence>
      {/* With a mouse or trackpad, two buttons under the corner turn the map 45° each way, as on the climber map (owner 2026-12-16). */}
      <div data-turn-buttons data-glass-layer className="absolute top-[68px] right-3 z-10 hidden flex-col gap-2 pointer-fine:flex" style={cornerTop === undefined ? undefined : { top: cornerTop + 56 }}>
        <GlassButton data-control="turn-left" aria-label="Turn the map left" onClick={() => api.current?.turn(-1)} className="size-11 text-fg">
          <RemixIcon name="turnLeft" className="size-[22px]" />
        </GlassButton>
        <GlassButton data-control="turn-right" aria-label="Turn the map right" onClick={() => api.current?.turn(1)} className="size-11 text-fg">
          <RemixIcon name="turnRight" className="size-[22px]" />
        </GlassButton>
      </div>
    </div>
  );
}
