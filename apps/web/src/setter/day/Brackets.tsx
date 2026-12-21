// Where one setter's section ends and the next begins: a bracket on the floor in front of the wall, with the setter's name
// on it. Its shape is the wall's own line pushed out past the tags, worked out again every frame from the live camera, so
// it keeps to the wall while the map turns and zooms. Where the wall turns away or something stands in front, it stops.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { project } from '../../map/geometry';
import type { MapOverlay } from '../../map/GymMap';
import { facing, type Cam } from '../../map/liveOverlay';
import { markWidth } from '../../map/rowLayout';
import type { Face } from './tagRows';

type Pt = [number, number];
/** One straight bit of a section's wall: `cut` once something stands in front of it (decided when the map rests). */
export type Bit = { a: Pt; b: Pt; n: Pt; chain: string; za: number; zb: number; rib: boolean; cut: boolean };
export type Section = { key: string; state: 'me' | 'them' | 'open' | 'hit'; fill: boolean; name: string; d: number; bits: Bit[]; tags: [number, number, number][] };
export type Plate = { key: string; x: number; y: number; w: number; name: string; state: Section['state'] };
export const PLATE_H = 22;
const add = (p: Pt, u: Pt, k: number): Pt => [p[0] + u[0] * k, p[1] + u[1] * k];
const dist = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]);

/** The bits of a face between two places along it, short enough that one hidden end doesn't hide the lot. */
export function bitsOf(f: Face, wallId: string, u0: number, u1: number, hidden: (p: Pt, n: Pt) => boolean): Bit[] {
  return f.segs.flatMap((s) => {
    const [x, y] = [Math.max(u0 * f.length, s.from), Math.min(u1 * f.length, s.from + s.len)];
    if (y - x < 1e-6) return [];
    const at = (d: number): Pt => [s.a[0] + ((s.b[0] - s.a[0]) * (d - s.from)) / s.len, s.a[1] + ((s.b[1] - s.a[1]) * (d - s.from)) / s.len];
    const n = Math.max(1, Math.ceil((y - x) / 6));
    return Array.from({ length: n }, (_, i): Bit => {
      const [a, b] = [at(x + ((y - x) * i) / n), at(x + ((y - x) * (i + 1)) / n)];
      const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      return { a, b, n: s.n, chain: `${wallId}${s.rib ? ':rib' : ''}`, za: s.rib ? s.rib(a) : 0, zb: s.rib ? s.rib(b) : 0, rib: !!s.rib, cut: !s.rib && hidden(mid, s.n) };
    });
  });
}

type Edge = { p: Pt; q: Pt; e: Pt; o: Pt; D: number };
/** One unbroken stretch pushed out past its tags: the wall's side and the outer side, point for point in order. */
function pushOut(run: Edge[]): Pt[] {
  // Merge the straight-on bits, so corners are only real corners.
  const es: Edge[] = [];
  for (const x of run) {
    const l = es.at(-1);
    if (l && l.e[0] * x.e[0] + l.e[1] * x.e[1] > 0.9995 && dist(l.q, x.p) < 1) es[es.length - 1] = { ...l, q: x.q };
    else es.push({ ...x });
  }
  for (;;) {
    const pts: { s: Pt; t: Pt }[] = es.map((x) => ({ s: add(x.p, x.o, x.D), t: add(x.q, x.o, x.D) }));
    const bevel: boolean[] = [];
    for (let i = 0; i + 1 < es.length; i++) {
      const [x, y] = [es[i]!, es[i + 1]!];
      const det = x.e[0] * y.e[1] - x.e[1] * y.e[0];
      const [s, t] = [pts[i]!.s, pts[i + 1]!.s];
      const corner = y.p;
      if (Math.abs(det) < 0.04) {
        const m: Pt = [(pts[i]!.t[0] + t[0]) / 2, (pts[i]!.t[1] + t[1]) / 2];
        pts[i]!.t = pts[i + 1]!.s = m;
        continue;
      }
      const k = ((t[0] - s[0]) * y.e[1] - (t[1] - s[1]) * y.e[0]) / det;
      const m = add(s, x.e, k);
      if (dist(m, corner) > Math.max(x.D, y.D) * 1.7 && (add(corner, x.o, 1)[0] - corner[0]) * y.e[0] + x.o[1] * y.e[1] < 0) bevel[i] = true;
      else pts[i]!.t = pts[i + 1]!.s = m;
    }
    // A short bit swallowed by a tight inside corner comes out backwards: leave it out and join its neighbours.
    const back = es.length > 1 ? pts.findIndex((x, i) => (x.t[0] - x.s[0]) * es[i]!.e[0] + (x.t[1] - x.s[1]) * es[i]!.e[1] < 0) : -1;
    if (back < 0) return pts.flatMap((x, i) => (i && !bevel[i - 1] ? [x.t] : [x.s, x.t]));
    es.splice(back, 1);
  }
}

