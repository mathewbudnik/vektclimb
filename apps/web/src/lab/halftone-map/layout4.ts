// Round 4 (owner 2026-12-14: "dots ... more accurately, evenly spaced ... some walls where they're overlapping"): climb
// marks laid out evenly along each wall, not at Plastic's x positions. Every climb is first found on its wall's outline
// (a block's footprint ring, or a rib's line), in the order they stand along it. The run they cover (the ring minus its
// biggest empty stretch) is then shared out in equal steps. A wall too crowded for one row takes two or three staggered
// rows, one above the other on the face.
import { pinOnParts, wallParts } from '@vekt/geometry';
import type { GymWall } from '@vekt/shared';
import { graded, type Pt } from '../../map/model';
import { pinSpot } from '../../map/viewWalls';
import { BY_WALL } from './data';

/** Map units (screen px before zoom) between neighbours in one row: a wall-view mark is at most about 14.5 wide. */
export const GAP = 17;
/** Height between rows as a share of the wall's height (40 units; a wall-view mark is about 9 high). */
const ROW = 0.3;

export type Spot = [number, number, number];
type Ring = { pts: Pt[]; lens: number[]; total: number; closed: boolean };

const ringOf = (pts: Pt[], closed: boolean): Ring => {
  const p = closed ? [...pts, pts[0]!] : pts;
  const lens = p.slice(1).map((b, i) => Math.hypot(b[0] - p[i]![0], b[1] - p[i]![1]));
  return { pts: p, lens, total: lens.reduce((a, b) => a + b, 0), closed };
};
/** Where a point falls along a ring: distance from its start, and how far off the ring it is. */
function along(r: Ring, q: Pt): { t: number; d: number } {
  let best = { t: 0, d: Infinity };
  let run = 0;
  for (let i = 0; i < r.lens.length; i++) {
    const [a, b] = [r.pts[i]!, r.pts[i + 1]!];
    const L = r.lens[i]!;
    const f = L > 0 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / (L * L))) : 0;
    const d = Math.hypot(a[0] + (b[0] - a[0]) * f - q[0], a[1] + (b[1] - a[1]) * f - q[1]);
    if (d < best.d) best = { t: run + f * L, d };
    run += L;
  }
  return best;
}
function pointAt(r: Ring, t: number): Pt {
  let u = r.closed ? ((t % r.total) + r.total) % r.total : Math.max(0, Math.min(r.total, t));
  for (let i = 0; i < r.lens.length; i++) {
    const L = r.lens[i]!;
    if (u <= L || i === r.lens.length - 1) {
      const f = L > 0 ? Math.min(1, u / L) : 0;
      const [a, b] = [r.pts[i]!, r.pts[i + 1]!];
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    }
    u -= L;
  }
  return r.pts[r.pts.length - 1]!;
}

/**
 * The run a block's climbs share. Most walls are thin blocks (out along one face, back along the other): their climbs
 * all go on the one face that already carries most of them, so the two faces never print over each other. A thick
 * block (Pearl, a boulder) keeps its whole outline.
 */
function faceRun(poly: Pt[], w: GymWall): Ring {
  const whole = ringOf(poly, true);
  const area = Math.abs(poly.reduce((a, p, i) => a + p[0] * poly[(i + 1) % poly.length]![1] - poly[(i + 1) % poly.length]![0] * p[1], 0)) / 2;
  if (area / (whole.total / 2) > 14) return whole;
  let tip = 0;
  poly.forEach((p, i) => {
    if (Math.hypot(p[0] - poly[0]![0], p[1] - poly[0]![1]) > Math.hypot(poly[tip]![0] - poly[0]![0], poly[tip]![1] - poly[0]![1])) tip = i;
  });
  const a = ringOf(poly.slice(0, tip + 1), false);
  const b = ringOf([...poly.slice(tip), poly[0]!], false);
  let na = 0;
  (BY_WALL.get(w.id) ?? []).forEach((_, i) => {
    const s = pinSpot(w, i);
    if (s && along(a, [s[0], s[1]]).d <= along(b, [s[0], s[1]]).d) na++;
  });
  return na * 2 >= (BY_WALL.get(w.id) ?? []).length ? a : b;
}

/** The map projection's screen step per plan step is the same everywhere (an affine view), so a run measured on screen
 *  at the current turn of the map is a fair measure of what the climber sees. */
type Proj = (x: number, y: number, z?: number) => Pt;

const cache = new WeakMap<GymWall, Map<string, { spots: Map<string, Spot>; rows: number }>>();

/**
 * Even spots for a wall's climbs at one turn of the map. The face run is measured on screen (map units, before zoom),
 * so a stretch of wall turned toward the camera gets fewer marks, not marks piled on each other.
 */
