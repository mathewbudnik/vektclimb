// Wall lines (the wall line editor): move or turn a wall's line, and carry the dots placed on it along, so each keeps its
// share of the way along the wall and its distance off the line. Pure, in gym-map plan units.
import { GYM_FRAME } from './setterAdmin';

export type LinePt = [number, number];

const round1 = (n: number) => Math.round(n * 10) / 10;
const dist = (a: LinePt, b: LinePt) => Math.hypot(b[0] - a[0], b[1] - a[1]);

function halfway(line: LinePt[]): LinePt {
  const seg = line.slice(1).map((p, i) => dist(line[i]!, p));
  let d = seg.reduce((a, b) => a + b, 0) / 2;
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i]!) {
      const t = seg[i] ? d / seg[i]! : 0;
      const [a, b] = [line[i]!, line[i + 1]!];
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }
    d -= seg[i]!;
  }
  return line[line.length - 1]!;
}

/** The point halfway along a line, for the wall's label. */
export function midpoint(line: LinePt[]): LinePt {
  const [x, y] = halfway(line);
  return [round1(x), round1(y)];
}

/**
 * A wall's face from its stored outline. The outline goes out along the face, back along a copy of it, and closes on the
 * first point (2n + 1 points for an n-point face), so the face is its first half. An open line is its own face.
 */
export function faceOf(outline: LinePt[]): LinePt[] {
  const closed = outline.length >= 5 && outline.length % 2 === 1 && dist(outline[0]!, outline[outline.length - 1]!) < 1;
  return closed ? outline.slice(0, (outline.length - 1) / 2) : outline;
}

/** A point kept inside the gym frame and rounded to 0.1, the rule the worker's cleanLine applies to a saved line. */
export const clampToFrame = ([x, y]: LinePt): LinePt => [round1(Math.min(GYM_FRAME[0], Math.max(0, x))), round1(Math.min(GYM_FRAME[1], Math.max(0, y)))];

export const moveLine = (face: LinePt[], dx: number, dy: number): LinePt[] => (face.length < 2 ? face : face.map(([x, y]) => [round1(x + dx), round1(y + dy)]));

/** The line turned `degrees` clockwise on the screen (the plan's y runs down) about its own middle. */
export function turnLine(face: LinePt[], degrees: number): LinePt[] {
  if (face.length < 2) return face;
  const [cx, cy] = halfway(face);
  const r = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(r), Math.sin(r)];
  return face.map(([x, y]) => [round1(cx + (x - cx) * cos - (y - cy) * sin), round1(cy + (x - cx) * sin + (y - cy) * cos)]);
}

/**
 * Where a point sits on a line: how far along it (plan units, below 0 or past the total when the point is beyond an end),
 * and how far off it (left of the way along is positive).
 */
function placeOn(face: LinePt[], pin: LinePt): { along: number; total: number; off: number } {
  const lens = face.slice(1).map((p, i) => dist(face[i]!, p));
  const total = lens.reduce((a, b) => a + b, 0);
  let best = { gap: Infinity, along: 0, off: 0 };
  let before = 0;
  face.slice(1).forEach((b, i) => {
    const a = face[i]!;
    const len = lens[i]!;
    if (len > 0) {
      const [ux, uy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      const [px, py] = [pin[0] - a[0], pin[1] - a[1]];
      const raw = px * ux + py * uy;
      const t = Math.min(len, Math.max(0, raw));
      const gap = Math.hypot(px - ux * t, py - uy * t);
      // Past an end of the whole line the spot keeps counting along that end segment; at a joint it stays on the joint.
      const along = before + (i === 0 && raw < 0 ? raw : i === lens.length - 1 && raw > len ? raw : t);
      // The left side is the one outlineOf puts the back of the wall on.
      if (gap < best.gap - 1e-9) best = { gap, along, off: px * -uy + py * ux };
    }
    before += len;
  });
  return { along: best.along, total, off: best.off };
}

/**
 * The pin at the same share along `newFace`, and the same signed distance off it, as `pin` has on `oldFace`. A pin
 * beyond an end of the old line lands the same distance beyond the same end of the new one. Rounded to 0.1.
 */
export function carryPin(oldFace: LinePt[], newFace: LinePt[], pin: LinePt): LinePt {
  const { along, total: was, off } = placeOn(oldFace, pin);
  const lens = newFace.slice(1).map((p, i) => dist(newFace[i]!, p));
  const total = lens.reduce((a, b) => a + b, 0);
  if (total === 0 || was === 0) return [round1(newFace[0]![0]), round1(newFace[0]![1])];
  // Inside the line: the same share. Beyond an end: the same distance past it.
  let want = along < 0 ? along : along > was ? total + (along - was) : (along / was) * total;
  for (let i = 0; i < lens.length; i++) {
    if (want <= lens[i]! || i === lens.length - 1) {
      const len = lens[i]!;
      const t = len ? want / len : 0;
      const [a, b] = [newFace[i]!, newFace[i + 1]!];
      const [ux, uy] = len ? [(b[0] - a[0]) / len, (b[1] - a[1]) / len] : [0, 0];
      return [round1(a[0] + (b[0] - a[0]) * t - uy * off), round1(a[1] + (b[1] - a[1]) * t + ux * off)];
    }
    want -= lens[i]!;
  }
  return newFace[newFace.length - 1]!;
}
