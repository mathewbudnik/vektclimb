// Where each climb's grade chip sits on its wall (owner 2026-12-11: "a lot of those icons just don't follow the wall
// cleanly"). Plastic's spots are kept only for two things: which face of the wall a climb is on, and the order the
// climbs run in. Each spot snaps to the nearest point of the wall's outline (or its rib), then the climbs on one
// outline are spread evenly over the stretch Plastic gave them, left to right as Plastic has them. A rule, not
// hand-placed points: a new set from the Plastic sync lands cleanly with no edits.
import type { Part } from '@vekt/geometry';
import type { Pt } from './model';

/** Plan units the chips keep between them at least, when their outline is long enough. */
export const MIN_GAP = 9;

type Path = { pts: Pt[]; lens: number[]; total: number; ring: boolean };

function pathOf(part: Part): Path {
  const ring = part.kind === 'block';
  const pts = ring ? [...part.poly, part.poly[0]!] : part.line;
  const lens = pts.slice(1).map((b, i) => Math.hypot(b[0] - pts[i]![0], b[1] - pts[i]![1]));
  return { pts, lens, total: lens.reduce((a, b) => a + b, 0), ring };
}

/** The nearest point of `path` to `p`, as a distance along the path, and how far off it `p` was. */
function snap(p: Pt, path: Path): { s: number; d: number } {
  let best = { s: 0, d: Infinity };
  let run = 0;
  for (let i = 0; i < path.lens.length; i++) {
    const a = path.pts[i]!;
    const b = path.pts[i + 1]!;
    const len = path.lens[i]!;
    const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (len * len)));
    const q: Pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
    if (d < best.d) best = { s: run + t * len, d };
    run += len;
  }
  return best;
}

/** The point `s` along the path (wrapped on a ring). */
export function pointAt(path: Path, s: number): Pt {
  let left = path.ring ? ((s % path.total) + path.total) % path.total : Math.max(0, Math.min(path.total, s));
  for (let i = 0; i < path.lens.length; i++) {
    const len = path.lens[i]!;
    if (left <= len || i === path.lens.length - 1) {
      const a = path.pts[i]!;
      const b = path.pts[i + 1]!;
      const t = len === 0 ? 0 : Math.min(1, left / len);
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    left -= len;
  }
  return path.pts[0]!;
}

/**
 * Spread positions `s` (one path) evenly over the stretch they cover, keeping their order. On a ring the stretch
 * opens at the widest gap, so it never wraps round the back of the wall. Returns the new positions by input index.
 */
export function spread(ss: number[], total: number, ring: boolean): number[] {
  const n = ss.length;
  if (n <= 1) return [...ss];
  const order = ss.map((s, i) => ({ s, i })).sort((a, b) => a.s - b.s || a.i - b.i);
  let start = 0;
  if (ring) {
    // The widest gap between neighbours (the wrap-around one included) is where the run opens.
    let widest = -1;
    for (let k = 0; k < n; k++) {
      const gap = k === 0 ? order[0]!.s + total - order[n - 1]!.s : order[k]!.s - order[k - 1]!.s;
      if (gap > widest) {
        widest = gap;
        start = k;
      }
    }
  }
  // Unwrapped: the ones past the ring's seam carry on beyond `total`.
  const run = [...order.slice(start), ...order.slice(0, start)].map((o) => ({ ...o, s: o.s < order[start]!.s ? o.s + total : o.s }));
  const first = run[0]!.s;
  const last = run[n - 1]!.s;
  let a = first;
  let span = last - first;
  // Too tight to read: widen the stretch about its middle, as far as the outline allows.
  const want = Math.min(MIN_GAP * (n - 1), ring ? total * 0.9 : total);
  if (span < want) {
    const mid = (first + last) / 2;
    a = mid - want / 2;
    span = want;
    if (!ring) a = Math.max(0, Math.min(total - span, a));
  }
  const out = new Array<number>(n);
  run.forEach((o, k) => {
    out[o.i] = a + (span * k) / (n - 1);
  });
  return out;
}

/**
 * Each pin moved onto its wall: `plan[i]` is climb i's Plastic spot in plan units, and the result's i is where its
 * chip goes (plan units), with the part it sits on. Pins stay paired with their climbs by index.
 */
export function placePins(plan: Pt[], parts: Part[]): { at: Pt; part: number }[] {
  const paths = parts.map(pathOf);
  if (paths.length === 0 || plan.length === 0) return plan.map((at) => ({ at, part: -1 }));
  const snapped = plan.map((p) => {
    let best = { part: 0, s: 0, d: Infinity };
    paths.forEach((path, part) => {
      const hit = snap(p, path);
      if (hit.d < best.d) best = { part, ...hit };
    });
    return best;
  });
  const out = plan.map((at) => ({ at, part: -1 }));
  paths.forEach((path, part) => {
    const mine = snapped.flatMap((s, i) => (s.part === part ? [{ s: s.s, i }] : []));
    if (mine.length === 0) return;
    const even = spread(mine.map((m) => m.s), path.total, path.ring);
    mine.forEach((m, k) => {
      out[m.i] = { at: pointAt(path, even[k]!), part };
    });
  });
  return out;
}
