// Which climbs a wall piece still offers the viewer: the ones the wall sheet lists first, less the ones already sent.
import { DEFAULT_CONFIG, standInTier } from '@vekt/engine';
import type { GymClimb, GymPayload } from '@vekt/shared';
import { tierOf, type Pt, type TierName } from './model';

export type LeftClimb = { id: string; grade: string; hex: string };

/**
 * `null` when the piece has nothing for this bracket. Otherwise the unsent climbs, easiest first.
 * On the viewer's own bracket a piece with none at that bracket offers its stand-in bracket, as the wall sheet does.
 */
export function leftClimbs(climbs: GymClimb[], tier: TierName, bands: GymPayload['gym']['config']['tierBands'], sent: ReadonlySet<string> | undefined, ownTier: boolean): LeftClimb[] | null {
  const grades = climbs.flatMap((c) => (c.gradeNumeric === null ? [] : [c.gradeNumeric]));
  const shown = (ownTier ? standInTier(grades, tier, { ...DEFAULT_CONFIG, tierBands: bands }) : null) ?? tier;
  const mine = climbs.filter((c) => tierOf(c.gradeNumeric, bands) === shown);
  if (mine.length === 0) return null;
  return mine
    .filter((c) => !sent?.has(c.id))
    .sort((a, b) => (a.gradeNumeric ?? 0) - (b.gradeNumeric ?? 0) || a.spatialIndex - b.spatialIndex)
    // A climb the setter left ungraded ("V?") is in this bracket by the climbers' grade: the chip shows that grade.
    .map((c) => ({ id: c.id, grade: /^V\d+$/.test(c.grade) ? c.grade : `V${c.gradeNumeric}`, hex: c.holdColor }));
}

/**
 * Each climb's spot on its placed wall: the wall's pins pair with its climbs in spatial order (the server builds them
 * so), whatever order the bracket filter and sort leave the chips in.
 */
export function pinsById(wallClimbs: GymClimb[], pins: Pt[]): Map<string, Pt> {
  const out = new Map<string, Pt>();
  wallClimbs.forEach((c, i) => {
    const p = pins[i];
    if (p) out.set(c.id, p);
  });
  return out;
}
