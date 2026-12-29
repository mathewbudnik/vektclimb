// The capture on the wall itself: my colour runs along the wall behind a bright front, hits the far end, and the wall is mine.
// Drawn straight into the SVG, over the wall React drew, and taken away once React has drawn the wall in its new colour. Every
// frame reads the faces where they are now, so it holds together while the map turns.
import { buildFaces, projector, wallParts, type Face } from '@vekt/geometry';
import type { GymWall } from '@vekt/shared';
import gsap from 'gsap';
import { centroid } from '../zoneOutlines';
import type { Pt } from '../model';
import { frontUv } from '../IsoWall';
import { deckTone, shapePoints, sideTone, type WallPaint } from '../wallColours';
import { axisOf, pieceOf, type Stretch } from '../wallCut';
import { pointsOf } from '../wallTops';

const NS = 'http://www.w3.org/2000/svg';
const cornersOf = (el: Element): Pt[] => (el.getAttribute('points') ?? '').trim().split(/\s+/).map((p) => p.split(',').map(Number) as Pt);

export type Sweep = { /** Paint my stretch of the wall, with the front `thick` units wide at each end that is still moving. */ to: (band: Stretch, thick: number) => void; flash: (opacity: number) => void; clear: () => void };

export function sweepOn(root: ParentNode, wall: GymWall, paint: WallPaint): Sweep {
  const faces = new Map(buildFaces(wallParts(wall), wall.prism.height, { angle: 0 }, { all: true }).map((f) => [f.key, f]));
  const id = CSS.escape(wall.id);
  const made: { f: Face; g: Element; base: Element; fill: SVGPolygonElement; fronts: SVGPolygonElement[]; flash: SVGPolygonElement }[] = [];
  for (const g of root.querySelectorAll(`[data-layer] [data-wall-id="${id}"] > [data-faces] > [data-fk]`)) {
    const f = faces.get(g.getAttribute('data-fk')!);
    const base = g.querySelector('polygon');
    if (!f || !base) continue;
    const add = (fill: string) => {
      const el = document.createElementNS(NS, 'polygon');
      el.setAttribute('data-sweep', '');
      el.setAttribute('fill', fill);
      g.insertBefore(el, g.querySelector('[data-outline]'));
      return el;
    };
    const fill = add(paint.cap);
    fill.setAttribute('vector-effect', 'non-scaling-stroke');
    const [fronts, flash] = [[add('#FFFFFF'), add('#FFFFFF')], add('#FFFFFF')];
    flash.setAttribute('opacity', '0');
    made.push({ f, g, base, fill, fronts, flash });
  }
  const axis = axisOf(wall);
  const draw = (el: Element, f: Face, pts: Pt[], from: number, to: number) => {
    const piece = to > from ? pieceOf(wall, f, from, to) : null;
    el.setAttribute('points', !piece ? '' : 'uv' in piece ? shapePoints(pts, piece.uv) : pointsOf(piece.w, pts));
  };
  return {
    to: ([lo, hi], thick) => {
      const [from, to] = [axis.at(lo), axis.at(hi)];
      for (const m of made) {
        if (m.g.getAttribute('display') === 'none') continue;
        if (m.f.floor) {
          // The platform inside an arch goes over in one piece, once the whole wall has.
          m.fill.setAttribute('fill', deckTone(paint));
          m.fill.setAttribute('points', lo <= 0 && hi >= 1 ? (m.base.getAttribute('points') ?? '') : '');
          continue;
        }
        const pts = cornersOf(m.base);
        if (!m.f.cap) m.fill.setAttribute('fill', sideTone(paint.base, pts));
        // Its own colour round its edge, so the old colour does not show between two sides.
        m.fill.setAttribute('stroke', m.fill.getAttribute('fill')!);
        draw(m.fill, m.f, pts, from, to);
        [lo > 0 ? from : null, hi < 1 ? to : null].forEach((at, i) => {
          const el = m.fronts[i]!;
          if (at === null || thick <= 0) return el.setAttribute('points', '');
          const line = pieceOf(wall, m.f, at - thick, at + thick);
          if (!line || 'w' in line || m.f.cap) return draw(el, m.f, pts, at - thick, at + thick);
          const span = Math.hypot(m.f.ends![1][0] - m.f.ends![0][0], m.f.ends![1][1] - m.f.ends![0][1]) || 1;
          el.setAttribute('points', shapePoints(pts, frontUv((line.uv[0]! + line.uv[2]!) / 2, span, thick, 1.6)));
        });
      }
    },
    flash: (opacity) => {
      for (const m of made) {
        m.flash.setAttribute('points', m.base.getAttribute('points') ?? '');
        m.flash.setAttribute('opacity', opacity.toFixed(2));
      }
    },
    clear: () => made.forEach((m) => [m.fill, ...m.fronts, m.flash].forEach((el) => el.remove())),
  };
}

