// While the map turns, the walls are re-projected once per animation frame and written straight to
// the SVG elements React drew, instead of rendering a few thousand nodes 60 times a second. React draws
// every side of every wall (the turned-away ones `display: none`) when a turn starts and again when it
// settles; in between, this module only sets `points`, `d`, `transform`, `display`, fill and mask.
import type { Face, Pt, View3 } from '@vekt/geometry';
import { bandQuad } from './logReaction';
import { edgePath, shapePoints, sideTone } from './wallColours';
import { dividerPaths, withDividers, type Divider } from './dividers';
import { blendAxis, facesRight, faceStyle, flatStyle, type Inks } from './print';
import { paintOrder } from './paintOrder';
import type { PlacedWall } from './viewWalls';
import { decodeRuns, decodeWeights, pathOf, pointsOf as weightedPoints, type Weights } from './wallTops';

type FaceDom = {
  g: Element;
  polys: Element[];
  /** A painted wall's shapes, each with its corners in the face's own frame. */
  shapes: Array<{ el: Element; uv: number[] }>;
  /** Log-reaction bands on this face: their polygons and the span along the face. */
  bands: Array<{ polys: Element[]; t0: number; t1: number }>;
  thin: Element | null;
  dense: Element | null;
  other: Element | null;
  ink: Inks['faces'] | null;
  /** Individual view: the blend polygon, its rest fill, its flat ink, and its gradient when it has a runner-up. */
  ind: { el: Element; fill: string; flat: string; grad: Element | null } | null;
  /** The Territory map's faces: the outline without the wall's small bends, and the shapes with a lit and a shaded tone. */
  outline: Element | null;
  tones: Array<{ el: Element; tones: [string, string] }>;
  right: boolean | null;
  hidden: boolean;
  /** Drawn as flat tones, not print screens. */
  flat: boolean;
  /** A map-first cap's coloured top where it is not the whole cap: a trimmed polygon (weights over the cap's corners) or a rim path (runs of corner indices). */
  tops: Array<{ el: Element; w: Weights[] | null; runs: Weights[][] | null; closed: boolean }>;
};
type WallDom = {
  /** Null for the shadow copy, which has no print faces. */
  faces: Element | null;
  hit: Element | null;
  pins: Map<number, Element>;
  list: Map<string, FaceDom>;
  /** Flip-wipe and shadow polygons, one per side. */
  wipe: Map<string, { el: Element; hidden: boolean }>;
  order: string;
  /** The faces' DOM order when the turn began, which is the order React believes they are in. */
  first: Element[];
};
type Entry = { g: Element; dom: WallDom };
export type TurnIndex = {
  walls: Element;
  byId: Map<string, Entry>;
  /** The selected wall's lifted copy and its shadow, which turn with the map. */
  lift: Entry | null;
  /** The slabs between zones (dividers.ts), by id. */
  dividers: Map<string, { g: Element; side: Element; end: Element; top: Element }>;
  shadow: Entry | null;
  order: string;
  first: Element[];
  /** While true, faces print as flat tones (the turn's level of detail); false puts the print screens back. */
  flat: boolean;
};

function indOf(fg: Element): FaceDom['ind'] {
  const el = fg.querySelector('[data-p="ind"]');
  if (!el) return null;
  const flat = el.getAttribute('data-flat')!;
  const grad = fg.querySelector('[data-blend]');
  // The rest fill comes from the markup, not the live fill: a face that ended a turn hidden is still flat.
  return { el, fill: grad ? `url(#${grad.id})` : flat, flat, grad };
}

function indexWall(g: Element): Entry {
  const faces = g.querySelector(':scope > [data-faces]');
  const list = new Map<string, FaceDom>();
  for (const fg of faces?.querySelectorAll(':scope > [data-fk]') ?? []) {
    list.set(fg.getAttribute('data-fk')!, {
      g: fg,
      polys: [...fg.querySelectorAll('polygon:not([data-band-poly]):not([data-uv]):not([data-top-poly]):not([data-sweep])')],
      shapes: [...fg.querySelectorAll('polygon[data-uv]')].map((el) => ({ el, uv: el.getAttribute('data-uv')!.split(' ').map(Number) })),
      bands: [...fg.querySelectorAll('[data-band]')].map((b) => {
        const [t0, t1] = b.getAttribute('data-band-t')!.split(' ').map(Number);
        return { polys: [...b.querySelectorAll('polygon')], t0: t0!, t1: t1! };
      }),
      thin: fg.querySelector('[data-p="thin"]'),
      dense: fg.querySelector('[data-p="dense"]'),
      other: fg.querySelector('[data-p="other"]'),
      ink: fg.getAttribute('data-ink') as Inks['faces'] | null,
      ind: indOf(fg),
      outline: fg.querySelector('[data-outline]'),
      tones: [...fg.querySelectorAll('[data-tones]')].map((el) => ({ el, tones: el.getAttribute('data-tones')!.split(' ') as [string, string] })),
      right: null,
      hidden: fg.getAttribute('display') === 'none',
      flat: false,
      tops: [...fg.querySelectorAll('[data-top-poly], [data-top-runs]')].map((el) => ({
        el,
        w: el.hasAttribute('data-top-poly') ? decodeWeights(el.getAttribute('data-top-poly')!, Number(el.getAttribute('data-top-n'))) : null,
        runs: el.hasAttribute('data-top-runs') ? decodeRuns(el.getAttribute('data-top-runs')!, Number(el.getAttribute('data-top-n'))) : null,
        closed: el.hasAttribute('data-top-closed'),
      })),
    });
  }
  const pins = new Map<number, Element>();
  for (const p of g.querySelectorAll(':scope > [data-pin-i]')) pins.set(Number(p.getAttribute('data-pin-i')), p);
  const wipe = new Map<string, { el: Element; hidden: boolean }>();
  for (const el of g.querySelectorAll('[data-wk]')) wipe.set(el.getAttribute('data-wk')!, { el, hidden: el.getAttribute('display') === 'none' });
  return {
    g,
    dom: { faces, hit: g.querySelector(':scope > [data-hit]'), pins, list, wipe, order: '', first: [...(faces?.querySelectorAll(':scope > [data-fk]') ?? [])] },
  };
}

