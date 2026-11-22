import type { LayerStateDTO } from '@vekt/shared';
import type { TierName } from '../map/model';

/** The player's sector in their tier: layers they hold, and the best control % among them. */
export function sectorOf(layers: Iterable<LayerStateDTO>, meId: string, tier: TierName): { count: number; best: number } {
  let count = 0;
  let best = 0;
  for (const l of layers) {
    if (l.tier !== tier || l.holder?.userId !== meId) continue;
    count++;
    best = Math.max(best, l.heldPct);
  }
  return { count, best };
}

/** Held / contested / fading layer counts for one tier, whoever holds them. */
export function tierTally(layers: Iterable<LayerStateDTO>, tier: TierName): { held: number; contested: number; fading: number } {
  const t = { held: 0, contested: 0, fading: 0 };
  for (const l of layers) {
    if (l.tier !== tier || !l.holder) continue;
    t.held++;
    if (l.contested) t.contested++;
    if (l.fading) t.fading++;
  }
  return t;
}

export const pad2 = (n: number): string => String(n).padStart(2, '0');
