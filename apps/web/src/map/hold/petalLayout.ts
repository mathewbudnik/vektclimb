// Where the three petals of the hold menu go around a climb: the wedge outlines and label spots, flipped to the
// other side near a screen edge and tilted near the top or bottom. A port of the approved flick-log prototype's
// wedge() and layout() (docs/prototypes/flick-log/template.html). Pure maths, no DOM.
import type { Pt } from '../model';

export type Side = 1 | -1;

export const R0 = 50; // inner radius, px
export const R1 = 150; // outer radius
export const RC = 14; // corner radius
export const HALF = 23; // half a petal's sweep, degrees
export const STEP = 50; // degrees between petals
export const BOX = 200; // the petal's box is 2*BOX square, the climb at its middle
export const GROW = 1.07; // a picked petal's scale
export const TOP_CLEAR = 56; // px kept free at the top of the layer
export const BOTTOM_CLEAR = 70;
export const EDGE = 6;

export type Petal = {
  action: 'flash' | 'send' | 'try';
  /** Middle angle in degrees, 0 = east, clockwise on screen (y down). */
  angle: number;
  /** A CSS `path("...")` argument (the string inside the quotes) in the 2*BOX box. */
  path: string;
  /** Where the icon and name sit, in the box. */
  label: Pt;
  /** The petal's middle as an offset from the climb, for pickPetal (radius 105). */
  centre: Pt;
  /** The highlight's position in the box (the prototype's --hx / --hy). */
  glow: Pt;
};
export type PetalLayout = { side: Side; petals: [Petal, Petal, Petal] };

const SLOTS = [
  { action: 'flash', offset: -STEP },
  { action: 'send', offset: 0 },
  { action: 'try', offset: STEP },
] as const;
const rad = (a: number) => (a * Math.PI) / 180;
const pt = (r: number, a: number) => `${(BOX + Math.cos(a) * r).toFixed(1)} ${(BOX + Math.sin(a) * r).toFixed(1)}`;

/** The wedge outline for a petal whose middle is at `mid` degrees. */
export function wedgePath(mid: number): string {
  const a0 = rad(mid - HALF);
  const a1 = rad(mid + HALF);
  const di = (RC / R0) * 0.8;
  const dn = RC / R1;
  return `M${pt(R0 + RC, a0)}L${pt(R1 - RC, a0)}Q${pt(R1, a0)} ${pt(R1, a0 + dn)}A${R1} ${R1} 0 0 1 ${pt(R1, a1 - dn)}Q${pt(R1, a1)} ${pt(R1 - RC, a1)}L${pt(R0 + RC, a1)}Q${pt(R0, a1)} ${pt(R0, a1 - di)}A${R0} ${R0} 0 0 0 ${pt(R0, a0 + di)}Q${pt(R0, a0)} ${pt(R0 + RC, a0)}Z`;
}

const acosDeg = (v: number) => (Math.acos(Math.max(-1, Math.min(1, v))) * 180) / Math.PI;

/**
 * The three petals for a climb at `origin` in a layer of `size` px. Opens on `preferred` unless the petals would
 * pass the layer's edge on that side, then the other side. Near the top or bottom it tilts to stay on screen.
 * Flash is always the upper petal, Send the middle, Try the lower, on both sides.
 */
export function petalLayout([x, y]: Pt, [w, h]: [number, number], preferred: Side): PetalLayout {
  const ext = STEP + HALF;
  const re = R1 * GROW + EDGE;
  let side = preferred;
  if (side > 0 && x + re > w - EDGE) side = -1;
  else if (side < 0 && x - re < EDGE) side = 1;
  const lt = Math.max(0, acosDeg((y - TOP_CLEAR) / re) - (90 - ext));
  const lb = Math.max(0, acosDeg((h - BOTTOM_CLEAR - y) / re) - (90 - ext));
  const tilt = lt - lb;
  const base = side > 0 ? tilt : 180 - tilt;
  const labelR = (R0 + R1) / 2 + 4;
  const petals = SLOTS.map(({ action, offset }): Petal => {
    const angle = base + offset * side;
    const a = rad(angle);
    return {
      action,
      angle,
      path: wedgePath(angle),
      label: [BOX + Math.cos(a) * labelR, BOX + Math.sin(a) * labelR],
      centre: [Math.cos(a) * 105, Math.sin(a) * 105],
      glow: [BOX + Math.cos(a) * (R1 - 30) - 40, BOX + Math.sin(a) * (R1 - 30) - 50],
    };
  }) as [Petal, Petal, Petal];
  return { side, petals };
}