/** The knock through the gym when a wall is taken: a ring runs out over the floor and every other wall lifts as it passes. */
export function shockwave(root: ParentNode, wall: GymWall, walls: GymWall[], angle: number, ink: string): gsap.core.Timeline {
  const tl = gsap.timeline();
  const group = root.querySelector('[data-walls]');
  if (!group) return tl;
  const c = centroid(wall.polyline);
  const p = projector({ angle });
  const ring = document.createElementNS(NS, 'path');
  for (const [k, v] of [['fill', 'none'], ['stroke', ink], ['vector-effect', 'non-scaling-stroke'], ['data-sweep', '']]) ring.setAttribute(k!, v!);
  const s = { r: 20 };
  const REACH = 420;
  const draw = () => {
    ring.setAttribute('d', `M${Array.from({ length: 48 }, (_, i) => p(c[0] + Math.cos((i * Math.PI) / 24) * s.r, c[1] + Math.sin((i * Math.PI) / 24) * s.r).map((n) => n.toFixed(1)).join(' ')).join('L')}Z`);
    ring.setAttribute('stroke-width', String(7 * (1 - s.r / REACH)));
    ring.setAttribute('opacity', String(0.9 * (1 - s.r / REACH)));
  };
  tl.to(s, { r: REACH, duration: 0.8, ease: 'power2.out', onStart: () => void group.parentNode!.insertBefore(ring, group), onUpdate: draw, onComplete: () => ring.remove() }, 0);
  const moved: Element[] = [];
  for (const w of walls) {
    const el = w.id === wall.id ? null : group.querySelector(`:scope > [data-wall-id="${CSS.escape(w.id)}"]`);
    const d = centroid(w.polyline);
    const far = Math.hypot(d[0] - c[0], d[1] - c[1]);
    if (!el || far > REACH) continue;
    moved.push(el);
    const lift = 5 * (1 - far / REACH);
    tl.to(el, { y: -lift, duration: 0.09, ease: 'power2.out' }, (far / REACH) * 0.32).to(el, { y: 0, duration: 0.28, ease: 'power2.inOut' }, '>');
  }
  tl.call(() => settle(moved));
  return tl;
}

/**
 * The last holder's colour breaking off: pieces of it fly from the wall as the front goes through, and fall. `from` and `to`: the
 * stretch being taken, in the order the front crosses it.
 */
export function shards(root: ParentNode, wall: GymWall, [from, to]: Stretch, angle: number, paint: WallPaint, seconds: number): gsap.core.Timeline {
  const tl = gsap.timeline();
  const group = root.querySelector('[data-layer="lift"]')?.querySelector('[data-wall-id]')?.parentNode ?? root.querySelector('[data-walls]');
  if (!group) return tl;
  const p = projector({ angle });
  const faces = buildFaces(wallParts(wall), wall.prism.height, { angle }, { all: false }).filter((f) => !f.cap && f.ends);
  const axis = axisOf(wall);
  const COUNT = 26;
  // Always the same scatter: nothing here needs chance.
  const rnd = (i: number, k: number) => (Math.abs(Math.sin(i * 12.9898 + k * 78.233)) * 43758.5453) % 1;
  for (let i = 0; i < COUNT; i++) {
    const at = i / COUNT;
    const f = faces[Math.floor(rnd(i, 7) * faces.length)];
    const mark = axis.at(from + (to - from) * at);
    const piece = f ? faces.map((g) => pieceOf(wall, g, mark - 3, mark + 3)).map((q, n) => ({ q, g: faces[n]! })).filter((x) => x.q && 'uv' in x.q) : [];
    const spot = piece[i % (piece.length || 1)];
    if (!spot || !spot.q || !('uv' in spot.q)) continue;
    const u = (spot.q.uv[0]! + spot.q.uv[2]!) / 2;
    const [a, b] = spot.g.ends!;
    const start = p(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, wall.prism.height * (0.15 + 0.8 * rnd(i, 1)));
    const size = 2.2 + 3.6 * rnd(i, 2);
    const el = document.createElementNS(NS, 'polygon');
    el.setAttribute('data-sweep', '');
    el.setAttribute('fill', [paint.base[0], paint.base[1], paint.cap][i % 3]!);
    const corners: Pt[] = [0, 1, 2, 3].slice(0, 3 + (i % 2)).map((c) => [Math.cos(c * 1.7 + rnd(i, 3) * 6) * size, Math.sin(c * 1.7 + rnd(i, 3) * 6) * size * 0.8]);
    const s = { t: 0 };
    const [vx, vy, spin] = [(rnd(i, 4) - 0.5) * 90 + Math.sign(to - from || 1) * 18, -(38 + 52 * rnd(i, 5)), (rnd(i, 6) - 0.5) * 14];
    const draw = () => {
      const [x, y, r] = [start[0] + vx * s.t, start[1] + vy * s.t + 150 * s.t * s.t, spin * s.t];
      el.setAttribute('points', corners.map(([cx, cy]) => `${(x + cx * Math.cos(r) - cy * Math.sin(r)).toFixed(1)},${(y + cx * Math.sin(r) + cy * Math.cos(r)).toFixed(1)}`).join(' '));
      el.setAttribute('opacity', String(Math.min(1, (0.85 - s.t) * 4)));
    };
    tl.to(s, { t: 0.85, duration: 0.85, ease: 'none', onStart: () => void group.appendChild(el), onUpdate: draw, onComplete: () => el.remove() }, at * seconds);
  }
  return tl;
}

/** Leaves nothing of GSAP's on an element React owns. */
export function settle(els: Element[]) {
  if (els.length === 0) return;
  gsap.set(els, { clearProps: 'transform,transformOrigin' });
  for (const el of els) {
    el.removeAttribute('data-svg-origin');
    (el as SVGElement).style.removeProperty('transform-origin');
  }
}
