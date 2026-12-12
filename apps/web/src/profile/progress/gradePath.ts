// The grade path on You (territory-core plan, step 5; Duolingo's path, Kaya's per-grade badges): one row per grade from
// your easiest send to one above your hardest, each with three marks (Sent, 5 sends, Flash), and one next mark lit.
import type { Pyramid } from '@vekt/shared';

export const FIVE = 5;

export type PathRow = {
  grade: number;
  sends: number;
  marks: { sent: boolean; five: boolean; flash: boolean };
  /** The lit next step on this row ("3 of 5 sends", "First send"); null on every other row. */
  next: string | null;
};

/** Hardest first, as the pyramid reads. [] with no sends. */
export function gradePath(p: Pyramid): PathRow[] {
  const sent = p.rows.filter((r) => r.sends > 0);
  if (p.hardest === null || sent.length === 0) return [];
  const hardest = p.hardest;
  const easiest = Math.min(...sent.map((r) => r.grade));
  const at = (g: number) => p.rows.find((r) => r.grade === g) ?? { grade: g, sends: 0, flashes: 0 };
  // Next: the grade below your hardest, then your hardest, until each has 5 sends; then a first send one grade up.
  const nextGrade = [hardest - 1, hardest].find((g) => g >= easiest && at(g).sends < FIVE) ?? hardest + 1;
  const rows: PathRow[] = [];
  for (let g = hardest + 1; g >= easiest; g--) {
    const r = at(g);
    rows.push({
      grade: g,
      sends: r.sends,
      marks: { sent: r.sends > 0, five: r.sends >= FIVE, flash: r.flashes > 0 },
      next: g !== nextGrade ? null : r.sends === 0 ? 'First send' : `${r.sends} of ${FIVE} sends`,
    });
  }
  return rows;
}
