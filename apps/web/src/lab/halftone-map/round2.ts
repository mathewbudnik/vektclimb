// Round 2 (owner 2026-12-14): heat that radiates out across a plain floor from the busy stretches, in one heat ink (or
// an infrared ramp), a quiet popularity indicator, and calmer hold colours for the climb marks.
import type { CSSProperties } from 'react';
import { BY_WALL, MINE, NOW, PAYLOAD, SPOTS, WEEK, WEEK_MAX, type Mine } from './data';
import type { EdgePrint, FieldPoint, RadiatePrint } from './Halftone';
import { pinSpot } from '../../map/viewWalls';
import { graded } from '../../map/model';
import { floorOf } from '../../map/geometry';

export type Heat = 'indigo' | 'orange' | 'infrared' | 'rings';
export type Indicator = 'none' | 'rank' | 'tick' | 'edge';
export type Palette = 'raw' | 'calm' | 'ring' | 'focus';
export type R2 = { heat: Heat; ind: Indicator; pal: Palette };
export type HeatMode = 'week' | 'now' | 'mine';

/** Momentum's amber, sampled from the logo (styles/tokens.css, `data-accent="momentum"`, owner 2026-12-13). */
export const MOMENTUM_AMBER = '#EAA540';

/** The one heat ink per version and mode. Light mode prints deeper so the dots hold on white. */
export function heatInk(heat: Heat, light: boolean): string {
  if (heat === 'orange') return light ? '#D08A1E' : MOMENTUM_AMBER;
  if (heat === 'infrared') return '#E8743F';
  return light ? '#6F00FF' : '#8D6BFF';
}

// Infrared: deep indigo far out, then magenta, orange, and a pale yellow at the hottest core. Quantised to a dozen inks.
const IR: [number, [number, number, number]][] = [
  [0, [58, 36, 150]],
  [0.3, [128, 44, 160]],
  [0.55, [214, 70, 110]],
  [0.75, [236, 132, 62]],
  [0.9, [244, 190, 96]],
  [1, [250, 232, 178]],
];
export function infrared(v: number): string {
  const t = Math.round(Math.min(1, Math.max(0, v)) * 12) / 12;
  let i = 1;
  while (i < IR.length - 1 && IR[i]![0] < t) i++;
  const [t0, c0] = IR[i - 1]!;
  const [t1, c1] = IR[i]!;
  const f = (t - t0) / (t1 - t0 || 1);
  const c = c0.map((x, k) => Math.round(x + (c1[k]! - x) * f));
  return `rgb(${c[0]} ${c[1]} ${c[2]})`;
}

// ----- the field: each climb's heat, smoothed along its wall so a stretch radiates as one -----

/** A climb's weight under a heat question, 0 to 1, before smoothing. */
function raw(mode: HeatMode, id: string, logs: Record<string, Mine>, extra: Record<string, number>): number {
  if (mode === 'week') return ((WEEK.get(id) ?? 0) + (extra[id] ?? 0)) / WEEK_MAX;
  if (mode === 'now') return Math.min(1, NOW.filter((n) => n.climbId === id).reduce((a, n) => a + 0.9 - n.minutesAgo / 90, 0));
  const l = logs[id] ?? MINE.get(id);
  return l === undefined ? 0 : l === 'tried' ? 0.35 : 0.8;
}

/** Each climb's heat, averaged with its two neighbours each side on the wall, then rescaled so the hottest is 1. */
export function stretchHeat(mode: HeatMode, logs: Record<string, Mine>, extra: Record<string, number>): Map<string, number> {
  const out = new Map<string, number>();
  for (const w of PAYLOAD.walls) {
    const list = (BY_WALL.get(w.id) ?? []).filter(graded);
    const r = list.map((c) => raw(mode, c.id, logs, extra));
    list.forEach((c, i) => {
      let s = 0;
      let n = 0;
      for (let j = Math.max(0, i - 2); j <= Math.min(list.length - 1, i + 2); j++) {
        const k = 1 - Math.abs(j - i) * 0.3;
        s += r[j]! * k;
        n += k;
      }
      out.set(c.id, s / n);
    });
  }
  const top = Math.max(1e-6, ...out.values());
  for (const [k, v] of out) out.set(k, mode === 'week' ? (v / top) ** 1.5 : Math.min(1, v / top));
  return out;
}

const f = floorOf(PAYLOAD);
/** The floor box with room for heat to run out past the outer walls a little. */
const BOX: [number, number, number, number] = [f.x0 - 30, f.y0 - 30, f.x1 + 30, f.y1 + 30];

export function radiatePrint(r2: R2, heat: Map<string, number>, light: boolean, pitch: number): RadiatePrint {
  const points: FieldPoint[] = SPOTS.map((s) => ({ x: s.x, y: s.y, w: heat.get(s.climb.id) ?? 0 }));
  const ink = heatInk(r2.heat, light);
  return {
    kind: 'radiate',
    points,
    // A cold stretch throws nothing; the hottest throws about two and a half wall heights (walls are 40 units tall).
    reach: (w) => 8 + 95 * w ** 1.1,
    pitch,
    inkAt: r2.heat === 'infrared' ? infrared : () => ink,
    rings: r2.heat === 'rings',
    box: BOX,
  };
}

// ----- where the busiest stretches are -----

