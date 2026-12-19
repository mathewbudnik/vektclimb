// Boulder tags wrapped round the walls. Each climb has ONE place on the gym floor: at the foot of its wall's climbing side
// (the side the Traffic map also uses), a small step out, in wall order, spread evenly along the wall. Turning the map never
// moves it. A tag shows only where that bit of floor can be seen: never through a wall in front. Tags never overlap: where a
// wall is seen too edge-on for all of them, some wait until you are closer or the map is turned (as place names do on a map).
import { pinOnParts, wallParts } from '@vekt/geometry';
import type { GymWall } from '@vekt/shared';
import { markWidth, type Placed, type Rows, type Run } from '../../map/rowLayout';
import { toScreen } from '../../map/model';
import { project } from '../../map/geometry';
import { climbingSides } from '../../map/wallHeat';
import { placePins } from '../../map/pinPlacement';
import { facing } from '../../map/liveOverlay';
import type { MapOverlay } from '../../map/GymMap';

type Pt = [number, number];
export type WallRow = { wallId: string; ids: string[]; /** Where each id sits along the climbing side, 0..1. */ us: number[] };
type Seg = { a: Pt; b: Pt; n: Pt; from: number; len: number; chain: number; rib?: (p: Pt) => number };
export type Face = { segs: Seg[]; length: number };
type Need = { raw: Pt[]; k19: number };
export type BoardRows = { rows: Rows; runs: Run[]; need: Map<string, Need>; foot: Map<string, { u: Pt }>; hidden: number };

const GAP = 4;
const sub = (a: Pt, b: Pt): Pt => [a[0] - b[0], a[1] - b[1]];
const len = (a: Pt) => Math.hypot(a[0], a[1]);
const near = (p: Pt, a: Pt, b: Pt) => {
  const e = sub(b, a);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * e[0] + (p[1] - a[1]) * e[1]) / (e[0] ** 2 + e[1] ** 2 || 1)));
  return { t, d: len(sub(p, [a[0] + e[0] * t, a[1] + e[1] * t])) };
};

/** Every wall's climbing side as one line, in the order its climbs run. */
export function facesOf(walls: GymWall[], pinsOf: (id: string) => Pt[]): Map<string, Face> {
  const all = walls.flatMap((w) => w.polyline as Pt[]);
  const middle: Pt = [all.reduce((s, p) => s + p[0], 0) / all.length, all.reduce((s, p) => s + p[1], 0) / all.length];
  const out = new Map<string, Face>();
  for (const w of walls) {
    const pins = placePins(pinsOf(w.id), wallParts(w)).map(({ at }, i) => ({ p: [at[0], at[1]] as Pt, i }));
    type Raw = { a: Pt; b: Pt; n: Pt; rib?: (p: Pt) => number };
    const chains: Raw[][] = climbingSides(w, pins.map((x) => x.p), middle).climbs.map((c) => c.edges.map((e) => ({ a: e.a, b: e.b, n: e.n })));
    for (const part of wallParts(w))
      if (part.kind === 'rib')
        chains.push(part.line.slice(1).map((b, i) => {
          const a = part.line[i] as Pt;
          const L = len(sub(b as Pt, a)) || 1;
          return { a, b: b as Pt, n: [(b[1] - a[1]) / L, -(b[0] - a[0]) / L] as Pt, rib: (p: Pt) => pinOnParts(p, [part], w.prism.height)[2] };
        }));
    // Each climb goes by the chain its Plastic spot is nearest, so chains run in climb order, each from its first climb.
    const on = chains.map(() => [] as { i: number; s: number }[]);
    for (const { p, i } of pins) {
      let best = { d: Infinity, k: 0, s: 0 };
      chains.forEach((c, k) => {
        let run = 0;
        for (const e of c) {
          const q = near(p, e.a, e.b);
          const L = len(sub(e.b, e.a));
          if (q.d < best.d) best = { d: q.d, k, s: run + q.t * L };
          run += L;
        }
      });
      on[best.k]?.push({ i, s: best.s });
    }
    const ordered = chains
      .map((c, k) => {
        const l = on[k]!;
        const mi = l.reduce((x, y) => x + y.i, 0) / (l.length || 1);
        const ms = l.reduce((x, y) => x + y.s, 0) / (l.length || 1);
        const back = l.reduce((x, y) => x + (y.i - mi) * (y.s - ms), 0) < 0;
        return { c: back ? [...c].reverse().map((e) => ({ ...e, a: e.b, b: e.a })) : c, mi, n: l.length };
      })
      .filter((x) => x.n > 0 || !pins.length)
      .sort((x, y) => x.mi - y.mi);
    let from = 0;
    const segs = ordered.flatMap(({ c }, chain) => c.map((e): Seg => {
      const L = len(sub(e.b, e.a));
      const s = { ...e, from, len: L, chain };
      from += L;
      return s;
    }));
    out.set(w.id, { segs, length: from });
  }
  return out;
}

