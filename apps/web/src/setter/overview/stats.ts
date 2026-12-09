// The Gym overview's numbers, worked out from the gym map's read: the climbs that are up, per grade split by hold colour,
// and per colour. Boulders and routes are counted apart, because a boulder grade and a route grade are different scales.
import type { SetterColor, SetterFloor, WallKind } from '@vekt/shared';

/** A hold colour as the charts paint it. `hex` is null for no colour, or a colour the gym has since retired. */
export type Paint = { key: string; name: string; hex: string | null; hex2: string | null };
export type Count = { paint: Paint; count: number };
/** One bar of the grade chart: a grade (null for no grade) and its climbs by colour, in the gym's colour order. */
export type GradeBar = { grade: number | null; total: number; parts: Count[] };
export type KindStats = { kind: WallKind; total: number; bars: GradeBar[]; colours: Count[] };

const OTHER: Paint = { key: 'other', name: 'Other', hex: null, hex2: null };
/** A boulder chart always reaches V10, as the reports' chart does, so a small gym's chart keeps its shape. */
const BOULDER_TOP = 10;

/** The gym's colours with a count each, in the gym's order, colours with none left out; no or retired colours last as Other. */
function tally(ids: (string | null)[], colors: SetterColor[]): Count[] {
  const known = new Set(colors.map((c) => c.id));
  const n = new Map<string, number>();
  for (const id of ids) {
    const key = id != null && known.has(id) ? id : OTHER.key;
    n.set(key, (n.get(key) ?? 0) + 1);
  }
  const paints: Paint[] = [...colors.map((c) => ({ key: c.id, name: c.name, hex: c.hex, hex2: c.hex2 })), OTHER];
  return paints.filter((p) => n.has(p.key)).map((p) => ({ paint: p, count: n.get(p.key)! }));
}

/** Boulders first, then routes; a kind with nothing up is left out. */
export function gymStats(floor: SetterFloor, colors: SetterColor[], kindOf: (wallId: string) => WallKind): KindStats[] {
  return (['boulder', 'rope'] as const).flatMap((kind) => {
    const climbs = floor.walls.filter((w) => kindOf(w.id) === kind).flatMap((w) => w.climbs);
    if (climbs.length === 0) return [];
    const graded = climbs.flatMap((c) => (c.grade == null ? [] : [c.grade]));
    const top = kind === 'boulder' ? Math.max(BOULDER_TOP, ...graded) : Math.max(0, ...graded);
    const bottom = kind === 'boulder' || graded.length === 0 ? 0 : Math.min(...graded);
    const grades: (number | null)[] = graded.length || kind === 'boulder' ? Array.from({ length: top - bottom + 1 }, (_, i) => bottom + i) : [];
    if (graded.length < climbs.length) grades.push(null);
    const bars = grades.map((grade) => {
      const here = climbs.filter((c) => c.grade === grade);
      return { grade, total: here.length, parts: tally(here.map((c) => c.colorId), colors) };
    });
    return [{ kind, total: climbs.length, bars, colours: tally(climbs.map((c) => c.colorId), colors) }];
  });
}
