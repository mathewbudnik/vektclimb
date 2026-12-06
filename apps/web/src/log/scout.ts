// Pure rules for the scout step and the wall sheet's scout line (spec 2026-11-26-scout-and-lock).
import type { ClimbScoutDTO, LogAccepted, StyleId } from '@vekt/shared';
import { STYLE_SPECS, type PillarId } from '../profile/helix/model';

/** What the tick moment needs to know about a climb that was just logged. */
export type Scoutable = {
  clientId: string;
  climbId: string;
  grade: string;
  holdName: string;
  canScout: boolean;
  /** The hold colour's hex, for the sends line's dot. */
  holdColor?: string;
  /** Tries logged before this send, when any; and whether the climb was a project. */
  tries?: number;
  project?: boolean;
};

/** Shown first in the style picker; the wall carries no terrain data yet, so this is a spread across all three pillars. */
export const DEFAULT_LIKELY_STYLES: readonly StyleId[] = [
  'terrain-slab',
  'terrain-overhang',
  'holds-crimp',
  'holds-sloper',
  'movement-heel-hook',
  'movement-dyno',
];

/** The 6 styles shown before "More": the wall's likely ones first (when known), padded from the default set. */
export function likelyStyles(wallTerrain: readonly StyleId[] = []): StyleId[] {
  return [...new Set([...wallTerrain, ...DEFAULT_LIKELY_STYLES])].slice(0, 6);
}

export const styleName = (id: string): string => STYLE_SPECS.find((s) => s.id === id)?.name ?? id;

/** All 30 styles grouped by pillar, in rung order. */
export function stylesByPillar(): { pillar: PillarId; styles: { id: StyleId; name: string }[] }[] {
  return (['terrain', 'holds', 'movement'] as const).map((pillar) => ({
    pillar,
    styles: STYLE_SPECS.filter((s) => s.pillar === pillar).map((s) => ({ id: s.id as StyleId, name: s.name })),
  }));
}

/** The first logged climb this player may scout: it counted (not held) and the server says they can. */
export function scoutTarget(accepted: LogAccepted[], scoutables: Scoutable[]): Scoutable | null {
  for (const a of accepted) {
    if (!a.countsForTerritory || a.reason === 'held') continue;
    const s = scoutables.find((x) => x.clientId === a.clientId);
    if (s?.canScout) return s;
  }
  return null;
}

/** The wall sheet's scout line for a climb, or null when it has nothing to say. */
export function scoutRowLabel(scout: ClimbScoutDTO | undefined, setGrade: string): string | null {
  if (!scout) return null;
  if (scout.lockedAt === null) return scout.scouts > 0 || scout.canScout ? `Scout: ${scout.scouts} of ${scout.cap}` : null;
  const styles = scout.consensusStyles.slice(0, 2).map(styleName);
  const grade = scout.consensusGrade === null ? null : `V${scout.consensusGrade}`;
  const head = grade === null || grade === setGrade ? `Confirmed ${setGrade}` : `Climbers say ${grade} (set ${setGrade})`;
  return styles.length > 0 ? `${head} · ${styles.join(', ')}` : head;
}
