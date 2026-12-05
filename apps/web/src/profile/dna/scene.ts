// Where every piece of the 3D DNA sits, from the wound helix (u = 0) to the unravelled bars (u = 1).
// The numbers follow the approved Blender scripts: helix-blender/dna.py for the helix (H, R, T = 5.4, 1.15, 1.5)
// and helix-blender/unr.py for the unravel: links pull in by u = .16, the pale tops shrink by .35, the helix untwists
// by .75, and each cord swings into its flat row one after another (row r moves over u = .22 + .012r to + .52),
// thickening from u = .5. Three.js is y-up; the Blender scripts are z-up, so (x, y, z) here is Blender (x, -z, y).
import type { Dna, StyleId } from '@vekt/shared';
import { STRANDS, axisTop, cordIndex, drawnLinks, heightOf, strandCords, strandIndex, strandOfSkill } from './model';

export const H = 5.4;
export const R = 1.15;
export const T = 1.5;
export const CR = 0.052;

export type Vec3 = [number, number, number];
export type Ink = 'lit' | 'top' | 'pale';

/** Smootherstep, clamped: unr.py's ease. */
export const ease = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * x * (x * (6 * x - 15) + 10));

/** Blender z of a cord's flat row: strands top to bottom, six rows each, a small gap between strands. */
export const rowZ = (s: number, k: number): number => 2.62 - (s * 6 + k) * 0.285 - s * 0.12;

/** How far row r has swung from the helix into its bar. */
export const rowSwing = (s: number, k: number, u: number): number => ease((u - 0.22 - 0.012 * (s * 6 + k)) / 0.52);

/** A cord's point at height t (0..1) when the unravel is at u. */
export function cordPoint(s: number, k: number, t: number, u: number): Vec3 {
  const twist = 1 - ease(u / 0.75);
  const an = -((s * 2 * Math.PI) / 3 + t * T * 2 * Math.PI * twist) + 0.9;
  const lift = (2.5 - k) * CR * 1.86;
  const hx = Math.cos(an) * R;
  const hy = Math.sin(an) * R;
  const hz = -H / 2 + t * H + lift;
  const v = rowSwing(s, k, u);
  const fx = -0.62 + t * 2.75;
  const fy = -0.2;
  const fz = rowZ(s, k);
  const bx = hx * (1 - v) + fx * v;
  const by = hy * (1 - v) + fy * v;
  const bz = hz * (1 - v) + fz * v;
  return [bx, bz, -by];
}

/** Cords grow a little as they settle into bars (unr.py). */
export const cordRadius = (thin: boolean, u: number): number => CR * (thin ? 0.5 : 1) * (1 + 0.55 * ease((u - 0.5) / 0.4));

/** Links and unearned halves pull back in the first sixth of the unravel. */
export const linkReach = (u: number): number => 1 - ease(u / 0.16);

/** The camera tilts from looking down at the helix to level with the bars. */
export const cameraHeight = (u: number): number => 2.4 * (1 - ease((u - 0.15) / 0.6));

export type CordSpec = {
  key: string;
  s: number;
  k: number;
  t0: number;
  /** End height at this u: fixed for skills; the pale top shrinks away. */
  t1: (u: number) => number;
  thin: boolean;
  ink: Ink;
};

export type StickSpec = { key: string; from: Vec3; to: Vec3; radius: number; s: number; band: 'none' | 'band' | 'glow' };

/** Every cord and rod of the DNA, positioned for u = 0; cords move with u through cordPoint. */
export function buildScene(dna: Dna): { cords: CordSpec[]; sticks: StickSpec[] } {
  const top = axisTop(dna);
  const h = (g: number) => heightOf(g, top);
  const bright = new Set<StyleId>(dna.top);
  const cords: CordSpec[] = [];
  const sticks: StickSpec[] = [];

  STRANDS.forEach((strand, s) => {
    let high = 0;
    let highK = 2;
    strandCords(dna, strand).forEach((skill, k) => {
      const ink: Ink = bright.has(skill.id) ? 'top' : 'lit';
      if (skill.level != null) {
        const end = h(skill.level);
        cords.push({ key: `${skill.id}:level`, s, k, t0: 0, t1: () => end, thin: false, ink });
      }
      if (skill.tip != null && (skill.level == null || skill.tip > skill.level)) {
        const from = skill.level != null ? h(skill.level) : 0;
        const end = h(skill.tip);
        cords.push({ key: `${skill.id}:tip`, s, k, t0: from, t1: () => end, thin: true, ink });
      }
      if (skill.sends === 0) cords.push({ key: `${skill.id}:stub`, s, k, t0: 0, t1: () => 0.02, thin: true, ink: 'pale' });
      const reach = skill.tip != null ? h(skill.tip) : skill.level != null ? h(skill.level) : 0;
      if (reach > high) {
        high = reach;
        highK = k;
      }
    });
    const from = high;
    cords.push({ key: `${strand}:pale`, s, k: highK, t0: from, t1: (u) => from + (1 - from) * (1 - ease(u / 0.35)), thin: false, ink: 'pale' });
  });

  const node = (id: StyleId, grade: number): Vec3 => {
    const strand = strandOfSkill(id);
    const s = strandIndex(strand);
    const [x, y, z] = cordPoint(s, cordIndex(id, strand), h(grade), 0);
    // Pulled 8% in toward the helix's axis, as dna.py's node().
    return [x * 0.92, y, z * 0.92];
  };
  const mid = (a: Vec3, b: Vec3): Vec3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

  drawnLinks(dna.links).forEach((link, i) => {
    const A = node(link.a, link.grade);
    const B = node(link.b, link.grade);
    const M = mid(A, B);
    const key = `${link.a}|${link.b}`;
    sticks.push({ key: `${key}:a`, from: A, to: M, radius: 0.036, s: strandIndex(strandOfSkill(link.a)), band: 'none' });
    sticks.push({ key: `${key}:b`, from: B, to: M, radius: 0.036, s: strandIndex(strandOfSkill(link.b)), band: 'none' });
    // The dark band where the two halves meet (the strongest link's glows), .03 either side of the middle.
    const len = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]) || 1;
    const d: Vec3 = [((B[0] - A[0]) / len) * 0.03, ((B[1] - A[1]) / len) * 0.03, ((B[2] - A[2]) / len) * 0.03];
    sticks.push({ key: `${key}:band`, from: [M[0] - d[0], M[1] - d[1], M[2] - d[2]], to: [M[0] + d[0], M[1] + d[1], M[2] + d[2]], radius: 0.046, s: 0, band: i === 0 ? 'glow' : 'band' });
  });

  for (const id of dna.halves) {
    const skill = dna.skills.find((x) => x.id === id);
    const grade = skill?.level ?? skill?.tip;
    if (grade == null) continue;
    const A = node(id, grade);
    sticks.push({ key: `${id}:half`, from: A, to: [A[0] * 0.65, A[1], A[2] * 0.65], radius: 0.024, s: strandIndex(strandOfSkill(id)), band: 'none' });
  }
  return { cords, sticks };
}