export type Stretch = { wallId: string; name: string; sends: number; plan: [number, number]; height: number; run: [[number, number], [number, number]] };

/** The wall pieces, hottest first: sends this week and the plan point at the middle of their busiest climbs. */
export function hotStretches(extra: Record<string, number>): Stretch[] {
  return PAYLOAD.walls
    .map((w) => {
      const list = (BY_WALL.get(w.id) ?? []).map((c, i) => ({ c, at: pinSpot(w, i) })).filter((x) => graded(x.c) && x.at);
      // WEEK counts every go on a climb; about a third of goes are sends.
      const sends = Math.round(list.reduce((a, x) => a + (WEEK.get(x.c.id) ?? 0) + (extra[x.c.id] ?? 0), 0) * 0.35);
      const top = [...list].sort((p, q) => (WEEK.get(q.c.id) ?? 0) - (WEEK.get(p.c.id) ?? 0)).slice(0, 4);
      const plan: [number, number] = top.length ? [top.reduce((a, x) => a + x.at![0], 0) / top.length, top.reduce((a, x) => a + x.at![1], 0) / top.length] : [0, 0];
      const first = list[0]?.at ?? [0, 0, 0];
      const last = list[list.length - 1]?.at ?? [1, 0, 0];
      return { wallId: w.id, name: w.name, sends, plan, height: w.prism.height, run: [[first[0], first[1]], [last[0], last[1]]] as Stretch['run'] };
    })
    .sort((a, b) => b.sends - a.sends);
}

/** The top edge drawn heavier over the busy runs of each wall: consecutive climbs above a heat of 0.4. */
export function edgePrint(heat: Map<string, number>, ink: string): EdgePrint {
  const runs: EdgePrint['runs'] = [];
  for (const w of PAYLOAD.walls) {
    const list = (BY_WALL.get(w.id) ?? []).map((c, i) => ({ c, at: pinSpot(w, i) })).filter((x) => graded(x.c) && x.at);
    let run: { pts: [number, number, number][]; w: number[] } = { pts: [], w: [] };
    const flush = () => {
      if (run.pts.length >= 2) runs.push({ pts: run.pts, w: run.w.reduce((a, b) => a + b, 0) / run.w.length });
      run = { pts: [], w: [] };
    };
    for (const x of list) {
      const h = heat.get(x.c.id) ?? 0;
      if (h < 0.4) {
        flush();
        continue;
      }
      run.pts.push([x.at![0], x.at![1], w.prism.height]);
      run.w.push(h);
    }
    flush();
  }
  return { kind: 'edge', runs, ink };
}

// ----- calmer hold colours -----

/** sRGB hex → OKLCH [L, C, H°]. */
export function oklch(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  const lin = (u: number) => (u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = [lin(((n >> 16) & 255) / 255), lin(((n >> 8) & 255) / 255), lin((n & 255) / 255)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360];
}

/**
 * A hold colour at one shared lightness and chroma, so the set sits together. Two exceptions keep them tellable apart:
 * a hue that is dark in the gym (purple beside pink, both near 330°) takes a lower step, and the neutrals (black, white,
 * grey holds) stay neutral at three lightnesses.
 */
export function calm(hex: string): { fill: string; text: string; L: number } {
  const [L, C, H] = oklch(hex);
  if (C < 0.03) {
    const l = L < 0.25 ? 0.24 : L > 0.85 ? 0.9 : 0.62;
    return { fill: `oklch(${l} 0.004 280)`, text: l > 0.55 ? '#121214' : '#EDEDF0', L: l };
  }
  const l = L < 0.5 ? 0.5 : 0.74;
  return { fill: `oklch(${l} 0.105 ${H.toFixed(1)})`, text: l > 0.6 ? '#121214' : '#F2F2F3', L: l };
}

/** A mark's look under a palette. `log` is the viewer's state on it. */
export function markLook(pal: Palette, hex: string, log: Mine | undefined, d: number, light: boolean): { style: CSSProperties; neutral: boolean } {
  const c = calm(hex);
  const neutralFill = light ? '#E9E8EE' : '#2C2C32';
  const neutralText = light ? '#3A3940' : '#C9C8CF';
  const ring = Math.max(1.5, d * 0.13).toFixed(1);
  if (pal === 'ring') {
    // Every mark the same neutral disc; the hold colour is only its ring.
    return { style: { background: neutralFill, color: light ? '#16141C' : '#ECEBF0', boxShadow: `inset 0 0 0 ${ring}px ${c.fill}` }, neutral: false };
  }
  if (pal === 'focus' && (log === 'sent' || log === 'flashed')) {
    // Done climbs step back to neutral; what is still to climb keeps its colour.
    return { style: { background: neutralFill, color: neutralText, boxShadow: `inset 0 0 0 1px ${light ? '#D3D2DA' : '#3A3A42'}` }, neutral: true };
  }
  if (log === 'tried') return { style: { background: light ? '#FFFFFF' : '#17171A', color: light ? '#16141C' : '#ECEBF0', boxShadow: `inset 0 0 0 ${ring}px ${c.fill}` }, neutral: false };
  // A black hold is a near-black disc: a light hairline keeps it off the dark wall.
  return { style: { background: c.fill, color: c.text, boxShadow: c.L < 0.3 ? 'inset 0 0 0 1px rgb(255 255 255 / 0.4)' : undefined }, neutral: false };
}
