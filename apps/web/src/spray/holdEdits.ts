// The hold editor's state and every edit to it, as pure functions. Holds are immutable arrays, so an undo snapshot is a pointer.
// An edit the server would refuse (crossing outline, too small, too big, too many points) returns the same state object.
import {
  SPRAY_HOLDS_MAX,
  SPRAY_HOLD_DEFAULT_RADIUS,
  SPRAY_HOLD_POINTS_MAX,
  SPRAY_HOLD_POINTS_MIN,
  centroid,
  checkHold,
  fromPx,
  holdAt,
  moveBy,
  pointInPolygon,
  ringAt,
  roundCoord,
  scaleAbout,
  toPx,
  type PhotoSize,
  type Pt,
  type SprayHold,
  type SprayHoldSet,
} from '@vekt/shared';
import type { Target } from './gesture';

export const UNDO_DEPTH = 100;
export const COALESCE_MS = 400;
/** Handles and taps reach this far on screen: the radius of a 44 px target. */
export const HANDLE_RADIUS_PX = 22;

/** What the editor needs of a saved set (a SprayHoldSet fits). */
export type HoldSetLike = Pick<SprayHoldSet, 'width' | 'height' | 'version'> & { holds: SprayHold[] };

export type EditState = {
  holds: SprayHold[];
  selected: string | null;
  point: number | null;
  past: SprayHold[][];
  future: SprayHold[][];
  savedHolds: SprayHold[];
  version: number;
  lastRadiusPx: number;
  /** The last hold move and when (ms), so a held arrow key or a run of nudges is one undo step. */
  lastMove: { id: string; at: number } | null;
};

export type EditAction =
  | { type: 'place'; at: Pt; id: string }
  | { type: 'select'; id: string | null }
  | { type: 'selectPoint'; index: number | null }
  | { type: 'moveHold'; id: string; dx: number; dy: number; /** ms; moves of one hold within COALESCE_MS of each other share an undo step */ at?: number }
  | { type: 'movePoint'; id: string; index: number; to: Pt }
  | { type: 'addPoint'; id: string; afterIndex: number }
  | { type: 'removePoint' }
  | { type: 'scale'; factor: number }
  | { type: 'delete' }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'load'; set: HoldSetLike }
  | { type: 'restore'; holds: SprayHold[]; baseVersion?: number }
  | { type: 'markSaved'; version: number };

const defaultRadius = (photo: PhotoSize) => SPRAY_HOLD_DEFAULT_RADIUS * Math.min(photo.width, photo.height);

export function initEdit(set: HoldSetLike): EditState {
  const photo = { width: set.width, height: set.height };
  return { holds: set.holds, selected: null, point: null, past: [], future: [], savedHolds: set.holds, version: set.version, lastRadiusPx: defaultRadius(photo), lastMove: null };
}

export const isDirty = (s: EditState): boolean => s.holds !== s.savedHolds && JSON.stringify(s.holds) !== JSON.stringify(s.savedHolds);

/** Holds added, changed or removed against the saved set. */
export function changeCount(s: EditState): number {
  if (s.holds === s.savedHolds) return 0;
  const saved = new Map(s.savedHolds.map((h) => [h.id, JSON.stringify(h.points)]));
  let n = 0;
  for (const h of s.holds) {
    const was = saved.get(h.id);
    if (was === undefined || was !== JSON.stringify(h.points)) n++;
    saved.delete(h.id);
  }
  return n + saved.size;
}

const meanRadiusPx = (points: Pt[], photo: PhotoSize): number => {
  const [cx, cy] = toPx(centroid(points, photo), photo);
  const px = points.map((p) => toPx(p, photo));
  return px.reduce((sum, p) => sum + Math.hypot(p[0] - cx, p[1] - cy), 0) / px.length;
};

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** `next` becomes the working set as one undo step. */
function commit(s: EditState, holds: SprayHold[], extra: Partial<EditState> = {}): EditState {
  return { ...s, lastMove: null, ...extra, holds, past: [...s.past, s.holds].slice(-UNDO_DEPTH), future: [] };
}

