// How the setter's gym map opens and where its wall labels go. Labels keep one size on screen at any zoom, so the
// opening view has to leave room for them: fitting the walls alone cuts the labels of the walls at the edges on a phone.
export type Pt = [number, number];
/** x, y, width, height. */
export type Box = [number, number, number, number];
/**
 * A wall's label: where its foot sits in plan units, how long its name is, and how many lines it has when there is room
 * (name, date, age). `short` is the length of its short name (shortName), shown where the full name has no room.
 */
export type Label = { id: string; at: Pt; chars: number; most: 1 | 2 | 3; short?: number; /** Always shown in full where it is (the picked wall's). */ fixed?: boolean; /** Always shown in full: nudged clear where there is room, else where it is (the map board's names). */ always?: boolean };
/** A label that shows: where, with how many lines, and `short` when it shows its short name alone. */
export type Placed = { id: string; at: Pt; lines: number; short?: true };

/**
 * A wall's short name for a crowded map: the last word of its name, which is its number when it has one ("Hummingbird
 * 11" → "11", as the climber map numbers its pieces). Empty when the name is one word, so there is nothing shorter.
 */
export const shortName = (name: string): string => {
  const words = name.trim().split(/\s+/);
  return words.length > 1 ? words[words.length - 1]! : '';
};

/** Pixels kept clear between the gym with its labels and the edge of the map area when it opens. */
export const FIT_MARGIN = 8;
/** Pixels kept clear between two labels. */
const GAP = 2;

/** A label's height on screen, in pixels, for its name plus 0 to 2 lines under it. */
export const labelHeight = (lines: number) => 17 + (lines - 1) * 11;
/** A label's width on screen, in pixels: its name, or the line under it when that is wider ("Nothing up", "12+ weeks old"). */
export const labelWidth = (chars: number, lines: number) => Math.max(chars * 7, lines === 3 ? 82 : lines === 2 ? 60 : 0) + 6;

/** The label's box in plan units, `u` plan units to a pixel: centred on its foot, standing up from it. */
export const labelBox = (at: Pt, chars: number, lines: number, u: number): Box => {
  const w = labelWidth(chars, lines) * u;
  const h = labelHeight(lines) * u;
  return [at[0] - w / 2, at[1] - h, w, h];
};

/** `view` less `margin` pixels on each side, when the view is `widthPx` pixels wide. */
export const inset = (view: Box, widthPx: number, margin = FIT_MARGIN): Box => {
  const m = (margin * view[2]) / widthPx;
  return [view[0] + m, view[1] + m, view[2] - 2 * m, view[3] - 2 * m];
};

/**
 * The view that shows the whole gym and every label in full inside a `size` pixel area, `margin` pixels clear on each
 * side. `geom` is the box around the walls and floor in plan units. The view has the
 * area's own shape, so one plan unit is the same number of pixels across and down.
 */
export function fitBox(geom: Box, labels: Label[], size: { w: number; h: number }, margin = FIT_MARGIN): Box {
  const w = Math.max(1, size.w - 2 * margin);
  const h = Math.max(1, size.h - 2 * margin);
  // The gym with its labels at `s` pixels to a plan unit, in pixels.
  const extent = (s: number) => {
    let l = geom[0] * s;
    let r = (geom[0] + geom[2]) * s;
    let t = geom[1] * s;
    let b = (geom[1] + geom[3]) * s;
    for (const lb of labels) {
      const half = labelWidth(lb.chars, lb.most) / 2;
      l = Math.min(l, lb.at[0] * s - half);
      r = Math.max(r, lb.at[0] * s + half);
      t = Math.min(t, lb.at[1] * s - labelHeight(lb.most));
      b = Math.max(b, lb.at[1] * s);
    }
    return { l, r, t, b };
  };
  // Start where the walls alone fit and step down until the labels fit too.
  let s = Math.min(w / Math.max(geom[2], 1e-6), h / Math.max(geom[3], 1e-6));
  for (let i = 0; i < 200; i++) {
    const e = extent(s);
    if (e.r - e.l <= w && e.b - e.t <= h) break;
    s *= 0.98;
  }
  const e = extent(s);
  return [((e.l + e.r) / 2 - size.w / 2) / s, ((e.t + e.b) / 2 - size.h / 2) / s, size.w / s, size.h / s];
}

/** Where a name alone may move to, in pixels from its own spot, when it doesn't fit there: just above or below first. */
const NUDGES: Pt[] = [
  [0, -14],
  [0, 14],
  [-24, -10],
  [24, -10],
  [-24, 10],
  [24, 10],
];