/** The plan line of a face between two places along it, corners and all. */
export function lineOf(f: Face, u0 = 0, u1 = 1): Pt[] {
  const at = (s: Seg, d: number): Pt => [s.a[0] + ((s.b[0] - s.a[0]) * d) / (s.len || 1), s.a[1] + ((s.b[1] - s.a[1]) * d) / (s.len || 1)];
  return f.segs.flatMap((s) => {
    const [x, y] = [Math.max(u0 * f.length, s.from), Math.min(u1 * f.length, s.from + s.len)];
    return x < y ? [at(s, x - s.from), at(s, y - s.from)] : [];
  });
}

const inside = ([x, y]: Pt, poly: Pt[]) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i]!, poly[j]!];
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};

/** Whether a floor point (as drawn) is behind a wall. A wall standing behind it is drawn wholly above its foot, so any wall over it is in front. */
function cover(o: Pick<MapOverlay, 'painted'>) {
  const list = o.painted.map(({ wall, faces }) => ({
    id: wall.id,
    polys: faces.filter((f) => !f.hidden).map((f) => {
      const pts = f.pts as Pt[];
      const [xs, ys] = [pts.map((q) => q[0]), pts.map((q) => q[1])];
      return { pts, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
    }),
  }));
  return (p: Pt, from = 0) => list.some((w, i) => i >= from && w.polys.some(({ pts, box }) => p[0] >= box[0]! && p[0] <= box[2]! && p[1] >= box[1]! && p[1] <= box[3]! && inside(p, pts)));
}

/** How much of a face (0..1) can be seen, and how squarely, at a turn of the map. `painted` must be for that turn. */
export const squareness = (f: Face, angle: number, u0 = 0, u1 = 1): number => {
  let sum = 0;
  let all = 0;
  for (const s of f.segs) {
    const l = Math.min(u1 * f.length, s.from + s.len) - Math.max(u0 * f.length, s.from);
    if (l <= 0) continue;
    all += l;
    sum += l * (s.rib ? Math.abs(facing(angle, s.n)) : Math.max(-0.4, facing(angle, s.n)));
  }
  return all ? sum / all : 0;
};

/** Whether the floor just in front of a wall can't be seen, at the view the map rests at. */
export function hiddenFloor(o: MapOverlay) {
  const covered = cover(o);
  const proj = project({ angle: o.angle });
  return (p: Pt, n: Pt) => {
    const k = 14 / o.view.k;
    return covered(proj(p[0] + n[0] * k, p[1] + n[1] * k, 0) as Pt);
  };
}

/** How much of a face (0..1) is turned toward the viewer at all. */
export const shown = (f: Face, angle: number, u0 = 0, u1 = 1): number => {
  let [sum, all] = [0, 0];
  for (const s of f.segs) {
    const l = Math.min(u1 * f.length, s.from + s.len) - Math.max(u0 * f.length, s.from);
    if (l <= 0) continue;
    all += l;
    if (s.rib || facing(angle, s.n) > 0.12) sum += l;
  }
  return all ? sum / all : 0;
};

export function boardRows(o: MapOverlay, faces: Map<string, Face>, wanted: WallRow[], opts: { first?: ReadonlySet<string>; safe: [number, number, number, number]; pill: { min: number; max: number }; only?: (id: string) => boolean; /** The walls being worked on: every tag on them gets room, the size gives way first. */ fit?: ReadonlySet<string> }): BoardRows {
  const most = Math.round(Math.min(opts.pill.max, Math.max(opts.pill.min, o.view.k * 8)));
  for (let d = most; ; d--) {
    const out = layAt(o, faces, wanted, opts, d);
    if (d <= opts.pill.min || !opts.fit?.size || !out.tight) return out;
  }
}

function layAt(o: MapOverlay, faces: Map<string, Face>, wanted: WallRow[], opts: Parameters<typeof boardRows>[3], d: number): BoardRows & { tight: boolean } {
  const proj = project({ angle: o.angle });
  const k = o.view.k;
  const [hw, hh] = [markWidth(d) / 2, d / 2];
  const covered = cover(o);
  const flat = (p: Pt, z = 0) => proj(p[0], p[1], z) as Pt;
  const un = (p: Pt): Pt => [(p[0] - o.view.x) / k, (p[1] - o.view.y) / k];
  const scr = (p: Pt, z = 0): Pt => toScreen(o.view, flat(p, z));
  const need = new Map<string, Need>();
  const foot = new Map<string, { u: Pt }>();
  const all: (Placed & { ok: boolean })[] = [];
  const order = new Map(o.painted.map((p, i) => [p.wall.id, i]));

  for (const want of wanted) {
    const f = faces.get(want.wallId);
    if (!f || !f.segs.length) continue;
    // How far out each stretch's tags stand, so a tag clears the wall whichever way the wall runs on screen.
    const out = f.segs.map((s) => {
      if (s.rib) return 0;
      const z = scr(s.a);
      const v = sub(scr([s.a[0] + s.n[0], s.a[1] + s.n[1]]), z);
      const e = sub(scr(s.b), z);
      const L = len(e) || 1;
      const across: Pt = [-e[1] / L, e[0] / L];
      const per = Math.abs(v[0] * across[0] + v[1] * across[1]);
      return Math.min((hw * Math.abs(across[0]) + hh * Math.abs(across[1]) + GAP) / Math.max(per, 1e-3), (hw + GAP) * 2.2 / k);
    });
    // Corners: where the two stretches' own lines of tags meet, so the row turns the corner with the wall.
    const join = (i: number): Pt | null => {
      const [s, t] = [f.segs[i], f.segs[i + 1]];
      if (!s || !t || s.chain !== t.chain || s.rib) return null;
      const det = s.n[0] * t.n[1] - s.n[1] * t.n[0];
      const q: Pt = Math.abs(det) < 0.15 ? [((s.n[0] + t.n[0]) / 2) * ((out[i]! + out[i + 1]!) / 2), ((s.n[1] + t.n[1]) / 2) * ((out[i]! + out[i + 1]!) / 2)] : [(out[i]! * t.n[1] - out[i + 1]! * s.n[1]) / det, (s.n[0] * out[i + 1]! - t.n[0] * out[i]!) / det];
      const lim = Math.max(out[i]!, out[i + 1]!) * 1.6;
      const L = len(q);
      return L > lim ? [(q[0] * lim) / L, (q[1] * lim) / L] : q;
    };
    const line = f.segs.map((s, i) => {
      const own: Pt = [s.n[0] * out[i]!, s.n[1] * out[i]!];
      const [p, q] = [i ? (join(i - 1) ?? own) : own, join(i) ?? own];
      return { s, a: [s.a[0] + p[0], s.a[1] + p[1]] as Pt, b: [s.b[0] + q[0], s.b[1] + q[1]] as Pt };
    });
    want.ids.forEach((id, i) => {
      const at = want.us[i]! * f.length;
      const l = line.find((x) => at <= x.s.from + x.s.len) ?? line[line.length - 1]!;
      const t = l.s.len ? (at - l.s.from) / l.s.len : 0;
      const p: Pt = [l.a[0] + (l.b[0] - l.a[0]) * t, l.a[1] + (l.b[1] - l.a[1]) * t];
      const z = l.s.rib ? l.s.rib(p) : 0;
      const q = scr(p, z);
      // On the floor: anything over it hides it. On an overhead rib: only what is painted after it.
      const from = l.s.rib ? (order.get(want.wallId) ?? 0) + 1 : 0;
      const ok = !covered(un(q), from) && !covered(un([q[0] - hw * 0.7, q[1] + hh * 0.6]), from) && !covered(un([q[0] + hw * 0.7, q[1] + hh * 0.6]), from);
      all.push({ id, wallId: want.wallId, run: want.wallId, index: i, at: q, d, packed: false, p: [p[0], p[1], z], ...(l.s.rib ? {} : { n: l.s.n }), ok });
    });
    const mine = all.filter((m) => m.wallId === want.wallId && m.ok);
    // How near the map must be for the tags to stand clear of each other (bar the tightest few, at a corner).
    const ks = mine.slice(1).map((m, i) => {
      const [x, y] = [Math.abs(m.at[0] - mine[i]!.at[0]), Math.abs(m.at[1] - mine[i]!.at[1])];
      return k * Math.min(x > 0.01 ? (markWidth(opts.pill.min) + 3) / x : Infinity, y > 0.01 ? (opts.pill.min + 3) / y : Infinity);
    }).sort((a, b) => a - b);
    need.set(want.wallId, { raw: lineOf(f), k19: Math.min(6, (ks[Math.max(0, ks.length - 1)] ?? 2) * 1.04) });
    const big = [...f.segs].sort((a, b) => b.len - a.len)[0]!;
    const v = sub(scr([big.a[0] + big.n[0], big.a[1] + big.n[1]]), scr(big.a));
    foot.set(want.wallId, { u: [v[0] / (len(v) || 1), v[1] / (len(v) || 1)] });
  }

  // Never overlapping, across every wall: the ones that matter now go first.
  const [x0, y0, x1, y1] = opts.safe;
  const can = all.filter((m) => m.ok && (opts.only?.(m.wallId) ?? true) && m.at[0] > x0 && m.at[0] < x1 && m.at[1] > y0 && m.at[1] < y1);
  const rank = (m: Placed) => (opts.first?.has(m.id) ? 0 : 1);
  const placed: Placed[] = [];
  for (const m of can.map((x, i) => ({ x, i })).sort((a, b) => rank(a.x) - rank(b.x) || a.i - b.i).map((x) => x.x))
    if (!placed.some((q) => Math.abs(q.at[0] - m.at[0]) < hw * 2 + 2 && Math.abs(q.at[1] - m.at[1]) < d + 2)) placed.push(m);
  const put = new Set(placed);
  const tight = can.some((m) => opts.fit?.has(m.wallId) && !put.has(m));
  const runs = wanted.map((w): Run => ({ wallId: w.wallId, key: w.wallId, slots: [], face: [], top: [] }));
  return { rows: { placed, d, squeezed: 0 }, runs, need, foot, hidden: can.length - placed.length, tight };
}