export function evenSpots(w: GymWall, angle: number, proj: Proj): { spots: Map<string, Spot>; rows: number } {
  const key = angle.toFixed(3);
  let byAngle = cache.get(w);
  if (!byAngle) cache.set(w, (byAngle = new Map()));
  const kept = byAngle.get(key);
  if (kept) return kept;
  const parts = wallParts(w);
  const h = w.prism.height;
  const rings = parts.map((p) => (p.kind === 'block' ? faceRun(p.poly, w) : ringOf(p.line, false)));
  const groups = rings.map(() => [] as { id: string; t: number }[]);
  (BY_WALL.get(w.id) ?? []).forEach((c, i) => {
    const s = pinSpot(w, i);
    if (!graded(c) || !s) return;
    let bi = 0;
    let bd = Infinity;
    let bt = 0;
    rings.forEach((r, k) => {
      const a = along(r, [s[0], s[1]]);
      if (a.d < bd) [bi, bd, bt] = [k, a.d, a.t];
    });
    groups[bi]!.push({ id: c.id, t: bt });
  });
  const spots = new Map<string, Spot>();
  let rowsMax = 1;
  groups.forEach((g0, k) => {
    if (g0.length === 0) return;
    const r = rings[k]!;
    let g = [...g0].sort((a, b) => a.t - b.t);
    // The same ring on screen: each plan corner at mid-height, projected.
    const sp = r.pts.map(([x, y]) => proj(x, y, h / 2));
    const slens = sp.slice(1).map((b, i) => Math.hypot(b[0] - sp[i]![0], b[1] - sp[i]![1]));
    const screen: Ring = { pts: sp, lens: slens, total: slens.reduce((a, b) => a + b, 0), closed: r.closed };
    // Plan distance along the ring → screen distance along it.
    const toS = (t: number) => {
      let u = r.closed ? ((t % r.total) + r.total) % r.total : t;
      let acc = 0;
      for (let i = 0; i < r.lens.length; i++) {
        if (u <= r.lens[i]! || i === r.lens.length - 1) return acc + (r.lens[i]! > 0 ? (u / r.lens[i]!) * slens[i]! : 0);
        u -= r.lens[i]!;
        acc += slens[i]!;
      }
      return acc;
    };
    // Screen distance → plan point (the projection is affine on each segment).
    const planAt = (s: number): Pt => {
      let u = screen.closed ? ((s % screen.total) + screen.total) % screen.total : Math.max(0, Math.min(screen.total, s));
      for (let i = 0; i < slens.length; i++) {
        if (u <= slens[i]! || i === slens.length - 1) {
          const f = slens[i]! > 0 ? Math.min(1, u / slens[i]!) : 0;
          const [a, b] = [r.pts[i]!, r.pts[i + 1]!];
          return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
        }
        u -= slens[i]!;
      }
      return r.pts[r.pts.length - 1]!;
    };
    let ts = g.map((x) => toS(x.t));
    let start = ts[0]!;
    let span = ts[ts.length - 1]! - start;
    if (r.closed && g.length > 1) {
      let gi = g.length - 1;
      let gap = ts[0]! + screen.total - ts[ts.length - 1]!;
      for (let i = 1; i < g.length; i++) if (ts[i]! - ts[i - 1]! > gap) [gi, gap] = [i - 1, ts[i]! - ts[i - 1]!];
      const first = (gi + 1) % g.length;
      g = [...g.slice(first), ...g.slice(0, first)];
      ts = [...ts.slice(first), ...ts.slice(0, first)];
      start = ts[0]!;
      span = screen.total - gap;
    }
    const n = g.length;
    const need = Math.min(r.closed ? screen.total * 0.92 : screen.total, (n - 1) * GAP);
    if (span < need) {
      start -= (need - span) / 2;
      span = need;
      if (!r.closed) start = Math.max(0, Math.min(screen.total - span, start));
    }
    const step = n > 1 ? span / (n - 1) : 0;
    const rows = n <= 1 || step >= GAP ? 1 : step * 2 >= GAP ? 2 : 3;
    rowsMax = Math.max(rowsMax, rows);
    g.forEach((x, i) => {
      const q = planAt(start + step * i);
      const [sx, sy, sz] = pinOnParts(q, parts, h);
      const row = i % rows;
      const z = rows === 1 ? sz : sz + (row - (rows - 1) / 2) * ROW * h;
      spots.set(x.id, [sx, sy, Math.min(h * 0.85, Math.max(h * 0.15, z))]);
    });
  });
  const out = { spots, rows: rowsMax };
  byAngle.set(key, out);
  return out;
}