const replace = (s: EditState, id: string, points: Pt[]): SprayHold[] => s.holds.map((h) => (h.id === id ? { id, points } : h));

export function edit(s: EditState, a: EditAction, photo: PhotoSize): EditState {
  const hold = (id: string | null) => (id === null ? undefined : s.holds.find((h) => h.id === id));
  switch (a.type) {
    case 'place': {
      if (s.holds.length >= SPRAY_HOLDS_MAX || hold(a.id)) return s;
      const r = s.lastRadiusPx;
      const [px, py] = toPx(a.at, photo);
      // Slide the centre inward so the whole ring fits on the photo and stays round.
      const cx = Math.min(Math.max(px, r), Math.max(r, photo.width - r));
      const cy = Math.min(Math.max(py, r), Math.max(r, photo.height - r));
      const points = ringAt(fromPx([cx, cy], photo), r, photo);
      if (checkHold(points, photo)) return s;
      return commit(s, [...s.holds, { id: a.id, points }], { selected: a.id, point: null });
    }
    case 'select': {
      if (a.id !== null && !hold(a.id)) return s;
      return s.selected === a.id && s.point === null ? s : { ...s, selected: a.id, point: null };
    }
    case 'selectPoint': {
      const h = hold(s.selected);
      if (!h) return s;
      const point = a.index !== null && a.index >= 0 && a.index < h.points.length ? a.index : null;
      return s.point === point ? s : { ...s, point };
    }
    case 'moveHold': {
      const h = hold(a.id);
      if (!h) return s;
      const points = moveBy(h.points, a.dx, a.dy);
      if (points.every((p, i) => p[0] === h.points[i]![0] && p[1] === h.points[i]![1]) || checkHold(points, photo)) return s;
      const moved = a.at === undefined ? null : { id: a.id, at: a.at };
      if (moved && s.lastMove && s.lastMove.id === a.id && moved.at - s.lastMove.at <= COALESCE_MS && s.past.length > 0)
        return { ...s, holds: replace(s, a.id, points), selected: a.id, lastMove: moved };
      return commit(s, replace(s, a.id, points), { selected: a.id, lastMove: moved });
    }
    case 'movePoint': {
      const h = hold(a.id);
      if (!h || a.index < 0 || a.index >= h.points.length) return s;
      const to: Pt = [roundCoord(clamp01(a.to[0])), roundCoord(clamp01(a.to[1]))];
      if (to[0] === h.points[a.index]![0] && to[1] === h.points[a.index]![1]) return s;
      const points = h.points.map((p, i): Pt => (i === a.index ? to : p));
      if (checkHold(points, photo)) return s;
      return commit(s, replace(s, a.id, points), { selected: a.id, point: a.index });
    }
    case 'addPoint': {
      const h = hold(a.id);
      if (!h || h.points.length >= SPRAY_HOLD_POINTS_MAX || a.afterIndex < 0 || a.afterIndex >= h.points.length) return s;
      const p = h.points[a.afterIndex]!;
      const q = h.points[(a.afterIndex + 1) % h.points.length]!;
      const mid: Pt = [roundCoord((p[0] + q[0]) / 2), roundCoord((p[1] + q[1]) / 2)];
      const points = [...h.points.slice(0, a.afterIndex + 1), mid, ...h.points.slice(a.afterIndex + 1)];
      if (checkHold(points, photo)) return s;
      return commit(s, replace(s, a.id, points), { selected: a.id, point: a.afterIndex + 1 });
    }
    case 'removePoint': {
      const h = hold(s.selected);
      if (!h || s.point === null || h.points.length <= SPRAY_HOLD_POINTS_MIN) return s;
      const points = h.points.filter((_, i) => i !== s.point);
      if (checkHold(points, photo)) return s;
      return commit(s, replace(s, h.id, points), { point: null });
    }
    case 'scale': {
      const h = hold(s.selected);
      if (!h) return s;
      const points = scaleAbout(h.points, a.factor, photo);
      if (points.every((p, i) => p[0] === h.points[i]![0] && p[1] === h.points[i]![1]) || checkHold(points, photo)) return s;
      return commit(s, replace(s, h.id, points), { lastRadiusPx: meanRadiusPx(points, photo) });
    }
    case 'delete': {
      if (!hold(s.selected)) return s;
      return commit(s, s.holds.filter((h) => h.id !== s.selected), { selected: null, point: null });
    }
    case 'undo': {
      const holds = s.past.at(-1);
      if (!holds) return s;
      return { ...s, holds, past: s.past.slice(0, -1), future: [s.holds, ...s.future], lastMove: null, selected: holds.some((h) => h.id === s.selected) ? s.selected : null, point: null };
    }
    case 'redo': {
      const holds = s.future[0];
      if (!holds) return s;
      return { ...s, holds, past: [...s.past, s.holds].slice(-UNDO_DEPTH), future: s.future.slice(1), lastMove: null, selected: holds.some((h) => h.id === s.selected) ? s.selected : null, point: null };
    }
    case 'load':
      return initEdit(a.set);
    case 'restore':
      // The backup's own base version comes back with it, so saving it over someone else's newer holds takes the conflict prompt.
      return commit(s, a.holds, { selected: null, point: null, ...(a.baseVersion === undefined ? {} : { version: a.baseVersion }) });
    case 'markSaved':
      return { ...s, savedHolds: s.holds, version: a.version };
  }
}

