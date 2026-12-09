// The Setters page's numbers, worked out from its read: for each setter, per wall kind, how many climbs they are
// credited on, the grade and the colour they set most, and the grade chart's bars. Boulders and routes stay apart,
// because a boulder grade and a route grade are different scales.
import type { SetterCards, SetterColor } from '@vekt/shared';
import { kindStats, type KindStats, type Paint } from '../overview/stats';

export type SetterKind = KindStats & {
  /** The grade with the most climbs (the easier one on a tie); null when none of their climbs has a grade. */
  topGrade: number | null;
  /** The gym colour with the most climbs (the gym's first on a tie); null when none of their climbs has one. */
  topColour: Paint | null;
};
export type SetterCardView = { staffId: string; name: string; onTeam: boolean; total: number; kinds: SetterKind[] };

function withTops(stats: KindStats): SetterKind {
  const graded = stats.bars.filter((b) => b.grade != null && b.total > 0);
  const known = stats.colours.filter((c) => c.paint.hex != null);
  const most = <T extends { n: number }>(rows: T[]) => rows.reduce<T | null>((best, r) => (best == null || r.n > best.n ? r : best), null);
  return {
    ...stats,
    topGrade: most(graded.map((b) => ({ n: b.total, grade: b.grade })))?.grade ?? null,
    topColour: most(known.map((c) => ({ n: c.count, paint: c.paint })))?.paint ?? null,
  };
}

/** A card per setter in the read's order (most climbs first); boulders before routes inside a card. */
export function setterCardViews(read: SetterCards, colors: SetterColor[]): SetterCardView[] {
  return read.setters.map((s) => {
    const kinds = (['boulder', 'rope'] as const).flatMap((kind) => {
      const stats = kindStats(kind, s.cells.filter((c) => c.kind === kind), colors);
      return stats ? [withTops(stats)] : [];
    });
    return { staffId: s.staffId, name: s.name, onTeam: s.onTeam, total: kinds.reduce((n, k) => n + k.total, 0), kinds };
  });
}
