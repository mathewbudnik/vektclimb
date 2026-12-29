// What a send does to its wall, worked out on the phone so the map can answer at the press. The server still decides: when it has
// answered, its own layers are shown and the guess is dropped.
import { bestTotal, handicapPoints, type Handicap } from '@vekt/engine';
import type { InkId, LayerStateDTO } from '@vekt/shared';

/** The engine's own limit (packages/engine/src/config.ts contestedWithinPoints). */
const CLOSE = 100;

export type Me = { userId: string; displayName: string; ink: InkId | null };
/** A send the server has not confirmed. `reaches`: my points on the wall once it counts. */
export type Pending = { clientKey: number; climbId: string; wallId: string; points: number; reaches: number };

export const pointsOf = (l: LayerStateDTO | undefined, userId: string) => l?.standings.find((s) => s.userId === userId)?.live ?? 0;

/** The wall with my send added: only my best few count at a gym with the handicap. The holder keeps a tie, as on the server. */
export function withSend(layer: LayerStateDTO | undefined, wallId: string, me: Me, points: number, handicap?: Handicap): LayerStateDTO {
  const base: LayerStateDTO = layer ?? { key: wallId, unit: wallId, unitKind: 'wall', holder: null, heldPct: 0, contested: false, fading: false, standings: [] };
  const { total, best } = bestTotal([...(base.standings.find((s) => s.userId === me.userId)?.best ?? []), points], { handicap });
  const mine = { ...me, ...(handicap ? { live: total, best } : { live: pointsOf(base, me.userId) + points }) };
  const others = base.standings.filter((s) => s.userId !== me.userId);
  const at = others.findIndex((s) => mine.live > s.live || (mine.live === s.live && base.holder?.userId === me.userId));
  const standings = at < 0 ? [...others, mine] : [...others.slice(0, at), mine, ...others.slice(at)];
  const top = standings[0]!;
  if (top.live <= 0) return base;
  // As on the server (packages/engine/src/layers.ts): a fight is somebody close who has climbed here since the holder last did. My
  // send ends one on a wall I hold or have just taken, and starts one on a wall I came close to.
  const contested = top.userId !== me.userId && (base.contested || top.live - mine.live <= CLOSE);
  const sum = standings.reduce((s, x) => s + x.live, 0);
  return { ...base, standings, holder: { userId: top.userId, displayName: top.displayName, ink: top.ink, character: "character" in top ? top.character : undefined }, heldPct: top.live / sum, contested };
}

/** A climb whose send would take a wall. `points`: what the send is worth. `adds`: what it adds to my score, less when it replaces one of my best. */
export type Way = { climbId: string; points: number; adds: number };

/**
 * The climbs that would take a wall somebody else holds, each with one send, easiest first. Counted without a bonus for the try, so it
 * is true however many tries the send takes. Empty when no single send does it.
 */
export function waysToTake(layer: LayerStateDTO | undefined, me: Me, level: number, climbs: readonly { id: string; gradeNumeric: number | null }[], sent: ReadonlySet<string>, handicap: Handicap): Way[] {
  if (!layer?.holder || layer.holder.userId === me.userId) return [];
  return climbs
    .flatMap((c) => {
      if (c.gradeNumeric === null || sent.has(c.id)) return [];
      const points = handicapPoints(c.gradeNumeric, level, null, handicap);
      const after = withSend(layer, layer.unit, me, points, handicap);
      return after.holder?.userId === me.userId ? [{ climbId: c.id, points, adds: pointsOf(after, me.userId) - pointsOf(layer, me.userId), grade: c.gradeNumeric }] : [];
    })
    .sort((a, b) => a.grade - b.grade)
    .map(({ grade: _, ...way }) => way);
}

/** The layers to draw: the server's, plus my sends it has not counted yet. */
export function withPending(layers: readonly LayerStateDTO[], pending: readonly Pending[], me: Me | null, handicap?: Handicap): LayerStateDTO[] {
  if (!me || pending.length === 0) return [...layers];
  const by = new Map(layers.map((l) => [l.unit, l]));
  for (const p of pending) {
    const l = by.get(p.wallId);
    if (pointsOf(l, me.userId) < p.reaches - 0.5) by.set(p.wallId, withSend(l, p.wallId, me, p.points, handicap));
  }
  return [...by.values()];
}