/** Holds in the order a keyboard walks them: top to bottom, then left to right, by centre. */
export function selectionOrder(holds: SprayHold[], photo: PhotoSize): string[] {
  return holds
    .map((h) => ({ id: h.id, c: centroid(h.points as Pt[], photo) }))
    .sort((a, b) => a.c[1] - b.c[1] || a.c[0] - b.c[0])
    .map((h) => h.id);
}

/** A hold this small on screen (longest side, px) is moved by its body: its handles would cover it. */
const SMALL_ON_SCREEN_PX = 60;
const HANDLE_EDGE_SHARE = 0.35;

/**
 * What a finger landing at `p` (a fraction of the photo) is on. The selected hold's handles come first (the nearest of its points
 * and edge middles, each reaching min(22 screen px, 35% of the edge it sits on)), then hold bodies. A small selected hold gives
 * its body to a finger inside it.
 */
export function targetAt(holds: SprayHold[], selected: string | null, p: Pt, k: number, photo: PhotoSize): Target {
  const tol = HANDLE_RADIUS_PX / k;
  const sel = selected === null ? undefined : holds.find((h) => h.id === selected);
  if (sel) {
    const [x, y] = toPx(p, photo);
    const px = sel.points.map((q) => toPx(q, photo));
    const n = px.length;
    const edge = (i: number) => Math.hypot(px[(i + 1) % n]![0] - px[i]![0], px[(i + 1) % n]![1] - px[i]![1]);
    const xs = px.map((q) => q[0]);
    const ys = px.map((q) => q[1]);
    const small = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * k < SMALL_ON_SCREEN_PX;
    if (small && pointInPolygon(p, sel.points as Pt[], photo)) return { kind: 'hold', id: sel.id, selected: true };
    let best: Target = { kind: 'empty' };
    let bestD = Infinity;
    for (let i = 0; i < n; i++) {
      const vertexTol = Math.min(tol, HANDLE_EDGE_SHARE * Math.min(edge(i), edge((i + n - 1) % n)));
      const d = Math.hypot(px[i]![0] - x, px[i]![1] - y);
      if (d <= vertexTol && d < bestD) {
        bestD = d;
        best = { kind: 'point', id: sel.id, index: i };
      }
      const midTol = Math.min(tol, HANDLE_EDGE_SHARE * edge(i));
      const dm = Math.hypot((px[i]![0] + px[(i + 1) % n]![0]) / 2 - x, (px[i]![1] + px[(i + 1) % n]![1]) / 2 - y);
      if (dm <= midTol && dm < bestD) {
        bestD = dm;
        best = { kind: 'mid', id: sel.id, index: i };
      }
    }
    if (best.kind !== 'empty') return best;
  }
  const hit = holdAt(holds, p, photo, tol);
  return hit ? { kind: 'hold', id: hit.id, selected: hit.id === selected } : { kind: 'empty' };
}
