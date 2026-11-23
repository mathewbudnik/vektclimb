import type { LayerStateDTO } from '@vekt/shared';
import { word } from '../map/areaName';
import type { TierName } from '../map/model';

/**
 * The cobalt walls in a tier: layers held by the player or, when `crew` is given, by their crew.
 * `best` is the player's own strongest control %, whoever else holds walls.
 */
export function sectorOf(layers: Iterable<LayerStateDTO>, meId: string, tier: TierName, crew?: ReadonlySet<string>): { count: number; best: number } {
  let count = 0;
  let best = 0;
  for (const l of layers) {
    const h = l.holder?.userId;
    if (l.tier !== tier || !h) continue;
    if (h === meId) best = Math.max(best, l.heldPct);
    else if (!crew?.has(h)) continue;
    count++;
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

export const tierTitle = (t: TierName): string => t.charAt(0) + t.slice(1).toLowerCase();

/**
 * One sentence for the focused tier. `tally` counts held walls whoever holds them; `mine` is the viewer's
 * walls in that tier and the best control % on any one of them, or null when signed out ("you" never appears).
 */
export function focusSentence(
  tier: TierName,
  tally: { held: number; contested: number; fading: number },
  mine: { count: number; best: number; crewed?: boolean } | null,
): string {
  const name = tierTitle(tier);
  if (tally.held === 0) return `In ${name} no wall is held yet.`;
  const state = [tally.contested > 0 && `${word(tally.contested)} contested`, tally.fading > 0 && `${word(tally.fading)} fading`].filter(Boolean).join(' and ');
  const tail = state ? `, with ${state}` : '';
  if (!mine) return `In ${name}, ${word(tally.held)} ${tally.held === 1 ? 'wall is' : 'walls are'} held${tail}.`;
  const who = mine.crewed ? 'you and your crew' : 'you';
  if (mine.count === 0) {
    const rest = tally.held === 1 ? `do not hold the only held wall` : `hold none of the ${word(tally.held)} held walls`;
    return `In ${name} ${who} ${rest}${tail}.`;
  }
  const pct = Math.round(mine.best * 100);
  const best = mine.best > 0 ? (mine.count === 1 ? `, at ${pct}%` : `, your strongest at ${pct}%`) : '';
  const share =
    tally.held === 1 ? 'the only held wall'
    : mine.count === tally.held ? `all ${word(tally.held)} held walls`
    : mine.count === 1 ? `one of the ${word(tally.held)} held walls`
    : `${word(mine.count)} of the ${word(tally.held)} held walls`;
  return `In ${name} ${who} hold ${share}${best}${tail}.`;
}
