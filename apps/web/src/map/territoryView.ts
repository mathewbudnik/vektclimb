// The Territory layer (owner 2026-12-19): a wall somebody holds wears their ink on its top, and a bar at the top of the map
// shows each climber's share of the gym's walls. Individuals only. A wall nobody holds keeps the gym's own colour, and so does one
// that was just reset: the game starts again with its new set, so it has no holder.
import { defaultInk, HIDDEN_GREY, inkHex, type InkId, type LayerStateDTO } from '@vekt/shared';

type Who = { userId: string; displayName: string; ink?: InkId | null };
/** `me`: the viewer, in their own ink (not the indigo the older map prints you in). `hiddenIds`: who they reported. `nameFor`: safety/useNameFor. */
export type Eyes = { me: { id: string; ink: InkId | null } | null; hiddenIds: ReadonlySet<string>; nameFor: (userId: string, shown: string) => string };
/** Someone as the Territory layer prints them; a game character is always marked, in the short form so three names fit one line. */
export type Person = { id: string; name: string; hex: string; own: boolean };
export type Share = Person & { walls: number };
export type Shares = { people: Share[]; free: number; total: number };

export const personOf = (w: Who, eyes: Eyes): Person => {
  const own = w.userId === eyes.me?.id;
  if (own) return { id: w.userId, name: 'You', hex: inkHex(eyes.me!.ink ?? defaultInk(w.userId)), own };
  const hidden = w.ink === null || eyes.hiddenIds.has(w.userId);
  return { id: w.userId, name: eyes.nameFor(w.userId, w.displayName).replace(' (game character)', ' (game)'), hex: hidden ? HIDDEN_GREY : inkHex(w.ink ?? defaultInk(w.userId)), own };
};

const held = (layers: readonly LayerStateDTO[], wallIds: ReadonlySet<string>) => layers.filter((l) => l.unitKind === 'wall' && l.holder !== null && wallIds.has(l.unit));

/** Wall id to the ink on its top. `only`: just that climber's walls; the rest show the gym's own colours. */
export function heldInks(layers: readonly LayerStateDTO[], wallIds: ReadonlySet<string>, eyes: Eyes, only: string | null = null): Map<string, string> {
  return new Map(held(layers, wallIds).flatMap((l) => (only && l.holder!.userId !== only ? [] : [[l.unit, personOf(l.holder!, eyes).hex] as const])));
}

/** Who holds how many of the gym's walls: you first (with none too), then whoever holds the most. */
export function shares(layers: readonly LayerStateDTO[], wallIds: ReadonlySet<string>, eyes: Eyes): Shares {
  const by = new Map<string, Share>();
  if (eyes.me) by.set(eyes.me.id, { ...personOf({ userId: eyes.me.id, displayName: '' }, eyes), walls: 0 });
  const taken = held(layers, wallIds);
  for (const l of taken) {
    const h = l.holder!;
    by.set(h.userId, { ...(by.get(h.userId) ?? { ...personOf(h, eyes), walls: 0 }), walls: (by.get(h.userId)?.walls ?? 0) + 1 });
  }
  const people = [...by.values()].sort((a, b) => Number(b.own) - Number(a.own) || b.walls - a.walls || (a.id < b.id ? -1 : 1));
  return { people, free: wallIds.size - taken.length, total: wallIds.size };
}

export const percent = (s: Share, total: number): string => `${total ? Math.round((100 * s.walls) / total) : 0}%`;

/** The score on one wall, in points: its holder, then you, or the next climber when you hold it. Empty on a wall nobody holds. */
export function wallScore(layer: LayerStateDTO | undefined, eyes: Eyes): (Person & { points: number })[] {
  if (!layer?.holder) return [];
  const holder = layer.holder;
  const pointsOf = (id: string) => Math.round(layer.standings.find((s) => s.userId === id)?.live ?? 0);
  const next = holder.userId === eyes.me?.id ? layer.standings.find((s) => s.userId !== holder.userId) : layer.standings.find((s) => s.userId === eyes.me?.id);
  return [holder, ...(next ? [next] : [])].map((w) => ({ ...personOf(w, eyes), points: pointsOf(w.userId) })).filter((x, i) => i === 0 || x.points > 0);
}
