// The copy maths for the wall sheet: how many sends hold a wall, how many more win it, and the one
// sentence that says so. Ties stay with the holder, so winning takes strictly more.
import { TIERS } from '@vekt/shared/tiers';
import type { LayerStateDTO, TierName } from '@vekt/shared';
import type { Viewer } from './print';

export type RacePart = { t: string; ink?: 'c' | 'v' };

/** Sends that take a wall from a holder with `holderLive` points when you have `mineLive`. */
export const sendsToTake = (holderLive: number, mineLive: number, perSend: number): number =>
  Math.floor((holderLive - mineLive) / perSend) + 1;

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const word = (n: number) => WORDS[n] ?? String(n);
const sends = (live: number, perSend: number) => Math.round(live / perSend);
const plural = (n: number) => `${n} ${n === 1 ? 'send' : 'sends'}`;

/**
 * The race in one sentence, as text and as parts: names and counts carry the ink of whoever they
 * belong to (cobalt you and your crew, vermilion anyone else). Signed out, the copy uses names only.
 * `region` names the pool when this layer stands in for a region.
 */
export function raceSentence(
  layer: LayerStateDTO | undefined,
  viewer: Viewer,
  perSend: number,
  tier: TierName,
  region?: string,
): { text: string; parts: RacePart[] } {
  const parts: RacePart[] = [];
  const add = (t: string, ink?: 'c' | 'v') => parts.push(ink ? { t, ink } : { t });
  if (layer?.unitKind === 'region') add(`Held as part of ${region ?? 'its area'}. `);

  const holder = layer?.holder;
  if (!layer || !holder) {
    add(`Nobody holds it yet in Tier ${TIERS.indexOf(tier) + 1}. One send takes it.`);
    return { text: parts.map((p) => p.t).join(''), parts };
  }

  const signedIn = viewer.userId !== null;
  const inkOf = (id: string): 'c' | 'v' => (viewer.crewUserIds.has(id) || id === viewer.userId ? 'c' : 'v');
  const nameOf = (id: string, name: string) => (signedIn && id === viewer.userId ? 'You' : name.trim() || 'Someone');
  const live = (id: string) => layer.standings.find((s) => s.userId === id)?.live;

  const heldLive = live(holder.userId) ?? layer.standings[0]?.live ?? 0;
  const held = sends(heldLive, perSend);
  const youHold = signedIn && holder.userId === viewer.userId;
  const holderName = nameOf(holder.userId, holder.displayName);

  add(holderName, inkOf(holder.userId));
  add(youHold ? ' hold it with ' : ' holds it with ');
  add(String(held), inkOf(holder.userId));
  add(held === 1 ? ' send.' : ' sends.');

  if (signedIn && !youHold) {
    const mine = live(viewer.userId!) ?? 0;
    add(' ');
    add('You', 'c');
    add(' have ');
    if (mine > 0) add(String(sends(mine, perSend)), 'c');
    else add('none');
    add(`; ${word(sendsToTake(heldLive, mine, perSend))} more takes it, since a tie stays with `);
    add(holderName, inkOf(holder.userId));
    add('.');
  } else {
    // The holder is never their own challenger: not by id, nor as a second row with the same name and points.
    const next = layer.standings.find(
      (s) => s.userId !== holder.userId && s.live > 0 && !(s.displayName === holder.displayName && s.live === heldLive),
    );
    if (next) {
      add(' ');
      add(nameOf(next.userId, next.displayName), inkOf(next.userId));
      add(' has ');
      add(String(sends(next.live, perSend)), inkOf(next.userId));
      add('.');
    }
  }
  return { text: parts.map((p) => p.t).join(''), parts };
}
