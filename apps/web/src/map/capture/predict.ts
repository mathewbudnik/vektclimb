// What a send does to its wall, worked out on the phone so the map can answer at the press. The server still decides: when it has
// answered, its own layers are shown and the guess is dropped.
import { bestTotal, DEFAULT_CONFIG, handicapPoints, tierForGrade, tierIndex, type GymConfig, type Handicap } from '@vekt/engine';
import type { InkId, LayerStateDTO, TierName } from '@vekt/shared';

/** The engine's own limit (packages/engine/src/config.ts contestedWithinPoints). */
const CLOSE = 100;

export type Me = { userId: string; displayName: string; ink: InkId | null };
/** A send the server has not confirmed. `reaches`: my points on the wall once it counts. */
export type Pending = { clientKey: number; climbId: string; wallId: string; points: number; reaches: number };

export const pointsOf = (l: LayerStateDTO | undefined, userId: string) => l?.standings.find((s) => s.userId === userId)?.live ?? 0;

/** A first send this far above my level waits a day before it takes territory (apps/worker/src/routes/log.ts `held`). */
export const waitsADay = (grade: number, tier: TierName, tierBands: GymConfig['tierBands']) =>
  tierIndex(tierForGrade(grade, { ...DEFAULT_CONFIG, tierBands })) - tierIndex(tier) >= DEFAULT_CONFIG.outlier.tierJump;

/** The sends of mine that count. Layers saved before the gym played by the handicap have no list: their total stands as one. */
const bestOf = (s: LayerStateDTO['standings'][number] | undefined) => s?.best ?? (s && s.live > 0 ? [s.live] : []);

/** The wall with my send added: only my best few count at a gym with the handicap. The holder keeps a tie, as on the server. */
export function withSend(layer: LayerStateDTO | undefined, wallId: string, me: Me, points: number, handicap?: Handicap): LayerStateDTO {
  const base: LayerStateDTO = layer ?? { key: wallId, unit: wallId, unitKind: 'wall', holder: null, heldPct: 0, contested: false, fading: false, standings: [] };
  const { total, best } = bestTotal([...bestOf(base.standings.find((s) => s.userId === me.userId)), points], { handicap });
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

/** A climb worth sending to take a wall. `points`: what the send is worth. `adds`: what it adds to my score now, less when it replaces one of my best; in a set, on top of the ones before it. */
export type Way = { climbId: string; points: number; adds: number };
/** What it takes to win a wall: how few sends, and which climbs. For one send, every climb that does it alone, easiest first; for more, the easiest ones that do it together. */
export type Target = { sends: number; ways: Way[] };

/** How far above my grade a climb may be and still be named. Points stop growing there too (packages/engine handicapPoints). */
const REACH = 1;

/**
 * What it takes to win a wall somebody else holds, or null when nothing I can do wins it. Counted without a bonus for the try, so it
 * is true however many tries a send takes, and only with climbs up to one grade above mine that count at once.
 */
export function targetOn(layer: LayerStateDTO | undefined, me: Me & { tier: TierName }, level: number, tierBands: GymConfig['tierBands'], climbs: readonly { id: string; gradeNumeric: number | null }[], sent: ReadonlySet<string>, handicap: Handicap): Target | null {
  if (!layer?.holder || layer.holder.userId === me.userId) return null;
  const after = (from: LayerStateDTO, points: number) => withSend(from, layer.unit, me, points, handicap);
  const mine = (l: LayerStateDTO) => l.holder?.userId === me.userId;
  const open = climbs
    .flatMap((c) => (c.gradeNumeric === null || c.gradeNumeric > level + REACH || waitsADay(c.gradeNumeric, me.tier, tierBands) || sent.has(c.id) ? [] : [{ id: c.id, grade: c.gradeNumeric, points: handicapPoints(c.gradeNumeric, level, null, handicap) }]))
    .sort((a, b) => a.grade - b.grade);
  const way = (c: (typeof open)[number], from = layer): Way => ({ climbId: c.id, points: c.points, adds: pointsOf(after(from, c.points), me.userId) - pointsOf(from, me.userId) });
  const alone = open.filter((c) => mine(after(layer, c.points)));
  if (alone.length > 0) return { sends: 1, ways: alone.map((c) => way(c)) };
  // More than my best few cannot add anything. Of the sets with the fewest sends that win it, the easiest: by its hardest climb, then in all.
  const wins = (set: typeof open) => mine(set.reduce((l, c) => after(l, c.points), layer));
  const hard = (set: typeof open) => Math.max(...set.map((c) => c.grade)) * 100 + set.reduce((n, c) => n + c.grade, 0);
  let sets = open.map((_, i) => [i]);
  for (let sends = 2; sends <= handicap.best; sends++) {
    sets = sets.flatMap((s) => open.map((_, i) => i).slice(s.at(-1)! + 1).map((i) => [...s, i]));
    const best = sets.map((s) => s.map((i) => open[i]!)).filter(wins).sort((a, b) => hard(a) - hard(b))[0];
    if (best) return { sends, ways: best.map((c, i) => way(c, best.slice(0, i).reduce((l, b) => after(l, b.points), layer))) };
  }
  return null;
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