const round = (l: Pt[], r: number) => {
  let s = `M${l[0]![0].toFixed(1)} ${l[0]![1].toFixed(1)}`;
  for (let i = 1; i < l.length - 1; i++) {
    const [a, c, b] = [l[i - 1]!, l[i]!, l[i + 1]!];
    const [x, y] = [dist(a, c) || 1, dist(b, c) || 1];
    const k = Math.min(r, x / 2, y / 2);
    const [p, q] = [add(c, [(a[0] - c[0]) / x, (a[1] - c[1]) / x], k), add(c, [(b[0] - c[0]) / y, (b[1] - c[1]) / y], k)];
    s += `L${p[0].toFixed(1)} ${p[1].toFixed(1)}Q${c[0].toFixed(1)} ${c[1].toFixed(1)} ${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
  }
  return `${s}L${l.at(-1)![0].toFixed(1)} ${l.at(-1)![1].toFixed(1)}`;
};

export type Drawn = { lines: { key: string; state: Section['state']; line: string; area: string; fill: boolean; pts: Pt[] }[]; plates: Plate[] };
export function layZones(cam: Cam, size: [number, number], secs: Section[], keep?: Map<string, number>): Drawn {
  const view = cam.view;
  const proj = project({ angle: cam.angle });
  const scr = (p: Pt, z = 0): Pt => {
    const q = proj(p[0], p[1], z);
    return [q[0] * view.k + view.x, q[1] * view.k + view.y];
  };
  const out: Drawn = { lines: [], plates: [] };
  const tags = secs.flatMap((s) => s.tags.map((t) => ({ at: scr([t[0], t[1]], t[2]), d: s.d })));
  for (const s of secs) {
    const [hw, hh] = [markWidth(s.d) / 2, s.d / 2];
    const runs: { chain: string; es: Edge[]; first: boolean; last: boolean }[] = [];
    let open = false;
    s.bits.forEach((b, i) => {
      const p = scr(b.a, b.za);
      const q = scr(b.b, b.zb);
      const L = dist(p, q);
      if (b.cut || (!b.rib && facing(cam.angle, b.n) < 0.06) || L < 0.5) {
        open = open && L < 0.5 && !b.cut;
        return;
      }
      const e: Pt = [(q[0] - p[0]) / L, (q[1] - p[1]) / L];
      const v = b.rib ? ([0, 1] as Pt) : ((z) => [z[0] - p[0], z[1] - p[1]] as Pt)(scr(add(b.a, b.n, 1), b.za));
      let o: Pt = [-e[1], e[0]];
      if (o[0] * v[0] + o[1] * v[1] < 0) o = [-o[0], -o[1]];
      const half = hw * Math.abs(o[0]) + hh * Math.abs(o[1]);
      const last = runs.at(-1);
      const edge = { p, q, e, o, D: b.rib ? half + 8 : half * 2 + 12 };
      if (last && open && last.chain === b.chain && dist(last.es.at(-1)!.q, p) < 2) last.es.push(edge);
      else runs.push({ chain: b.chain, es: [edge], first: i === 0, last: false });
      open = true;
      runs.at(-1)!.last = i === s.bits.length - 1;
    });
    let best: { pts: Pt[]; L: number } | null = null;
    for (const r of runs) {
      const pts = pushOut(r.es);
      const L = pts.slice(1).reduce((x, q, i) => x + dist(q, pts[i]!), 0);
      if (L < 8) continue;
      const [f, l] = [r.es[0]!, r.es.at(-1)!];
      const tick = (x: Edge, at: Pt): Pt => add(at, x.o, -Math.min(x.D * 0.5, 12));
      const line = [...(r.first ? [tick(f, pts[0]!)] : []), ...pts, ...(r.last ? [tick(l, pts.at(-1)!)] : [])];
      const foot = [...r.es.map((x) => x.p), l.q].reverse();
      out.lines.push({ key: s.key, state: s.state, fill: s.fill, line: round(line, 7), area: `${round([...pts, ...foot], 0)}Z`, pts });
      if (!best || L > best.L) best = { pts, L };
    }
    if (!best) continue;
    // The name, on the bracket: the middle, unless a tag is there.
    const w = s.name.length * 7.2 + 18;
    const put = (t: number) => {
      let left = best!.L * t;
      for (let i = 1; i < best!.pts.length; i++) {
        const [a, b] = [best!.pts[i - 1]!, best!.pts[i]!];
        const l = dist(a, b);
        if (left > l && i < best!.pts.length - 1) { left -= l; continue; }
        const e: Pt = [(b[0] - a[0]) / (l || 1), (b[1] - a[1]) / (l || 1)];
        const near = runs.flatMap((r) => r.es).reduce((x, y) => (Math.abs(y.e[0] * e[0] + y.e[1] * e[1]) > Math.abs(x.e[0] * e[0] + x.e[1] * e[1]) ? y : x));
        return add(add(a, e, Math.min(left, l)), near.o, Math.abs(near.o[0]) * Math.max(0, w / 2 - 10) + Math.abs(near.o[1]) * 4);
      }
      return best!.pts[0]!;
    };
    const bad = (c: Pt) =>
      tags.filter((t) => Math.abs(t.at[0] - c[0]) < markWidth(t.d) / 2 + w / 2 + 1 && Math.abs(t.at[1] - c[1]) < t.d / 2 + PLATE_H / 2 + 1).length * 3 +
      out.plates.filter((q) => Math.abs(q.x - c[0]) < (q.w + w) / 2 + 3 && Math.abs(q.y - c[1]) < PLATE_H + 3).length * 4 +
      (c[0] - w / 2 < 4 || c[0] + w / 2 > size[0] - 4 || c[1] < 120 || c[1] > size[1] - 180 ? 2 : 0);
    let t = keep?.get(s.key);
    if (t === undefined) {
      t = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82, 0.1, 0.9].map((x) => ({ x, v: bad(put(x)) })).reduce((x, y) => (y.v < x.v ? y : x)).x;
      keep?.set(s.key, t);
    }
    const c = put(t);
    out.plates.push({ key: s.key, x: c[0], y: c[1], w, name: s.name, state: s.state });
  }
  return out;
}

/** A setter's name goes into the drawing as plain text, never as markup. */
const plain = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** The words and buttons that sit straight on the map; a name that would slide under one steps out of the way. */
export const OVER_MAP = '[data-day-line],[data-note],[data-back],[data-undo],[data-zoom-out],[data-control="whole-gym"]';

const draw = (el: SVGSVGElement, cam: Cam, size: [number, number], secs: Section[], keep: Map<string, number>, pink: string, red: string) => {
  const { lines, plates } = layZones(cam, size, secs, keep);
  const ink = (s: Section['state']) => (s === 'hit' ? red : s === 'me' ? pink : '#E8E7EC');
  const box = el.getBoundingClientRect();
  const words = [...document.querySelectorAll(OVER_MAP)].map((e) => e.getBoundingClientRect());
  const clear = plates.filter((q) => !words.some((w) => q.x + box.x - q.w / 2 < w.right + 4 && q.x + box.x + q.w / 2 > w.left - 4 && q.y + box.y - PLATE_H / 2 < w.bottom + 4 && q.y + box.y + PLATE_H / 2 > w.top - 4));
  el.innerHTML =
    lines
      .map((l) => {
        const open = l.state === 'open';
        const area = l.fill ? `<path d="${l.area}" fill="${ink(l.state)}" fill-opacity="${l.state === 'hit' ? 0.42 : 0.2}"/>` : '';
        return `${area}<path data-bracket="${plain(l.key)}" data-state="${l.state}" d="${l.line}" stroke="${ink(l.state)}" stroke-width="${open ? 2 : 3}" stroke-linejoin="round" stroke-linecap="round" ${open ? 'stroke-dasharray="2 6"' : ''}/>`;
      })
      .join('') +
    clear
      .map((p) => {
        const open = p.state === 'open';
        return `<g data-who="${plain(p.name)}" transform="translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})"><rect x="${-p.w / 2}" y="${-PLATE_H / 2}" width="${p.w}" height="${PLATE_H}" rx="7" fill="${open ? '#121214' : ink(p.state)}" ${open ? 'stroke="#F2F2F3" stroke-width="1.5"' : ''}/><text text-anchor="middle" y="4.5" font-size="13" font-weight="600" fill="${open ? '#F2F2F3' : '#121214'}">${plain(p.name)}</text></g>`;
      })
      .join('');
};

/** The brackets, drawn by hand so the same code draws the settled map and every frame while it moves. */
export function Brackets({ o, secs, pink, red }: { o: MapOverlay; secs: Section[]; pink: string; red: string }) {
  const el = useRef<SVGSVGElement>(null);
  const keep = useRef(new Map<string, number>());
  const now = useRef({ secs, size: o.size, pink, red });
  now.current = { secs, size: o.size, pink, red };
  useLayoutEffect(() => {
    keep.current = new Map();
    if (el.current) draw(el.current, { view: o.view, angle: o.angle }, o.size, secs, keep.current, pink, red);
  });
  useEffect(
    () =>
      o.live.subscribe(({ cam }) => {
        const n = now.current;
        if (el.current) draw(el.current, cam, n.size, n.secs, keep.current, n.pink, n.red);
      }),
    [o.live],
  );
  return <svg ref={el} data-zone-marks aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible" style={{ zIndex: 3 }} fill="none" />;
}
