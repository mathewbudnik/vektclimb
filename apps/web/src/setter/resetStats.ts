// The reset screen's Projected Stats, worked out the way Plastic's reset page does (`WallResetView.jsx`): the wall as it
// will be, the set it replaces, and the gym's boulders (or routes) with this wall's old set taken out on a full reset
// and kept on a fill-in, plus the new counts. Also Reset colours, and Plastic's verdict of a count against its target.
import type { SetterColor, SetterFloor, WallKind } from '@vekt/shared';
import { kindStats, type KindStats, type Tallied } from './overview/stats';
import type { Counts } from './plan';

export type ResetMode = 'full' | 'fill';

/** The grid's counts as tallies for the charts ("none" is no grade). */
const talliedOf = (counts: Counts): Tallied[] =>
  Object.entries(counts).flatMap(([colorId, row]) =>
    Object.entries(row).flatMap(([g, count]) => (count > 0 ? [{ colorId, grade: g === 'none' ? null : Number(g), count }] : [])),
  );

const one = (c: { colorId: string | null; grade: number | null }): Tallied => ({ colorId: c.colorId, grade: c.grade, count: 1 });

export type Projection = {
  /** The new climbs alone; null with none. */
  wall: KindStats | null;
  /** The set the reset replaces (or a fill-in adds to), unstripped climbs only; null with none. */
  previous: KindStats | null;
  /** The gym after the reset; null when nothing of this kind would be up. */
  gym: KindStats | null;
  added: number;
  /** Climbs on the wall afterwards: the new ones, plus the set's on a fill-in. */
  wallTotal: number;
};

export function projectReset(o: {
  mode: ResetMode;
  kind: WallKind;
  counts: Counts;
  wallId: string;
  wallClimbs: { colorId: string | null; grade: number | null; stripped?: boolean }[];
  floor: SetterFloor | undefined;
  kindOf: (wallId: string) => WallKind;
  colors: SetterColor[];
}): Projection {
  const added = talliedOf(o.counts);
  const before = o.wallClimbs.filter((c) => !c.stripped).map(one);
  const gymNow = (o.floor?.walls ?? []).filter((w) => o.kindOf(w.id) === o.kind && (o.mode === 'fill' || w.id !== o.wallId)).flatMap((w) => w.climbs.map(one));
  const n = added.reduce((a, c) => a + c.count, 0);
  return {
    wall: kindStats(o.kind, added, o.colors),
    previous: kindStats(o.kind, before, o.colors),
    gym: o.floor ? kindStats(o.kind, [...gymNow, ...added], o.colors) : null,
    added: n,
    wallTotal: n + (o.mode === 'fill' ? before.length : 0),
  };
}

/** Reset colours: every count moved onto one colour, grade by grade. */
export function pourInto(counts: Counts, colorId: string): Counts {
  const row: Record<string, number> = {};
  for (const r of Object.values(counts)) for (const [g, n] of Object.entries(r)) if (n > 0) row[g] = (row[g] ?? 0) + n;
  return Object.keys(row).length ? { [colorId]: row } : {};
}

/** The colour Reset colours picks first, as Plastic does: "Unassigned" when the gym has it, else its first colour. */
export const pourColour = (colors: SetterColor[]): string | null =>
  (colors.find((c) => c.name.trim().toLowerCase() === 'unassigned') ?? colors[0])?.id ?? null;

export type Verdict = 'on' | 'warning' | 'off';

/** Plastic's verdict on count ÷ target: off at 0.70 or less or 1.30 or more, a warning at 0.85 or less or 1.15 or more. */
export function verdict(count: number, target: number): Verdict {
  const r = count / target;
  if (r <= 0.7 || r >= 1.3) return 'off';
  if (r <= 0.85 || r >= 1.15) return 'warning';
  return 'on';
}

export type TargetLine = { grade: number; count: number; target: number; verdict: Verdict };

/** The targeted grades that aren't on target: off target first, then warnings, each by grade. */
export function targetLines(planned: Record<string, number>, targets: Record<string, number> | null): TargetLine[] {
  const lines = Object.entries(targets ?? {}).flatMap(([g, target]): TargetLine[] => {
    if (!(target > 0) || g === 'none') return [];
    const count = planned[g] ?? 0;
    const v = verdict(count, target);
    return v === 'on' ? [] : [{ grade: Number(g), count, target, verdict: v }];
  });
  return lines.sort((a, b) => Number(b.verdict === 'off') - Number(a.verdict === 'off') || a.grade - b.grade);
}

/** Climbs per grade ("none" for no grade) of one or more charts' bars, added together. */
export function perGrade(...stats: (KindStats | null)[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of stats) for (const b of s?.bars ?? []) if (b.total > 0) out[b.grade == null ? 'none' : String(b.grade)] = (out[b.grade == null ? 'none' : String(b.grade)] ?? 0) + b.total;
  return out;
}
