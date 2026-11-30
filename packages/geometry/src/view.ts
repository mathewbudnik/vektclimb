import { distToSeg, type Pt } from './iso';

/** Plan rotation in radians. The map default is π/4. */
export type View3 = { angle: number };

export type Part = { kind: 'block'; poly: Pt[] } | { kind: 'rib'; line: Pt[] };

/** `pts` are screen coordinates. Larger `depth` draws later; buried stubs use -Infinity. */
export type Face = {
  pts: Pt[];
  shade: number;
  depth: number;
  cap: boolean;
  buried?: boolean;
  /** Names the face within its wall, the same at every angle: part index, then edge (`c` for a cap). */
  key: string;
  /** Turned away from the viewer. Only present when asked for with `all`. */
  hidden?: boolean;
  /** The floor of the channel between two ribs (a cap, drawn like a floor zone). */
  floor?: boolean;
};

const C30 = Math.cos(Math.PI / 6);
const CENTRE: Pt = [500, 300];
const RIB_HALF = 1.8;
const RIB_PIECE = 22;
const RIB_KNEE = 0.28;
const RIB_RISE = 16;
/** How far a rib's face hangs below its top, relative to the plain beam: 1.2 is 20% deeper, never below the floor. */
const RIB_DROP = 1.2;
const ribTop = (height: number, f: number) => height + RIB_RISE * f;
const ribUnder = (height: number, f: number) => Math.max(0, ribTop(height, f) - RIB_DROP * (ribTop(height, f) - (height + 2) * f));
const STUB = 7;

/** Rotates the plan about the frame centre, then applies the iso formula. */
export function projector(view: View3): (x: number, y: number, z?: number) => Pt {
  const c = Math.cos(view.angle);
  const s = Math.sin(view.angle);
  return (x, y, z = 0) => {
    const dx = x - CENTRE[0];
    const dy = y - CENTRE[1];
    const X = dx * c - dy * s;
    const Y = dx * s + dy * c;
    return [(X - Y) * C30, (X + Y) * 0.62 - z];
  };
}

/** Painter's depth of a plan point: its screen y at z = 0. Larger is nearer, draw later. */
export function depthAt(view: View3, x: number, y: number): number {
  return projector(view)(x, y, 0)[1];
}

export function wallParts(wall: { polyline: Pt[]; parts?: Part[] | null }): Part[] {
  return wall.parts ?? [{ kind: 'block', poly: wall.polyline }];
}

/**
 * The point on a wall's parts nearest a climb's pin: a rib's line or a block's outline. Pins on
 * walls with parts go here instead of the outer outline, so each climb sits on the rib it is on.
 */
export function snapToParts(pin: Pt, parts: Part[]): Pt {
  const [x, y] = pinOnParts(pin, parts, 0);
  return [x, y];
}

/**
 * Where a climb's mark goes on a wall with parts, in plan units: the nearest point on a rib or block,
 * at the middle of the face there. A block's face runs from the floor to `height`; a rib's rises off
 * the floor toward its middle, so its mark rises with it.
 */
export function pinOnParts(pin: Pt, parts: Part[], height: number): [number, number, number] {
  let best = { d: Infinity, q: pin, z: height / 2 };
  for (const part of parts) {
    const pts = part.kind === 'block' ? [...part.poly, part.poly[0]!] : part.line;
    const lens = pts.slice(1).map((b, i) => Math.hypot(b[0] - pts[i]![0], b[1] - pts[i]![1]));
    const total = lens.reduce((a, b) => a + b, 0) || 1;
    let run = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const s = distToSeg(pin, pts[i]!, pts[i + 1]!);
      if (s.d < best.d) {
        let z = height / 2;
        if (part.kind === 'rib') {
          const f = (run + Math.hypot(s.q[0] - pts[i]![0], s.q[1] - pts[i]![1])) / total;
          const k = Math.min(1, f / RIB_KNEE, (1 - f) / RIB_KNEE);
          z = (ribUnder(height, k) + ribTop(height, k)) / 2;
        }
        best = { d: s.d, q: s.q, z };
      }
      run += lens[i]!;
    }
  }
  return [best.q[0], best.q[1], best.z];
}

