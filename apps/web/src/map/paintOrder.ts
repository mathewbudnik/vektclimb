// The order walls are painted in. Sorting whole walls by their centre point draws a long wall behind
// a short one it actually passes in front of (the corridor walls by Arch clipped into each other).
// Here, every pair of walls that share screen columns is compared where they overlap: the one whose
// base is nearer the viewer there is painted later. The centre-point depth breaks ties and loops.
import { wallParts, type Part, type View3 } from '@vekt/geometry';
import { project } from './geometry';
import type { Pt } from './model';

type Paintable = { id: string; polyline: Pt[]; parts?: Part[] | null; prism: { depth: number } };
type Seg = [Pt, Pt];

const SAMPLES = 16;

/** The wall's footprint on the floor (z = 0) as screen segments. */
function baseSegs(w: Paintable, proj: (x: number, y: number, z?: number) => Pt): Seg[] {
  const segs: Seg[] = [];
  for (const part of wallParts(w)) {
    const pts = part.kind === 'block' ? [...part.poly, part.poly[0]!] : part.line;
    for (let i = 0; i < pts.length - 1; i++) segs.push([proj(pts[i]![0], pts[i]![1]), proj(pts[i + 1]![0], pts[i + 1]![1])]);
  }
  return segs;
}

/** The nearest (largest screen y) point of a footprint in screen column x, or null if it misses x. */
function nearestAt(segs: Seg[], x: number): number | null {
  let best: number | null = null;
  for (const [a, b] of segs) {
    const [lo, hi] = a[0] < b[0] ? [a, b] : [b, a];
    if (x < lo[0] || x > hi[0]) continue;
    const y = hi[0] === lo[0] ? Math.max(lo[1], hi[1]) : lo[1] + ((x - lo[0]) / (hi[0] - lo[0])) * (hi[1] - lo[1]);
    if (best === null || y > best) best = y;
  }
  return best;
}

export function paintOrder<T extends Paintable>(walls: T[], view: View3): T[] {
  const proj = project(view);
  const byDepth = [...walls].sort((a, b) => a.prism.depth - b.prism.depth);
  const n = byDepth.length;
  const segs = byDepth.map((w) => baseSegs(w, proj));
  const span = segs.map((s) => {
    const xs = s.flatMap(([a, b]) => [a[0], b[0]]);
    return [Math.min(...xs), Math.max(...xs)] as const;
  });

  // after[i] holds the walls that must be painted after wall i.
  const after: number[][] = byDepth.map(() => []);
  const blockers = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const lo = Math.max(span[i]![0], span[j]![0]);
      const hi = Math.min(span[i]![1], span[j]![1]);
      if (hi <= lo) continue;
      let iFront = 0;
      let jFront = 0;
      for (let s = 1; s <= SAMPLES; s++) {
        const x = lo + ((hi - lo) * s) / (SAMPLES + 1);
        const yi = nearestAt(segs[i]!, x);
        const yj = nearestAt(segs[j]!, x);
        if (yi === null || yj === null || yi === yj) continue;
        if (yi > yj) iFront++;
        else jFront++;
      }
      if (iFront > jFront) {
        after[j]!.push(i);
        blockers[i]!++;
      } else if (jFront > iFront) {
        after[i]!.push(j);
        blockers[j]!++;
      }
    }
  }

  // Kahn's sort, taking the shallowest ready wall each time; a loop is broken at its shallowest wall.
  const done = new Array<boolean>(n).fill(false);
  const out: T[] = [];
  while (out.length < n) {
    let next = -1;
    for (let i = 0; i < n; i++) if (!done[i] && blockers[i] === 0) { next = i; break; }
    if (next === -1) next = done.indexOf(false);
    done[next] = true;
    out.push(byDepth[next]!);
    for (const k of after[next]!) blockers[k]!--;
  }
  return out;
}
