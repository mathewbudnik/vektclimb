import type { Pt } from './iso';

function ccw(a: Pt, b: Pt, c: Pt) {
  return (c[1] - a[1]) * (b[0] - a[0]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function segCross(a: Pt, b: Pt, c: Pt, d: Pt) {
  return ccw(a, c, d) * ccw(b, c, d) < 0 && ccw(a, b, c) * ccw(a, b, d) < 0;
}

function pointSeg(p: Pt, a: Pt, b: Pt) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function segSeg(a: Pt, b: Pt, c: Pt, d: Pt) {
  if (segCross(a, b, c, d)) return 0;
  return Math.min(pointSeg(a, c, d), pointSeg(b, c, d), pointSeg(c, a, b), pointSeg(d, a, b));
}

function minDist(p: Pt[], q: Pt[]) {
  let min = Infinity;
  for (let i = 0; i < Math.max(1, p.length - 1); i++) {
    for (let j = 0; j < Math.max(1, q.length - 1); j++) {
      min = Math.min(min, segSeg(p[i], p[i + 1] ?? p[i], q[j], q[j + 1] ?? q[j]));
    }
  }
  return min;
}

export function regionsFromGeometry(walls: { id: string; polyline: Pt[] }[], thresholdPx: number): string[][] {
  const parent = walls.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < walls.length; i++) {
    for (let j = i + 1; j < walls.length; j++) {
      if (find(i) !== find(j) && minDist(walls[i].polyline, walls[j].polyline) <= thresholdPx) {
        parent[find(i)] = find(j);
      }
    }
  }
  const groups = new Map<number, string[]>();
  walls.forEach((w, i) => {
    const r = find(i);
    groups.set(r, [...(groups.get(r) ?? []), w.id]);
  });
  return [...groups.values()].map((g) => g.sort()).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}