/**
 * Which labels show, with how many lines and where, so no label covers another or anything in `taken` (the picked
 * wall's dots). Names come first, the ones nearest the view's side edges before the rest (they have the fewest places
 * to go): every wall gets its name where there is room, moved a little when its own spot is taken. A wall whose name
 * has no room anywhere near gets its short name (its number) at its own spot or just above or below it, and is left
 * off only when even that has no room (zooming in brings it back). Then each full label, in the same order, gets its
 * date and age lines back while they cover nothing. Every label stays inside `within` (the opening
 * view less its margin), so none is cut by the edge of the screen when the map opens.
 */
export function placeLabels(labels: Label[], u: number, taken: Box[] = [], within?: Box): Placed[] {
  const gap = GAP * u;
  const apart = (a: Box, b: Box) => a[0] >= b[0] + b[2] + gap || b[0] >= a[0] + a[2] + gap || a[1] >= b[1] + b[3] + gap || b[1] >= a[1] + a[3] + gap;
  const placed: { label: Label; at: Pt; lines: number; box: Box; short?: true }[] = [];
  const inside = (b: Box) => !within || (b[0] >= within[0] && b[1] >= within[1] && b[0] + b[2] <= within[0] + within[2] && b[1] + b[3] <= within[1] + within[3]);
  const free = (b: Box, but?: Label) => inside(b) && taken.every((t) => apart(b, t)) && placed.every((p) => p.label === but || apart(b, p.box));
  const put = (label: Label, at: Pt, lines: number) => placed.push({ label, at, lines, box: labelBox(at, label.chars, lines, u) });
  const nudged = (l: Label, nudges: Pt[]) => [l.at, ...nudges.map(([dx, dy]): Pt => [l.at[0] + dx * u, l.at[1] + dy * u])];

  for (const l of labels) if (l.fixed) put(l, l.at, l.most);
  const edge = (l: Label) => (within ? Math.min(l.at[0] - within[0], within[0] + within[2] - l.at[0]) : 0);
  const order = [...labels].sort((a, b) => edge(a) - edge(b));
  for (const l of order) {
    if (l.fixed) continue;
    const at = nudged(l, NUDGES).find((p) => free(labelBox(p, l.chars, 1, u))) ?? (l.always ? l.at : undefined);
    if (at) put(l, at, 1);
  }
  // Straight up or down only, so a number never drifts beside a neighbour's wall.
  for (const l of order) {
    if (l.fixed || !l.short || placed.some((p) => p.label === l)) continue;
    const at = nudged(l, NUDGES.slice(0, 2)).find((p) => free(labelBox(p, l.short!, 1, u)));
    if (at) placed.push({ label: l, at, lines: 1, box: labelBox(at, l.short, 1, u), short: true });
  }
  for (const p of placed) {
    if (p.short) continue;
    for (let lines = p.label.most; lines > p.lines; lines--) {
      const box = labelBox(p.at, p.label.chars, lines, u);
      if (!free(box, p.label)) continue;
      p.lines = lines;
      p.box = box;
      break;
    }
  }
  // In the order given, so the caller's keys and paint order hold.
  return labels.flatMap((l) => placed.filter((p) => p.label === l).map((p): Placed => (p.short ? { id: l.id, at: p.at, lines: p.lines, short: true } : { id: l.id, at: p.at, lines: p.lines })));
}

/**
 * How the map opens: the whole gym with its labels inside the map area. Fitted twice: first with room for every
 * label, then again for the labels that found a place in full, so no room is kept at an edge for a label that isn't
 * shown (or shows only its short name, which needs no room kept).
 */
export function openingView(geom: Box, labels: Label[], size: { w: number; h: number }): Box {
  const first = fitBox(geom, labels, size);
  const shown = new Set(placeLabels(labels, first[2] / size.w, [], inset(first, size.w)).flatMap((p) => (p.short ? [] : [p.id])));
  return fitBox(geom, labels.filter((l) => shown.has(l.id)), size);
}

/** The translate and scale that draw `box` (plan units) filling a `size` pixel area, centred where the shapes differ. */
export function viewOfBox(box: Box, size: { w: number; h: number }): { x: number; y: number; k: number } {
  const k = Math.min(size.w / box[2], size.h / box[3]);
  return { k, x: (size.w - box[2] * k) / 2 - box[0] * k, y: (size.h - box[3] * k) / 2 - box[1] * k };
}
