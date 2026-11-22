export type Pt = [number, number];

const COS30 = Math.cos(Math.PI / 6);
const SIN30 = 0.5;

export function isoProject([x, y, z]: [number, number, number]): Pt {
  return [(x - y) * COS30, (x + y) * SIN30 - z];
}

export interface IsoWall {
  footprint: string;
  face: string;
  cap: string;
  pins: Pt[];
  labelAnchor: Pt;
  bbox: [number, number, number, number];
}

const r1 = (n: number) => Math.round(n * 10) / 10 + 0; // + 0 turns -0 into 0

export function distToSeg(p: Pt, a: Pt, b: Pt): { d: number; q: Pt; side: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  const q: Pt = [a[0] + t * dx, a[1] + t * dy];
  return { d: Math.hypot(p[0] - q[0], p[1] - q[1]), q, side: dx * (p[1] - a[1]) - dy * (p[0] - a[0]) };
}

function rdp(pts: Pt[], tol: number): Pt[] {
  if (pts.length < 3) return pts;
  const first = pts[0]!;
  const last = pts[pts.length - 1]!;
  let idx = -1;
  let max = tol;
  for (let i = 1; i < pts.length - 1; i++) {
    const { d } = distToSeg(pts[i]!, first, last);
    if (d > max) {
      max = d;
      idx = i;
    }
  }
  if (idx < 0) return [first, last];
  return [...rdp(pts.slice(0, idx + 1), tol).slice(0, -1), ...rdp(pts.slice(idx), tol)];
}

/** Ramer–Douglas–Peucker simplification, same default tolerance as buildIsoWall. */
export function simplifyPolyline(pts: Pt[], tolerance = 1.5): Pt[] {
  return rdp(pts, tolerance);
}

function pathD(pts: Pt[], close = false): string {
  const d = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${r1(x)} ${r1(y)}`).join('');
  return close ? `${d}Z` : d;
}

export function buildIsoWall(
  polyline: Pt[],
  pins: Pt[],
  opts: { height: number; lean?: number; simplifyTolerance?: number },
): IsoWall {
  if (polyline.length < 2) throw new Error('buildIsoWall: polyline needs ≥2 points');
  const { height, lean = 0, simplifyTolerance = 1.5 } = opts;
  const line = rdp(polyline, simplifyTolerance);

  // Snap pins; majority side decides which way the face extrudes (ties: left, +1).
  let votes = 0;
  const snapped: Pt[] = pins.map((p) => {
    let best = { d: Infinity, q: line[0]!, side: 0 };
    for (let i = 0; i < line.length - 1; i++) {
      const s = distToSeg(p, line[i]!, line[i + 1]!);
      if (s.d < best.d) best = s;
    }
    votes += Math.sign(best.side);
    return best.q;
  });
  const side = votes < 0 ? -1 : 1;

  // Unit left-normals per segment, averaged at vertices, flipped toward the pin side.
  const segN: Pt[] = [];
  for (let i = 0; i < line.length - 1; i++) {
    const dx = line[i + 1]![0] - line[i]![0];
    const dy = line[i + 1]![1] - line[i]![1];
    const len = Math.hypot(dx, dy) || 1;
    segN.push([(-dy / len) * side, (dx / len) * side]);
  }
  const vertN = line.map((_, i): Pt => {
    const a = (segN[i - 1] ?? segN[i])!;
    const b = (segN[i] ?? segN[i - 1])!;
    const nx = a[0] + b[0];
    const ny = a[1] + b[1];
    const len = Math.hypot(nx, ny) || 1;
    return [nx / len, ny / len];
  });

  const foot = line.map(([x, y]) => isoProject([x, y, 0]));
  const capPlan = line.map(([x, y], i): Pt => [x + vertN[i]![0] * lean, y + vertN[i]![1] * lean]);
  const cap = capPlan.map(([x, y]) => isoProject([x, y, height]));
  const pinPts = snapped.map(([x, y]) => isoProject([x, y, height / 2]));

  // Arc-length midpoint of the cap.
  const lens: number[] = [];
  let total = 0;
  for (let i = 0; i < cap.length - 1; i++) {
    const a = cap[i]!;
    const b = cap[i + 1]!;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    lens.push(l);
    total += l;
  }
  let target = total / 2;
  let anchor: Pt = cap[0]!;
  for (let i = 0; i < lens.length; i++) {
    const len = lens[i]!;
    if (target <= len || i === lens.length - 1) {
      const a = cap[i]!;
      const b = cap[i + 1]!;
      const t = len === 0 ? 0 : Math.min(1, target / len);
      anchor = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      break;
    }
    target -= len;
  }

  const all = [...foot, ...cap, ...pinPts, anchor];
  const xs = all.map((p) => p[0]);
  const ys = all.map((p) => p[1]);
  return {
    footprint: pathD(foot),
    face: pathD([...foot, ...[...cap].reverse()], true),
    cap: pathD(cap),
    pins: pinPts.map(([x, y]): Pt => [r1(x), r1(y)]),
    labelAnchor: [r1(anchor[0]), r1(anchor[1])],
    bbox: [r1(Math.min(...xs)), r1(Math.min(...ys)), r1(Math.max(...xs)), r1(Math.max(...ys))],
  };
}
