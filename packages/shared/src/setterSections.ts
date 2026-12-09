// Sections (round 4, track S): a boulder wall's line cut into its stretches, fresh each reset, and where each climb of a
// stretch sits on it. Nothing is stored: a wall with N stretches is N equal lengths of its line, left to right, and a
// climb sits at the middle of its place in its stretch. The worker writes the spot when a climb is taken or moved.

type Pt = [number, number];

export type Section = { stretch: number; line: Pt[]; mid: Pt };

const round1 = (n: number) => Math.round(n * 10) / 10;
const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/**
 * The part of a wall's line that climbs go on, as lengths: a line that closes on itself is the wall's outline (out along
 * one face, back along the other), so only its first half is used, as the worker's `spread` does.
 */
function face(line: Pt[]): { seg: number[]; total: number; closed: boolean } {
  const seg = line.slice(1).map((p, i) => dist(line[i]!, p));
  const loop = seg.reduce((a, b) => a + b, 0);
  const closed = line.length > 3 && dist(line[0]!, line[line.length - 1]!) < 1;
  return { seg, total: closed ? loop / 2 : loop, closed };
}

/**
 * How far in front of a wall's face a worked-out spot stands, in plan units: the step a tapped spot takes (geometry's
 * TAP_OUT). A spot on the outline itself is drawn inside the wall block and can't be seen in the setter's wall drawing.
 */
const OUT = 5;

const inside = (p: Pt, poly: Pt[]): boolean => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = [poly[i]!, poly[j]!];
    if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
  }
  return hit;
};

/**
 * A spot on a wall outline's face, stepped out onto the floor in front of it. An open line has no inside to step away
 * from, and a step that would land inside the wall (a tight inside corner) is not taken.
 */
function stepOut(line: Pt[], i: number, pt: Pt): Pt {
  const [a, b] = [line[i]!, line[i + 1]!];
  const len = dist(a, b);
  if (len === 0) return pt;
  let area2 = 0;
  for (let k = 0; k < line.length - 1; k++) area2 += line[k]![0] * line[k + 1]![1] - line[k + 1]![0] * line[k]![1];
  const turn = area2 >= 0 ? 1 : -1;
  const p: Pt = [round1(pt[0] + (turn * (b[1] - a[1]) * OUT) / len), round1(pt[1] - (turn * (b[0] - a[0]) * OUT) / len)];
  return inside(p, line) ? pt : p;
}

/** The point `d` along the line, by length, and the segment it is on. */
function at(line: Pt[], seg: number[], d: number): { pt: Pt; i: number } {
  if (line.length === 1) return { pt: line[0]!, i: 0 };
  let left = d;
  for (let i = 0; i < seg.length; i++) {
    const l = seg[i]!;
    if (left <= l || i === seg.length - 1) {
      const t = l === 0 ? 0 : Math.min(1, left / l);
      const [a, b] = [line[i]!, line[i + 1]!];
      return { pt: [round1(a[0] + (b[0] - a[0]) * t), round1(a[1] + (b[1] - a[1]) * t)], i };
    }
    left -= l;
  }
  return { pt: line[line.length - 1]!, i: seg.length - 1 };
}

/** The wall's line cut into `stretches` equal lengths, in order along it. */
export function sectionsOf(line: Pt[], stretches: number): Section[] {
  if (line.length === 0 || stretches < 1) return [];
  const { seg, total } = face(line);
  return Array.from({ length: stretches }, (_, n) => {
    const from = at(line, seg, (n / stretches) * total);
    const to = at(line, seg, ((n + 1) / stretches) * total);
    // the line's own corners between the two ends stay in the piece
    const corners = line.slice(from.i + 1, to.i + 1).filter((p) => dist(p, from.pt) > 0.05 && dist(p, to.pt) > 0.05);
    return { stretch: n, line: [from.pt, ...corners, to.pt], mid: at(line, seg, ((n + 0.5) / stretches) * total).pt };
  });
}

/**
 * Where the climb at place `pos` of stretch `stretch` sits: the middle of its place, each stretch cut into `stretchSize`
 * places. On an open line that is the worker's even `spread`; on a wall outline it is that point stepped out from the face.
 */
export function placeInSections(line: Pt[], stretches: number, stretchSize: number, stretch: number, pos: number): Pt {
  if (line.length === 0) return [0, 0];
  const { seg, total, closed } = face(line);
  const places = Math.max(1, stretches) * Math.max(1, stretchSize);
  const { pt, i } = at(line, seg, ((stretch * stretchSize + pos + 0.5) / places) * total);
  return closed ? stepOut(line, i, pt) : pt;
}

/** The most stretches a wall is checked for when asking whether a spot was worked out (a plan holds far fewer). */
const MAX_STRETCHES = 120;
/** The largest stretch size a wall can have (the wall settings' limit). */
const MAX_STRETCH_SIZE = 12;

/**
 * True when `pin` is the spot the app works out for this place under some stretch count and stretch size. A wall's count
 * changes when its plan does and its size when its settings do, so a spot written earlier may be from another count or
 * size; a spot a setter tapped matches none. `stretchSize`, the wall's size now, is tried first.
 */
export function isSectionSpot(line: Pt[], stretchSize: number, stretch: number, pos: number, pin: Pt): boolean {
  const sizes = [stretchSize, ...Array.from({ length: MAX_STRETCH_SIZE }, (_, i) => i + 1).filter((z) => z !== stretchSize && z > pos)];
  for (const size of sizes) {
    for (let n = stretch + 1; n <= MAX_STRETCHES; n++) {
      const p = placeInSections(line, n, size, stretch, pos);
      if (p[0] === pin[0] && p[1] === pin[1]) return true;
    }
  }
  return false;
}

const nth = (n: number) => (n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);

/** A stretch named by where it is on its wall: "left", "2nd from left", "middle", "right". Never a number on its own. */
export function sectionPlace(stretch: number, stretches: number): string {
  if (stretches <= 1) return 'whole wall';
  if (stretch === 0) return 'left';
  if (stretch === stretches - 1) return 'right';
  if (stretches % 2 === 1 && stretch === (stretches - 1) / 2) return 'middle';
  return stretch < stretches / 2 ? `${nth(stretch + 1)} from left` : `${nth(stretches - stretch)} from right`;
}