/** Find the elements of every wall under `root`: the `data-walls` group, and the lifted wall and its shadow when there are any. */
export function indexWalls(root: ParentNode): TurnIndex | null {
  const walls = root.querySelector('[data-walls]');
  if (!walls) return null;
  const byId = new Map<string, Entry>();
  for (const g of walls.querySelectorAll(':scope > [data-wall-id]')) byId.set(g.getAttribute('data-wall-id')!, indexWall(g));
  const dividers: TurnIndex['dividers'] = new Map();
  for (const g of walls.querySelectorAll(':scope > [data-divider]')) {
    const [side, end, top] = ['side', 'end', 'top'].map((k) => g.querySelector(`[data-slab="${k}"]`)!);
    dividers.set(g.getAttribute('data-divider')!, { g, side: side!, end: end!, top: top! });
  }
  const one = (sel: string) => {
    const g = root.querySelector(sel);
    return g ? indexWall(g) : null;
  };
  return {
    walls,
    byId,
    dividers,
    lift: one('[data-layer="lift"] [data-wall-id]'),
    shadow: one('[data-shadow] [data-wall-id]'),
    order: '',
    flat: true,
    first: [...walls.querySelectorAll(':scope > [data-wall-id], :scope > [data-divider]')],
  };
}

/**
 * Put `els` at the end of `parent` in this order, moving only the ones out of place. Two walls swapping depth
 * moves one element; re-appending them all made the browser restyle and lay out the whole map on most turn frames.
 */
function arrange(parent: Element, els: Element[]): void {
  let next: Element | null = null;
  for (let i = els.length - 1; i >= 0; i--) {
    const el = els[i]!;
    if (el.nextElementSibling !== next) parent.insertBefore(el, next);
    next = el;
  }
}

const pointsOf = (f: Face) => f.pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

function writeWall({ dom }: Entry, { wall, faces }: PlacedWall, flat: boolean, reorder: boolean): void {
  let order = '';
  // One blend axis for the whole wall, found once per frame and only when it has individual faces.
  let axis: [Pt, Pt] | undefined;
  const wallAxis = () => (axis ??= blendAxis(faces));
  for (const f of faces) {
    const w = dom.wipe.get(f.key);
    if (w) {
      if (f.hidden !== w.hidden) {
        if (f.hidden) w.el.setAttribute('display', 'none');
        else w.el.removeAttribute('display');
        w.hidden = f.hidden ?? false;
      }
      if (!f.hidden) w.el.setAttribute('points', pointsOf(f));
    }
    const fd = dom.list.get(f.key);
    if (!fd) continue;
    // Hidden faces too, so none is left flat when the turn ends.
    if (!f.cap && fd.ind) writeInd(fd, fd.ind, flat, wallAxis);
    if (f.hidden) {
      if (!fd.hidden) {
        fd.g.setAttribute('display', 'none');
        fd.hidden = true;
      }
      continue;
    }
    if (fd.hidden) {
      fd.g.removeAttribute('display');
      fd.hidden = false;
    }
    order += `${f.key} `;
    const p = pointsOf(f);
    for (const el of fd.polys) el.setAttribute('points', p);
    for (const t of fd.tops) {
      if (t.w) t.el.setAttribute('points', weightedPoints(t.w, f.pts));
      else if (t.runs) t.el.setAttribute('d', pathOf(t.runs, t.closed, f.pts));
    }
    fd.outline?.setAttribute('d', edgePath(f.pts, f.soft));
    if (!f.hidden)
      for (const { el, tones } of fd.tones) {
        const tone = sideTone(tones, f.pts);
        el.setAttribute('fill', tone);
        if (el.hasAttribute('stroke')) el.setAttribute('stroke', tone);
      }
    for (const sh of fd.shapes) sh.el.setAttribute('points', shapePoints(f.pts, sh.uv));
    for (const b of fd.bands) {
      const q = pointsOf({ ...f, pts: bandQuad(f.pts, b.t0, b.t1) });
      for (const el of b.polys) el.setAttribute('points', q);
    }
    if (!f.cap && fd.ink) {
      const right = facesRight(f);
      if (right !== fd.right || fd.flat !== flat) {
        fd.right = right;
        fd.flat = flat;
        if (flat) {
          const st = flatStyle(fd.ink, right);
          fd.thin?.setAttribute('fill', st.main);
          fd.thin?.setAttribute('fill-opacity', String(st.mainOpacity));
          fd.dense?.setAttribute('display', 'none');
          fd.other?.setAttribute('fill', st.other);
          fd.other?.setAttribute('fill-opacity', String(st.otherOpacity));
          fd.other?.removeAttribute('mask');
        } else {
          const st = faceStyle(fd.ink, right);
          fd.thin?.setAttribute('fill', st.thin);
          fd.thin?.removeAttribute('fill-opacity');
          fd.dense?.removeAttribute('display');
          fd.dense?.setAttribute('fill', st.dense);
          fd.dense?.setAttribute('mask', st.denseMask);
          fd.other?.setAttribute('fill', st.other);
          fd.other?.removeAttribute('fill-opacity');
          fd.other?.setAttribute('mask', st.otherMask);
        }
      }
    }
  }
  // Back to front: faces are sorted by depth already.
  if (reorder && dom.faces && order !== dom.order) {
    dom.order = order;
    arrange(dom.faces, faces.flatMap((f) => (f.hidden ? [] : (dom.list.get(f.key)?.g ?? []))));
  }
  dom.hit?.setAttribute('d', wall.prism.cap);
  wall.iso.pins.forEach((p, i) => dom.pins.get(i)?.setAttribute('transform', `translate(${p[0]} ${p[1]})`));
}

