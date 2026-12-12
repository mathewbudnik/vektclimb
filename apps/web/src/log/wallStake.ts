// What a wall's race needs from you, in a word or two, for the Log list's rows (territory-core plan, step 2):
// "Yours", "Open", "2 to take". Read from the live layers the map already holds, so it costs no request.
import type { GymWall, LayerStateDTO } from '@vekt/shared';
import { sendsToTake } from '../map/race';

export type Stake = { text: string; yours: boolean };

/** Standings list the top five: a climber missing from a full list may have points the count can't see. */
const TOP = 5;

export function wallStake(layer: LayerStateDTO | undefined, me: string, perSend: number): Stake {
  const holder = layer?.holder;
  if (!layer || !holder) return { text: 'Open', yours: false };
  if (holder.userId === me) return { text: 'Yours', yours: true };
  const mine = layer.standings.find((s) => s.userId === me)?.live;
  if (mine === undefined && layer.standings.length >= TOP) return { text: `${holder.displayName.trim() || 'Someone'} holds it`, yours: false };
  const held = layer.standings.find((s) => s.userId === holder.userId)?.live ?? 0;
  return { text: `${Math.max(1, sendsToTake(held, mine ?? 0, perSend))} to take`, yours: false };
}

/**
 * Every wall's stake, by wall id: a wall nobody has sent yet is open. A fresh set isn't raced until it is broken in,
 * and a stripped wall has nothing to race, so neither gets one.
 */
export function wallStakes(
  walls: readonly Pick<GymWall, 'id' | 'setStatus'>[],
  layers: readonly LayerStateDTO[],
  me: string,
  perSend: number,
  hidden?: ReadonlySet<string>,
): Map<string, Stake> {
  const byWall = new Map(layers.filter((l) => l.unitKind === 'wall').map((l) => [l.unit, l]));
  return new Map(
    walls.filter((w) => w.setStatus === 'turf').map((w) => {
      const l = byWall.get(w.id);
      return [w.id, wallStake(l && hideNames(l, hidden), me, perSend)];
    }),
  );
}

/** The layer with climbers you reported named "A climber", as everywhere else names them. */
export function hideNames(layer: LayerStateDTO, hidden: ReadonlySet<string> | undefined): LayerStateDTO {
  if (!hidden?.size) return layer;
  const name = (id: string, n: string) => (hidden.has(id) ? 'A climber' : n);
  return {
    ...layer,
    holder: layer.holder && { ...layer.holder, displayName: name(layer.holder.userId, layer.holder.displayName) },
    standings: layer.standings.map((s) => ({ ...s, displayName: name(s.userId, s.displayName) })),
  };
}
