import type { Pt } from './iso';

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
};

const C30 = Math.cos(Math.PI / 6);
const CENTRE: Pt = [500, 300];
const RIB_HALF = 2.4;
const RIB_PIECE = 22;
const RIB_KNEE = 0.28;
const RIB_RISE = 16;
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

function ribFaces(line: Pt[], height: number, view: View3, part: number): Face[] {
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
      top: height + RIB_RISE * f,
      under: (height + 2) * f,
    };
  });

  // a short first or last piece is buried in the wall it grows from: draw it first
  const buried = (i: number) =>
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

/**
 * Faces for every part of a wall at this view, sorted back to front. `all` keeps the sides turned
 * away from the viewer, flagged `hidden`, so a caller can keep an element for each while turning.
 */
export function buildFaces(parts: Part[], height: number, view: View3, opts: { all?: boolean } = {}): Face[] {
  const all = opts.all ?? false;
  const faces = parts.flatMap((part, i) =>
    part.kind === 'block' ? blockFaces(part.poly, height, view, i, all) : ribFaces(part.line, height, view, i),
  );
  return faces.sort((a, b) => (a.depth < b.depth ? -1 : a.depth > b.depth ? 1 : 0));
}
