import type { Pt } from './iso';

/** Corners of two different walls closer than this (plan units) are the same corner. Walls are ~5 thick. */
const SEAM_TOL = 1;

const round1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * Plastic draws touching walls as separate outlines whose shared ends miss by a few tenths. Extruded,
 * that leaves a step and a notch in the wall tops where they meet. This moves each such pair (or
 * cluster) of corners onto their mean, so neighbouring walls join flush. Corners of the same wall are
 * never merged with each other, and corners that match no other wall are left exactly as they were.
 */
export function joinSeams(walls: Pt[][], tol = SEAM_TOL): Pt[][] {
  const nodes = walls.flatMap((poly, w) => poly.map((p, i) => ({ w, i, p })));
  const parent = nodes.map((_, k) => k);
  const find = (k: number): number => (parent[k] === k ? k : (parent[k] = find(parent[k]!)));
  for (let a = 0; a < nodes.length; a++) {
    for (let b = a + 1; b < nodes.length; b++) {
      const na = nodes[a]!;
      const nb = nodes[b]!;
      if (na.w === nb.w) continue;
      if (Math.abs(na.p[0] - nb.p[0]) > tol || Math.abs(na.p[1] - nb.p[1]) > tol) continue;
      if (Math.hypot(na.p[0] - nb.p[0], na.p[1] - nb.p[1]) <= tol) parent[find(a)] = find(b);
    }
  }
  const groups = new Map<number, typeof nodes>();
  nodes.forEach((n, k) => groups.set(find(k), [...(groups.get(find(k)) ?? []), n]));

  const out = walls.map((poly) => poly.map((p): Pt => [p[0], p[1]]));
  for (const members of groups.values()) {
    if (new Set(members.map((m) => m.w)).size < 2) continue;
    // A closed outline repeats its first corner; count each distinct corner once.
    const distinct = [...new Map(members.map((m) => [`${m.w}:${m.p[0]},${m.p[1]}`, m.p])).values()];
    const at: Pt = [
      round1(distinct.reduce((s, p) => s + p[0], 0) / distinct.length),
      round1(distinct.reduce((s, p) => s + p[1], 0) / distinct.length),
    ];
    for (const m of members) out[m.w]![m.i] = [at[0], at[1]];
  }
  return out;
}
