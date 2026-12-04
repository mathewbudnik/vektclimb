// The copy maths for the wall sheet: how many sends hold a wall, how many more win it, and the one
// sentence that says so. Ties stay with the holder, so winning takes strictly more.
import { withThe, type LayerStateDTO } from '@vekt/shared';
import { climberHex, readableInk, type Viewer } from './print';

/** `ink: 'c'` is you and your crew (indigo); anyone else carries `hex`, their own ink as readable text. */
export type RacePart = { t: string; ink?: 'c'; hex?: string };

/** Sends that take a wall from a holder with `holderLive` points when you have `mineLive`. */
export const sendsToTake = (holderLive: number, mineLive: number, perSend: number): number =>
  Math.floor((holderLive - mineLive) / perSend) + 1;

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const word = (n: number) => WORDS[n] ?? String(n);
const pts = (n: number) => String(Math.round(n));
const takes = (n: number) => `${word(n)} ${n === 1 ? 'send takes' : 'sends take'} it`;

/**
 * The race in one sentence, as text and as parts: "Ana holds Comp Wall 15 with 300. You have 220, one send takes it."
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
  const add = (t: string, ink?: RacePart) => parts.push(ink ? { ...ink, t } : { t });

  const holder = layer?.holder;
  if (!layer || !holder) {
    add('Open. One send takes it.');
    return { text: parts.map((p) => p.t).join(''), parts };
  }

  const signedIn = viewer.userId !== null;
  const inkOf = (id: string, ink: LayerStateDTO['standings'][number]['ink']): RacePart =>
    viewer.crewUserIds.has(id) || id === viewer.userId ? { t: '', ink: 'c' } : { t: '', hex: readableInk(climberHex(id, ink, viewer)) };
  const standing = (id: string) => layer.standings.find((x) => x.userId === id);
  const nameOf = (id: string, name: string) => (signedIn && id === viewer.userId ? 'You' : name.trim() || 'Someone');
  const live = (id: string) => layer.standings.find((s) => s.userId === id)?.live;

  const heldLive = live(holder.userId) ?? layer.standings[0]?.live ?? 0;
  const youHold = signedIn && holder.userId === viewer.userId;

  const holderInk = inkOf(holder.userId, holder.ink ?? standing(holder.userId)?.ink);
  add(nameOf(holder.userId, holder.displayName), holderInk);
  add(youHold ? ' hold ' : ' holds ');
  add(`${withThe(wallName)} with `);
  add(pts(heldLive), holderInk);
  add('.');

  if (signedIn && !youHold) {
    const mine = live(viewer.userId!) ?? 0;
    add(' ');
    add('You', { t: '', ink: 'c' });
    add(' have ');
    add(pts(mine), { t: '', ink: 'c' });
    add(`, ${takes(sendsToTake(heldLive, mine, perSend))}.`);
  } else {
    // The holder is never their own challenger. By id only: two private players can share the name "A climber".
    const next = layer.standings.find((s) => s.userId !== holder.userId && s.live > 0);
    if (next) {
      add(' ');
      add(nameOf(next.userId, next.displayName), inkOf(next.userId, next.ink));
      add(' has ');
      add(pts(next.live), inkOf(next.userId, next.ink));
      add('.');
    }
  }
  return { text: parts.map((p) => p.t).join(''), parts };
}
