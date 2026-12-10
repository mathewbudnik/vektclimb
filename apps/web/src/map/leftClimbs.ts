// Which climbs a wall piece still offers the viewer: every graded climb on it, less the ones already sent.
import type { GymClimb } from '@vekt/shared';
import { graded, type Pt } from './model';

export type LeftClimb = { id: string; grade: string; hex: string };

/** `null` when the piece has no graded climbs. Otherwise the unsent ones, at any tier, easiest first. */
export function leftClimbs(climbs: GymClimb[], sent: ReadonlySet<string> | undefined): LeftClimb[] | null {
  const shown = climbs.filter(graded);
  if (shown.length === 0) return null;
  return shown
    .filter((c) => !sent?.has(c.id))
    .sort((a, b) => (a.gradeNumeric ?? 0) - (b.gradeNumeric ?? 0) || a.spatialIndex - b.spatialIndex)
    // A climb the setter left ungraded ("V?") is graded by the climbers: the chip shows that grade.
    .map((c) => ({ id: c.id, grade: /^V\d+$/.test(c.grade) ? c.grade : `V${c.gradeNumeric}`, hex: c.holdColor }));
}

/**
 * The chips the filter leaves. `null` when the filter emptied a wall that had chips: it draws nothing,
 * not the cleared check, which is for a wall whose climbs are all sent.
 */
export function narrowLeft(list: LeftClimb[], shown: ReadonlySet<string> | undefined): LeftClimb[] | null {
  if (!shown) return list;
  const kept = list.filter((c) => shown.has(c.id));
  return kept.length === 0 && list.length > 0 ? null : kept;
}

/**
 * Each climb's spot on its placed wall: the wall's pins pair with its climbs in spatial order (the server builds them
 * so), whatever order the sort leaves the chips in.
 */
export function pinsById(wallClimbs: GymClimb[], pins: Pt[]): Map<string, Pt> {
  const out = new Map<string, Pt>();
  wallClimbs.forEach((c, i) => {
    const p = pins[i];
    if (p) out.set(c.id, p);
  });
  return out;
}
