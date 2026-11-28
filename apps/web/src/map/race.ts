// The copy maths for the wall sheet: how many sends hold a wall, how many more win it, and the one
// sentence that says so. Ties stay with the holder, so winning takes strictly more.
import type { LayerStateDTO } from '@vekt/shared';
import type { Viewer } from './print';

export type RacePart = { t: string; ink?: 'c' | 'v' };

/** Sends that take a wall from a holder with `holderLive` points when you have `mineLive`. */
export const sendsToTake = (holderLive: number, mineLive: number, perSend: number): number =>
  Math.floor((holderLive - mineLive) / perSend) + 1;

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const word = (n: number) => WORDS[n] ?? String(n);
const pts = (n: number) => String(Math.round(n));
const plural = (n: number) => `${word(n)} ${n === 1 ? 'send' : 'sends'}`;

/**
 * The race in one sentence, as text and as parts: "Ana holds Zone 8 with 300. You have 220, one send takes it."
 * Names and points carry the ink of whoever they belong to (cobalt you and your crew, vermilion anyone
 * else). You hold it, or signed out: no gap clause. Unheld: "Open. One send takes it."
 */
export function raceSentence(
  layer: LayerStateDTO | undefined,
  viewer: Viewer,
  perSend: number,
  wallName: string,
): { text: string; parts: RacePart[] } {
  const parts: RacePart[] = [];
  const add = (t: string, ink?: 'c' | 'v') => parts.push(ink ? { t, ink } : { t });

  const holder = layer?.holder;
  if (!layer || !holder) {
    add('Open. One send takes it.');
    return { text: parts.map((p) => p.t).join(''), parts };
  }

  const signedIn = viewer.userId !== null;
  const inkOf = (id: string): 'c' | 'v' => (viewer.crewUserIds.has(id) || id === viewer.userId ? 'c' : 'v');
  const nameOf = (id: string, name: string) => (signedIn && id === viewer.userId ? 'You' : name.trim() || 'Someone');
  const live = (id: string) => layer.standings.find((s) => s.userId === id)?.live;

  const heldLive = live(holder.userId) ?? layer.standings[0]?.live ?? 0;
  const youHold = signedIn && holder.userId === viewer.userId;

  add(nameOf(holder.userId, holder.displayName), inkOf(holder.userId));
  add(youHold ? ' hold ' : ' holds ');
  add(`${wallName} with `);
  add(pts(heldLive), inkOf(holder.userId));
  add('.');

  if (signedIn && !youHold) {
    const mine = live(viewer.userId!) ?? 0;
    add(' ');
    add('You', 'c');
    add(' have ');
    add(pts(mine), 'c');
    add(`, ${plural(sendsToTake(heldLive, mine, perSend))} takes it.`);
  } else {
    // The holder is never their own challenger. By id only: two private players can share the name "A climber".
    const next = layer.standings.find((s) => s.userId !== holder.userId && s.live > 0);
    if (next) {
      add(' ');
      add(nameOf(next.userId, next.displayName), inkOf(next.userId));
      add(' has ');
      add(pts(next.live), inkOf(next.userId));
      add('.');
    }
  }
  return { text: parts.map((p) => p.t).join(''), parts };
}
