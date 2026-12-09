// The Setters page's numbers, worked out from its read: for each setter and one wall kind, how many climbs they are
// credited on, the grade and the colour they set most, the grade chart's bars, and their gems per colour. Boulders and
// routes are shown one at a time, as in Plastic, because a boulder grade and a route grade are different scales.
import type { SetterCards, SetterColor, WallKind } from '@vekt/shared';
import { kindStats, type Count, type KindStats, type Paint } from '../overview/stats';

export type SetterStats = KindStats & {
  /** The grade with the most climbs (the easier one on a tie); null when none of their climbs has a grade. */
  topGrade: number | null;
  /** The gym colour with the most climbs (the gym's first on a tie); null when none of their climbs has one. */
  topColour: Paint | null;
  /** Their gems per colour, in the gym's colour order; empty with no gems. */
  gems: Count[];
};
/** `stats` is null when they have no climbs of the kind shown. */
export type SetterCardView = { staffId: string; name: string; onTeam: boolean; kind: WallKind; total: number; stats: SetterStats | null };

const most = <T extends { n: number }>(rows: T[]) => rows.reduce<T | null>((best, r) => (best == null || r.n > best.n ? r : best), null);

/** A card per setter for one wall kind, most climbs of that kind first (the read's order on a tie). */
export function setterCardViews(read: SetterCards, colors: SetterColor[], kind: WallKind): SetterCardView[] {
  const cards = read.setters.map((s): SetterCardView => {
    const cells = s.cells.filter((c) => c.kind === kind);
    const stats = kindStats(kind, cells, colors);
    const gems = kindStats(kind, cells.filter((c) => c.gems > 0).map((c) => ({ ...c, count: c.gems })), colors)?.colours ?? [];
    return {
      staffId: s.staffId,
      name: s.name,
      onTeam: s.onTeam,
      kind,
      total: stats?.total ?? 0,
      stats: stats && {
        ...stats,
        topGrade: most(stats.bars.filter((b) => b.grade != null && b.total > 0).map((b) => ({ n: b.total, grade: b.grade })))?.grade ?? null,
        topColour: most(stats.colours.filter((c) => c.paint.hex != null).map((c) => ({ n: c.count, paint: c.paint })))?.paint ?? null,
        gems,
      },
    };
  });
  // Array.prototype.sort is stable, so equal counts keep the read's order.
  return cards.sort((a, b) => b.total - a.total);
}

/** True when any setter is credited on any climb, of either kind. */
export const anyCredited = (read: SetterCards) => read.setters.some((s) => s.cells.length > 0);
