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
function face(line: Pt[]): { seg: number[]; total: number } {
  const seg = line.slice(1).map((p, i) => dist(line[i]!, p));
  const loop = seg.reduce((a, b) => a + b, 0);
  const closed = line.length > 3 && dist(line[0]!, line[line.length - 1]!) < 1;
  return { seg, total: closed ? loop / 2 : loop };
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

/** Where the climb at place `pos` of stretch `stretch` sits: the middle of its place, each stretch cut into `stretchSize` places. */
export function placeInSections(line: Pt[], stretches: number, stretchSize: number, stretch: number, pos: number): Pt {
  if (line.length === 0) return [0, 0];
  const { seg, total } = face(line);
  const places = Math.max(1, stretches) * Math.max(1, stretchSize);
  return at(line, seg, ((stretch * stretchSize + pos + 0.5) / places) * total).pt;
}

/** The most stretches a wall is checked for when asking whether a spot was worked out (a plan holds far fewer). */
const MAX_STRETCHES = 120;

/**
 * True when `pin` is the spot the app works out for this place under some stretch count. A wall's count changes when its
 * plan does, so a spot written earlier may be from another count; a spot a setter tapped matches none.
 */
export function isSectionSpot(line: Pt[], stretchSize: number, stretch: number, pos: number, pin: Pt): boolean {
  for (let n = stretch + 1; n <= MAX_STRETCHES; n++) {
    const p = placeInSections(line, n, stretchSize, stretch, pos);
    if (p[0] === pin[0] && p[1] === pin[1]) return true;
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
