// Plastic's pad outlines come in pieces: a loop left a hair open, one edge split into several bits with
// small gaps, and edges that stop short of the wall the pad runs up to. Drawn as they are, they read as
// cut off. Here pieces that touch are joined, near-loops are closed, crumbs are dropped, and each loose
// end runs on to the nearest wall when one is close.
import type { Pt } from './model';

const JOIN = 4; // ends this close are the same point
const CRUMB = 12; // a piece shorter than this, left on its own, is noise
const REACH = 80; // a loose end this close to a wall runs on to it

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const length = (l: Pt[]) => l.slice(1).reduce((s, p, i) => s + dist(p, l[i]!), 0);

function nearestOn(p: Pt, a: Pt, b: Pt): Pt {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L = dx * dx + dy * dy;
  const t = L === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
  return [a[0] + t * dx, a[1] + t * dy];
}

/** The nearest point on any wall to `p`, if one is within `REACH`. */
function wallPoint(p: Pt, walls: Pt[][]): Pt | null {
  let best: Pt | null = null;
  let d = REACH;
  for (const w of walls)
    for (let i = 0; i < w.length - 1; i++) {
      const q = nearestOn(p, w[i]!, w[i + 1]!);
      const dq = dist(p, q);
      if (dq < d) {
        d = dq;
        best = q;
      }
    }
  return best;
}

export function padEdges(lines: Pt[][], walls: Pt[][]): Pt[][] {
  const open = (l: Pt[]) => dist(l[0]!, l[l.length - 1]!) > 1e-6;
  let pieces = lines.filter((l) => l.length >= 2).map((l) => [...l]);

  // join pieces whose ends meet, until nothing more joins
  for (let joined = true; joined; ) {
    joined = false;
    for (let i = 0; i < pieces.length && !joined; i++) {
      for (let j = i + 1; j < pieces.length && !joined; j++) {
        const a = pieces[i]!;
        const b = pieces[j]!;
        if (!open(a) || !open(b)) continue;
        let m: Pt[] | null = null;
        if (dist(a[a.length - 1]!, b[0]!) <= JOIN) m = [...a, ...b];
        else if (dist(a[a.length - 1]!, b[b.length - 1]!) <= JOIN) m = [...a, ...[...b].reverse()];
        else if (dist(a[0]!, b[b.length - 1]!) <= JOIN) m = [...b, ...a];
        else if (dist(a[0]!, b[0]!) <= JOIN) m = [...[...b].reverse(), ...a];
        if (m) {
          pieces = [...pieces.slice(0, i), m, ...pieces.slice(i + 1, j), ...pieces.slice(j + 1)];
          joined = true;
        }
      }
    }
  }

  return pieces
    .filter((l) => length(l) >= CRUMB)
    .map((l) => {
      if (!open(l)) return l;
      if (dist(l[0]!, l[l.length - 1]!) <= JOIN) return [...l, l[0]!];
      const head = wallPoint(l[0]!, walls);
      const tail = wallPoint(l[l.length - 1]!, walls);
      return [...(head ? [head] : []), ...l, ...(tail ? [tail] : [])];
    });
}
