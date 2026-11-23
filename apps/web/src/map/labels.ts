// Label placement in screen space. Every wall (or pooled region) gets one short tag with a
// state glyph; only the focused wall carries its full readout. Placement is greedy, highest
// priority first: each tag tries its own anchor, then a few spots around it, and is rejected
// where it would touch another tag, a reserved box, the selected wall, or (first pass) the
// body of another wall. A tag that had to move gets a short leader back to its anchor.
import type { Box, Pt } from './model';

export type Glyph = 'held' | 'contested' | 'fading' | null;
/** The ink a held glyph prints in: cobalt (you, your crew), vermilion (anyone else), ink (no holder). */
export type GlyphInk = 'c' | 'v' | 'k';

export type LabelInput = {
  /** The wall a tap on this tag selects. */
  id: string;
  anchor: Pt;
  /** Short tag: a zone number or a 2-letter code. */
  text: string;
  glyph: Glyph;
  /** Ink of a held glyph; ink when left off. */
  glyphInk?: GlyphInk;
  priority: number;
  /** Full readout; only set for the focused (selected) wall. */
  focusText?: string;
  /** Walls this tag speaks for; their own bodies may sit under it. */
  owns: string[];
};

export type PlacedLabel = {
  id: string;
  mode: 'tag' | 'focus';
  text: string;
  glyph: Glyph;
  glyphInk: GlyphInk;
  anchor: Pt;
  box: Box;
  /** Present only when the tag moved off its anchor: [anchor, nearest point of the box]. */
  leader: [Pt, Pt] | null;
};

export type Metrics = { fontSize: number; charW: number; rowH: number; glyph: number; pad: number };

/** Hanken Grotesk is proportional: charW is a slightly generous average. The TV runs larger. */
export const metricsFor = (tv: boolean): Metrics => {
  const fontSize = tv ? 16 : 12;
  return { fontSize, charW: fontSize * 0.56, rowH: Math.round(fontSize * 1.5), glyph: Math.round(fontSize * 0.75), pad: tv ? 6 : 4 };
};

/** A wall's screen footprint: its whole bounding box, and tighter boxes around each face. */
export type WallBox = { id: string; box: Box; parts: Box[] };
export type LayoutOpts = {
  bounds: Box;
  /** Reserved screen boxes (the wall sheet). */
  avoid?: Box[];
  /** Screen bounding boxes of every wall. */
  walls?: WallBox[];
  selectedId?: string | null;
  metrics?: Metrics;
};

const GAP = 2; // clear air kept between tags
const hit = (a: Box, b: Box, m = 0) => a[0] < b[2] + m && b[0] < a[2] + m && a[1] < b[3] + m && b[1] < a[3] + m;

export const tagWidth = (text: string, glyph: Glyph, m: Metrics) => text.length * m.charW + m.pad * 2 + (glyph ? m.glyph + m.pad : 0);

/** Candidate centres: on the anchor, then rings around it, up and out first (dimension style). */
function* centres(a: Pt, w: number, h: number): Generator<[Pt, boolean]> {
  yield [a, false];
  const dirs: Pt[] = [[0, -1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [1, 1], [-1, 1]];
  for (const g of [8, 20, 36, 56]) {
    for (const [dx, dy] of dirs) yield [[a[0] + dx * (g + w / 2), a[1] + dy * (g + h / 2)], true];
  }
}

const nearest = (b: Box, p: Pt): Pt => [Math.min(b[2], Math.max(b[0], p[0])), Math.min(b[3], Math.max(b[1], p[1]))];

export function layoutLabels(items: LabelInput[], o: LayoutOpts): PlacedLabel[] {
  const m = o.metrics ?? metricsFor(false);
  const walls = o.walls ?? [];
  const selectedBox = o.selectedId ? walls.find((w) => w.id === o.selectedId)?.box : undefined;
  const taken: Box[] = [...(o.avoid ?? [])];
  const placed: PlacedLabel[] = [];
  const sorted = [...items].sort((a, b) => b.priority - a.priority || (a.id < b.id ? -1 : 1));

  for (const it of sorted) {
    const variants: { mode: 'tag' | 'focus'; text: string }[] = [];
    if (it.focusText) variants.push({ mode: 'focus', text: it.focusText });
    variants.push({ mode: 'tag', text: it.text });
    const bodies = walls.filter((w) => !it.owns.includes(w.id)).flatMap((w) => w.parts);
    let done = false;
    for (const v of variants) {
      const glyph = it.glyph;
      const w = tagWidth(v.text, glyph, m);
      const h = m.rowH;
      // Pass 0 also keeps off other walls' bodies; pass 1 only keeps tags apart.
      for (const pass of [0, 1]) {
        for (const [c, moved] of centres(it.anchor, w, h)) {
          const box: Box = [c[0] - w / 2, c[1] - h / 2, c[0] + w / 2, c[1] + h / 2];
          if (box[0] < o.bounds[0] || box[2] > o.bounds[2] || box[1] < o.bounds[1] || box[3] > o.bounds[3]) continue;
          if (taken.some((t) => hit(t, box, GAP))) continue;
          if (selectedBox && hit(selectedBox, box)) continue;
          if (pass === 0 && bodies.some((b) => hit(b, box))) continue;
          taken.push(box);
          const near = nearest(box, it.anchor);
          placed.push({
            id: it.id,
            mode: v.mode,
            text: v.text,
            glyph,
            glyphInk: it.glyphInk ?? 'k',
            anchor: it.anchor,
            box,
            leader: moved && Math.hypot(near[0] - it.anchor[0], near[1] - it.anchor[1]) > 3 ? [it.anchor, near] : null,
          });
          done = true;
          break;
        }
        if (done) break;
      }
      if (done) break;
    }
  }
  return placed;
}
