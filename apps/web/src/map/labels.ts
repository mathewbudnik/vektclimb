// Callout placement in screen space: greedy, highest priority first. Each wall gets its full
// readout if it fits, else its short key tag, else nothing; no two labels overlap.
import type { Box, Pt } from './model';

export type LabelInput = { id: string; anchor: Pt; full: string; key: string; priority: number };
export type PlacedLabel = {
  id: string;
  mode: 'full' | 'key';
  text: string;
  anchor: Pt;
  /** Leader elbow and the text box (screen px). */
  elbow: Pt;
  box: Box;
  side: 1 | -1;
};

export const CHAR_W = 6.6; // IBM Plex Mono at 11 px
export const ROW_H = 16;
const PAD = 4;

const hit = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** `fullOk(id)` says whether a wall may use its full readout (phones at overview zoom use keys). */
export function layoutLabels(
  items: LabelInput[],
  bounds: Box,
  avoid: Box[] = [],
  fullOk: (id: string) => boolean = () => true,
): PlacedLabel[] {
  const placed: PlacedLabel[] = [];
  const taken: Box[] = [...avoid];
  const sorted = [...items].sort((a, b) => b.priority - a.priority || (a.id < b.id ? -1 : 1));

  for (const it of sorted) {
    for (const mode of fullOk(it.id) ? (['full', 'key'] as const) : (['key'] as const)) {
      const text = mode === 'full' ? it.full : it.key;
      const w = text.length * CHAR_W + PAD * 2;
      const rise = mode === 'full' ? [26, 44, 62] : [14, 24];
      let done = false;
      // Leader goes up and out (dimension style), right first, then left, then down.
      for (const dy of [...rise.map((r) => -r), ...rise]) {
        for (const side of [1, -1] as const) {
          const elbow: Pt = [it.anchor[0] + side * Math.abs(dy) * 0.5, it.anchor[1] + dy];
          const x0 = side === 1 ? elbow[0] : elbow[0] - w;
          const box: Box = [x0, elbow[1] - ROW_H + 3, x0 + w, elbow[1] + 3];
          if (box[0] < bounds[0] || box[2] > bounds[2] || box[1] < bounds[1] || box[3] > bounds[3]) continue;
          if (taken.some((t) => hit(t, box))) continue;
          taken.push(box);
          placed.push({ id: it.id, mode, text, anchor: it.anchor, elbow, box, side });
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
