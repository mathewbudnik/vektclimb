// What each wall looks like on the Territory map (owner 2026-12-29): a wall somebody holds is painted in their colour, a wall
// nobody holds stays the plain grey. One owner per wall; a second colour only while the wall is really being fought over.
import { defaultInk, inkHex, tint, type LayerStateDTO } from '@vekt/shared';
import { MAP_FIRST_PAINT } from './mapFirst';
import { personOf, wallScore, type Eyes, type Person } from './territoryView';
import { toward, type WallPaint } from './wallColours';
import type { Stretch } from './wallCut';

export type WallLook = { paint: WallPaint; /** The runner-up's colour and the stretch of wall it covers. */ rival: { paint: WallPaint; band: Stretch } | null };
/** The two in a fight, the one at the wall's first end first. */
export type Fight = { ends: [Person & { points: number }, Person & { points: number }]; /** How much of the wall the first one covers. */ share: number };

/** A climber's colour as wall paint: a lit side, a shaded side and a lighter top, so the wall keeps its shape. */
export const inkPaint = (hex: string): WallPaint => ({ base: [toward(hex, 0, 0.08), toward(hex, 0, 0.26)], cap: toward(hex, 255, 0.34), seed: 0 });

export const myInk = (eyes: Eyes): string => (eyes.me ? inkHex(eyes.me.ink ?? defaultInk(eyes.me.id)) : '#FFFFFF');

/** The runner-up covers at least this much of a wall under attack, so the colour can be seen from the whole-gym view. */
const LEAST = 0.2;

/** The fight on a wall, or null: its holder against the next climber, while somebody is close and climbing. */
export function fightOn(layer: LayerStateDTO | undefined, eyes: Eyes): Fight | null {
  if (!layer?.holder || !layer.contested) return null;
  const next = layer.standings.find((s) => s.userId !== layer.holder!.userId && s.live > 0);
  if (!next) return null;
  // The score names the holder and you, or the holder and the next climber; here it is always the top two.
  const [holder] = wallScore(layer, eyes);
  const [rival] = wallScore({ ...layer, holder: next, standings: layer.standings.filter((s) => s.userId === next.userId) }, eyes);
  if (!holder || !rival) return null;
  // Which end is whose never changes with the score, so a wall that is taken fills up from where the climber already was.
  const first = holder.id < rival.id;
  const theirs = Math.max(LEAST, Math.min(0.5, rival.points / (rival.points + holder.points || 1)));
  const second = rival.hex === holder.hex ? { ...rival, hex: tint(rival.hex) } : rival;
  return first ? { ends: [holder, second], share: 1 - theirs } : { ends: [second, holder], share: theirs };
}

export type Scorer = Person & { points: number };

/** Everybody with points on a wall, the most first. */
export const pointsOn = (layer: LayerStateDTO | undefined, eyes: Eyes): Scorer[] =>
  (layer?.standings ?? []).filter((s) => s.live > 0).map((s) => ({ ...personOf(s, eyes), points: Math.round(s.live) }));

/**
 * The score over a wall somebody holds: the two fighting for it; else its holder and me, or whoever is closest behind when I hold
 * it or have no points there (owner 2026-12-29: "who's closest to contesting you"). One name when nobody else has climbed it.
 * `counting`: a send of mine is playing, so I am in it from 0. Sides as in a fight, so a name never swaps ends with the score.
 */
export function scoreOn(layer: LayerStateDTO | undefined, eyes: Eyes, counting = false): Scorer[] {
  const fight = fightOn(layer, eyes);
  if (fight) return [...fight.ends];
  if (!layer?.holder) return [];
  const all = pointsOn(layer, eyes);
  const holder = all.find((p) => p.id === layer.holder!.userId);
  if (!holder) return [];
  const others = all.filter((p) => p !== holder);
  const me = !holder.own && eyes.me ? (others.find((p) => p.own) ?? (counting ? { ...personOf({ userId: eyes.me.id, displayName: '', ink: eyes.me.ink }, eyes), points: 0 } : undefined)) : undefined;
  const next = me ?? others[0];
  if (!next) return [holder];
  const second = next.hex === holder.hex ? { ...next, hex: tint(next.hex) } : next;
  return holder.id < next.id ? [holder, second] : [second, holder];
}

export function wallLook(layer: LayerStateDTO | undefined, eyes: Eyes): WallLook {
  if (!layer?.holder) return { paint: MAP_FIRST_PAINT, rival: null };
  const fight = fightOn(layer, eyes);
  const holderFirst = fight?.ends[0].id === layer.holder.userId;
  const paint = inkPaint(wallScore(layer, eyes)[0]!.hex);
  if (!fight) return { paint, rival: null };
  return { paint, rival: { paint: inkPaint(fight.ends[holderFirst ? 1 : 0].hex), band: holderFirst ? [fight.share, 1] : [0, fight.share] } };
}

/** The fight to show from the whole-gym view: yours that is closest to changing hands. */
export function nextFight(layers: readonly LayerStateDTO[], eyes: Eyes): string | null {
  const mine = layers.flatMap((l) => {
    const f = fightOn(l, eyes);
    return f?.ends.some((p) => p.own) ? [{ id: l.unit, gap: Math.abs(f.ends[0].points - f.ends[1].points) }] : [];
  });
  return mine.sort((a, b) => a.gap - b.gap || (a.id < b.id ? -1 : 1))[0]?.id ?? null;
}