function blockFaces(poly: Pt[], height: number, view: View3, part: number, all: boolean): Face[] {
  const p = projector(view);
  const ring = [...poly, poly[0]!];
  const v = ring.map(([x, y]) => p(x, y));
  let area2 = 0;
  for (let i = 0; i < v.length - 1; i++) area2 += v[i]![0] * v[i + 1]![1] - v[i + 1]![0] * v[i]![1];
  const turn = area2 >= 0 ? 1 : -1;

  const out: Face[] = [];
  for (let i = 0; i < ring.length - 1; i++) {
    const a = ring[i]!;
    const b = ring[i + 1]!;
    const A = v[i]!;
    const B = v[i + 1]!;
    const ex = B[0] - A[0];
    const ey = B[1] - A[1];
    const len = Math.hypot(ex, ey);
    if (!len) continue;
    // a face shows when its floor edge runs the way that puts the outside toward the viewer
    const hidden = (turn * -ex) / len <= 1e-3;
    if (hidden && !all) continue;
    out.push({
      pts: [A, B, p(b[0], b[1], height), p(a[0], a[1], height)],
      shade: Math.min(1, Math.max(0, 0.5 - ((turn * -ey) / len) * 0.5)),
      depth: depthAt(view, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2),
      cap: false,
      key: `${part}.${i}`,
      ...(hidden && { hidden }),
    });
  }
  // the sketch sorts the cap with the whole block; sit it just after the nearest visible face
  const capDepth = out.length ? Math.max(...out.filter((f) => !f.hidden).map((f) => f.depth)) + 0.05 : 0;
  out.push({ pts: poly.map(([x, y]) => p(x, y, height)), shade: 1, depth: capDepth, cap: true, key: `${part}.c` });
  return out;
}

