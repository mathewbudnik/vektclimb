// The "you lost a wall" report (territory-first plan, step 5): what a lost piece needs now, and a shortcut to it.
// Pure: the route hands in the piece's live layer.
import type { LayerStateDTO } from '@vekt/shared';

/** As many standings as a layer carries (GymRoom's STANDINGS_SHOWN): with fewer, a missing climber has no points there. */
const STANDINGS_SHOWN = 5;

export type TakeBack = { note: string; cta?: string };

/**
 * What to say under "X took the Arch" today. `perSend`: the points of one send at the climber's level. `step`: set at a gym
 * with the handicap, where a send may only replace one of the best three, so it says points and not sends.
 * Null when the piece has no layer any more (its set was stripped), so the row stays as it was.
 */
export function takeBack(layer: LayerStateDTO | undefined, me: string, perSend: number, step?: number): TakeBack | null {
  if (!layer) return null;
  if (layer.holder?.userId === me) return { note: 'You took it back' };
  const cta = 'Take it back';
  const mine = layer.standings.find((s) => s.userId === me)?.live;
  if (mine === undefined && layer.standings.length >= STANDINGS_SHOWN) return { note: '', cta }; // points not known: no number
  const gap = (layer.holder ? (layer.standings[0]?.live ?? 0) : 0) - (mine ?? 0);
  // Strictly ahead: a tie stays with whoever got there first.
  if (step) return { note: `${Math.round(gap) + step} points to take it back`, cta };
  const sends = Math.max(1, Math.floor(gap / perSend) + 1);
  return { note: sends === 1 ? '1 more send takes it back' : `${sends} more sends take it back`, cta };
}