/**
 * An individual-view face: flat frames fill the holder's ink at 77 % with no mask; the rest frame puts the
 * blend and the dot mask back, its gradient running along the wall's axis.
 */
function writeInd(fd: FaceDom, ind: NonNullable<FaceDom['ind']>, flat: boolean, wallAxis: () => [Pt, Pt]): void {
  if (flat) {
    if (fd.flat) return;
    fd.flat = true;
    ind.el.setAttribute('fill', ind.flat);
    ind.el.setAttribute('fill-opacity', '0.77');
    ind.el.removeAttribute('mask');
    return;
  }
  fd.flat = false;
  ind.el.setAttribute('fill', ind.fill);
  ind.el.removeAttribute('fill-opacity');
  ind.el.setAttribute('mask', 'url(#ht-dots)');
  if (ind.grad) {
    const [[x1, y1], [x2, y2]] = wallAxis();
    ind.grad.setAttribute('x1', String(x1));
    ind.grad.setAttribute('y1', String(y1));
    ind.grad.setAttribute('x2', String(x2));
    ind.grad.setAttribute('y2', String(y2));
  }
}

/** Write a frame: `placed` must come from `placeWall(w, view, { all: true })`. `reorder: false` leaves the DOM order alone. */
export function writeTurn(ix: TurnIndex, placed: PlacedWall[], view: View3, reorder = true, dividers: readonly Divider[] = []): void {
  for (const pw of placed) {
    const entry = ix.byId.get(pw.wall.id);
    if (entry) writeWall(entry, pw, ix.flat, reorder);
    if (ix.lift && ix.lift.g.getAttribute('data-wall-id') === pw.wall.id) writeWall(ix.lift, pw, ix.flat, reorder);
    if (ix.shadow && ix.shadow.g.getAttribute('data-wall-id') === pw.wall.id) writeWall(ix.shadow, pw, ix.flat, reorder);
  }
  if (dividers.length > 0) {
    for (const [id, d] of dividerPaths(dividers, placed, view)) {
      const el = ix.dividers.get(id);
      el?.side.setAttribute('d', d.side);
      el?.end.setAttribute('d', d.end);
      el?.top.setAttribute('d', d.top);
    }
  }
  if (!reorder) return;
  const sorted = withDividers(paintOrder(placed.map((p) => p.wall), view), dividers);
  const order = sorted.map((s) => ('wall' in s ? s.wall.id : s.divider.id)).join(' ');
  if (order !== ix.order) {
    ix.order = order;
    arrange(ix.walls, sorted.flatMap((s) => ('wall' in s ? ix.byId.get(s.wall.id)?.g : ix.dividers.get(s.divider.id)?.g) ?? []));
  }
}

/** Put the DOM back in the order React last drew it, so React's own moves at the settle start from a known place. */
export function restoreOrder(ix: TurnIndex): void {
  for (const e of [...ix.byId.values(), ix.lift]) if (e?.dom.order && e.dom.faces) for (const el of e.dom.first) e.dom.faces.appendChild(el);
  if (ix.order) for (const el of ix.first) ix.walls.appendChild(el);
}