function ribFaces(line: Pt[], height: number, view: View3, part: number, bury = true): Face[] {
  const p = projector(view);
  const seg: Pt[] = [];
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]!;
    const b = line[i + 1]!;
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / RIB_PIECE));
    for (let k = 0; k < n; k++) seg.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  seg.push(line[line.length - 1]!);
  // a repeated point is a zero-length piece with no direction: drop it
  for (let i = seg.length - 1; i > 0; i--) if (Math.hypot(seg[i]![0] - seg[i - 1]![0], seg[i]![1] - seg[i - 1]![1]) < 1e-9) seg.splice(i, 1);
  if (seg.length < 2) return [];

  const cumulative = () => {
    const L = [0];
    for (let i = 1; i < seg.length; i++) L.push(L[i - 1]! + Math.hypot(seg[i]![0] - seg[i - 1]![0], seg[i]![1] - seg[i - 1]![1]));
    return L;
  };

  // extra vertices at both knees of the trapezoid profile
  const Lc = cumulative();
  const total = Lc[Lc.length - 1]!;
  for (const t of [RIB_KNEE * total, (1 - RIB_KNEE) * total]) {
    const i = Lc.findIndex((l) => l > t);
    if (i > 0 && Lc[i]! - t > 0.5 && t - Lc[i - 1]! > 0.5) {
      const f = (t - Lc[i - 1]!) / (Lc[i]! - Lc[i - 1]!);
      const a = seg[i - 1]!;
      const b = seg[i]!;
      seg.splice(i, 0, [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
      Lc.splice(i, 0, t);
    }
  }

  const L = cumulative();
  const T = L[L.length - 1]!;
  const V = seg.map((pt, i) => {
    const a = seg[Math.max(0, i - 1)]!;
    const b = seg[Math.min(seg.length - 1, i + 1)]!;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const d: Pt = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const s = L[i]! / T;
    const f = Math.min(1, s / RIB_KNEE, (1 - s) / RIB_KNEE);
    return {
      l: [pt[0] - d[1] * RIB_HALF, pt[1] + d[0] * RIB_HALF] as Pt,
      r: [pt[0] + d[1] * RIB_HALF, pt[1] - d[0] * RIB_HALF] as Pt,
      top: ribTop(height, f),
      under: ribUnder(height, f),
    };
  });

  // a short first or last piece is buried in the wall it grows from: draw it first
  const buried = (i: number) =>
    bury &&
    (i === 0 || i === V.length - 2) && Math.hypot(seg[i + 1]![0] - seg[i]![0], seg[i + 1]![1] - seg[i]![1]) < STUB;

  const out: Face[] = [];
  for (let i = 0; i < V.length - 1; i++) {
    const A = V[i]!;
    const B = V[i + 1]!;
    const bur = buried(i);
    const dm = (k: 'l' | 'r') => (bur ? -Infinity : depthAt(view, (A[k][0] + B[k][0]) / 2, (A[k][1] + B[k][1]) / 2));
    for (const k of ['l', 'r'] as const) {
      out.push({
        pts: [p(A[k][0], A[k][1], A.under), p(B[k][0], B[k][1], B.under), p(B[k][0], B[k][1], B.top), p(A[k][0], A[k][1], A.top)],
        shade: k === 'l' ? 0.2 : 0.7,
        depth: dm(k),
        cap: false,
        key: `${part}.${i}${k}`,
        ...(bur && { buried: true }),
      });
    }
    out.push({
      pts: [p(A.l[0], A.l[1], A.top), p(B.l[0], B.l[1], B.top), p(B.r[0], B.r[1], B.top), p(A.r[0], A.r[1], A.top)],
      shade: 1,
      depth: bur ? -Infinity : Math.max(dm('l'), dm('r')) + 0.05,
      cap: true,
      key: `${part}.${i}c`,
      ...(bur && { buried: true }),
    });
  }
  return out;
}

function insidePoly(p: Pt, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((p[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) inside = !inside;
  }
  return inside;
}

/** Cuts each end of a line that lies inside a block back to where the line leaves it. Unchanged lines come back as the same array. */
function trimToBlocks(line: Pt[], blocks: Pt[][]): Pt[] {
  const inBlock = (p: Pt) => blocks.some((b) => insidePoly(p, b));
  const trimStart = (l: Pt[]): Pt[] => {
    if (!inBlock(l[0]!)) return l;
    const k = l.findIndex((p) => !inBlock(p));
    if (k <= 0) return l;
    let lo = l[k - 1]!;
    let hi = l[k]!;
    for (let n = 0; n < 24; n++) {
      const mid: Pt = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
      if (inBlock(mid)) lo = mid;
      else hi = mid;
    }
    return [hi, ...l.slice(k)];
  };
  const out = [...trimStart([...trimStart(line)].reverse())].reverse();
  return out.length === line.length && out.every((p, i) => p === line[i]) ? line : out;
}

const DECK_PIECES = 24;

/** A point `s` (0..1) of the way along a line, by length. */
function along(line: Pt[], s: number): Pt {
  const lens = line.slice(1).map((b, i) => Math.hypot(b[0] - line[i]![0], b[1] - line[i]![1]));
  let t = s * lens.reduce((a, b) => a + b, 0);
  for (let i = 0; i < lens.length; i++) {
    if (t <= lens[i]! || i === lens.length - 1) {
      const f = lens[i]! ? Math.min(1, t / lens[i]!) : 0;
      const a = line[i]!;
      const b = line[i + 1]!;
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
    t -= lens[i]!;
  }
  return line[line.length - 1]!;
}

/**
 * Two ribs make a channel: a floor joins their bottoms along the whole span, rising and falling with
 * them, so the arch reads as a box with an open top. It draws before everything else in the wall.
 */
function deckFaces(a: Pt[], b: Pt[], height: number, view: View3): Face[] {
  const p = projector(view);
  const d = (u: Pt, v: Pt) => Math.hypot(u[0] - v[0], u[1] - v[1]);
  const B = d(a[0]!, b[0]!) + d(a[a.length - 1]!, b[b.length - 1]!) <= d(a[0]!, b[b.length - 1]!) + d(a[a.length - 1]!, b[0]!) ? b : [...b].reverse();
  // one outline: along one rib's bottom, back along the other's, so the platform has no seams
  const ss = Array.from({ length: DECK_PIECES + 1 }, (_, k) => k / DECK_PIECES);
  const z = (s: number) => ribUnder(height, Math.min(1, s / RIB_KNEE, (1 - s) / RIB_KNEE));
  const side = (line: Pt[]) => ss.map((s) => {
    const q = along(line, s);
    return p(q[0], q[1], z(s));
  });
  const c = along(a, 0.5);
  const c2 = along(B, 0.5);
  return [{
    pts: [...side(a), ...side(B).reverse()],
    shade: 1,
    depth: -1e6 + depthAt(view, (c[0] + c2[0]) / 2, (c[1] + c2[1]) / 2),
    cap: true,
    floor: true,
    key: 'd',
  }];
}

/**
 * Faces for every part of a wall at this view, sorted back to front. `all` keeps the sides turned
 * away from the viewer, flagged `hidden`, so a caller can keep an element for each while turning.
 */
export function buildFaces(parts: Part[], height: number, view: View3, opts: { all?: boolean } = {}): Face[] {
  const all = opts.all ?? false;
  const blocks = parts.flatMap((part) => (part.kind === 'block' ? [part.poly] : []));
  // a rib that starts inside a block starts at that block's face instead, so no stub pokes out of it
  const lines = parts.map((part) => (part.kind === 'rib' ? trimToBlocks(part.line, blocks) : null));
  const faces = parts.flatMap((part, i) =>
    part.kind === 'block'
      ? blockFaces(part.poly, height, view, i, all)
      : ribFaces(lines[i]!, height, view, i, lines[i] === part.line),
  );
  const ribs = lines.flatMap((line) => (line ? [line] : []));
  if (ribs.length === 2) faces.push(...deckFaces(ribs[0]!, ribs[1]!, height, view));
  return faces.sort((a, b) => (a.depth < b.depth ? -1 : a.depth > b.depth ? 1 : 0));
}
