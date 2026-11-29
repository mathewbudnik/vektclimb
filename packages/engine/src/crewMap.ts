// The Crew Map: whole-gym sections held by crews, every grade band counted together (spec 2026-11-27 two maps).
// A section's raw score is its crews' live points plus a repeat-points stream; holding more sections divides
// a crew's score (sections allocated one at a time, no stored history). Ties never flip a section: prev, then earliest reachedAt, then id.
import type { ScoredSend } from './layers';
import { partsIn } from './territory';
import type { GymConfig, LayerKey, LayerState, Wall } from './types';

const HOUR_MS = 3_600_000;

export type CrewSection = {
  regionId: string;
  holder: string | null; // side id; null = open
  contested: boolean;
  challenger: string | null; // the runner-up side when contested
  standings: Array<{ side: string; raw: number; repeat: number; adjusted: number; held: number }>; // best first
  contributions: Array<{ userId: string; side: string; points: number }>; // live + repeat points, this section's current sets
};
export type CrewMap = { sections: CrewSection[]; gym: { holder: string | null; counts: Record<string, number>; endsAt: number } };

type SideTotals = { live: number; repeat: number; reachedAt: number };

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Sides best first by `score`. Among the sides tied for the top score the previous holder goes first
 * (a stored user id that has since joined a crew resolves to its crew), then the earliest reachedAt, then the lower id.
 */
function rankSides(score: Map<string, number>, reachedAt: Map<string, number>, prevHolder: string | undefined, sideOf: (userId: string) => string): string[] {
  const sides = [...score.keys()];
  const top = Math.max(0, ...score.values());
  const prevSide = prevHolder === undefined ? undefined : score.has(prevHolder) ? prevHolder : sideOf(prevHolder);
  const keeps = (s: string) => s === prevSide && score.get(s) === top;
  return sides.sort(
    (a, b) =>
      score.get(b)! - score.get(a)! ||
      Number(keeps(b)) - Number(keeps(a)) ||
      (reachedAt.get(a) ?? Infinity) - (reachedAt.get(b) ?? Infinity) ||
      byId(a, b),
  );
}

/** Each repeat's crew-map points: firstPoints x repeatShare x taper[nth repeat on that wall that gym-day] x fade. */
function repeatPoints(sends: ScoredSend[], layers: Map<LayerKey, LayerState>, cfg: GymConfig, now: number, timeZone: string) {
  const ordered = sends
    .filter((s) => s.kind === 'repeat' && s.at <= now)
    .sort((a, b) => a.at - b.at || byId(a.ascent.id, b.ascent.id));
  const taper = cfg.crew.repeatTaper;
  const nth = new Map<string, number>();
  return ordered.map((s) => {
    const userId = s.ascent.userId;
    const p = partsIn(s.at, timeZone);
    const key = `${userId}|${s.wallId}|${p.y}-${p.m}-${p.d}`;
    const n = nth.get(key) ?? 0;
    nth.set(key, n + 1);
    const multiplier = layers.get(`${s.wallId}:${s.tier}`)?.standings.find((st) => st.userId === userId)?.multiplier ?? 1;
    const factor = taper[Math.min(n, taper.length - 1)] ?? 1;
    return { send: s, points: s.firstPoints * cfg.crew.repeatShare * factor * multiplier };
  });
}

export type SectionRaw = { id: string; raw: Map<string, number>; prevHolder?: string };
export type Allocation = { holderOf: Map<string, string>; held: Map<string, number> };

/**
 * Sections are handed out one at a time to the (section, side) pair with the highest raw / (held + 1),
 * so a side that already holds more pays more for the next one. Ties: prevHolder, then the lower
 * tieBreak (the side's reachedAt in that section), then side id, then section id.
 * `holderOf` has entries for held sections only; `prevHolder` is already a side id.
 */
export function allocateSections(sections: SectionRaw[], tieBreak: (sectionId: string, side: string) => number = () => Infinity): Allocation {
  const held = new Map<string, number>();
  const holderOf = new Map<string, string>();
  type Cand = { sec: SectionRaw; side: string; q: number };
  const better = (c: Cand, b: Cand) =>
    c.q - b.q ||
    Number(c.sec.prevHolder === c.side) - Number(b.sec.prevHolder === b.side) ||
    tieBreak(b.sec.id, b.side) - tieBreak(c.sec.id, c.side) ||
    byId(b.side, c.side) ||
    byId(b.sec.id, c.sec.id);
  for (;;) {
    let best: Cand | null = null;
    for (const sec of sections) {
      if (holderOf.has(sec.id)) continue;
      for (const [side, raw] of sec.raw) {
        const cand = { sec, side, q: raw / ((held.get(side) ?? 0) + 1) };
        if (best === null || better(cand, best) > 0) best = cand;
      }
    }
    if (best === null) break;
    const won: Cand = best;
    holderOf.set(won.sec.id, won.side);
    held.set(won.side, (held.get(won.side) ?? 0) + 1);
  }
  return { holderOf, held };
}

export type TakeResult = { sends: number | null; loses: { section: string; to: string | null }[]; gains: string[] };

/**
 * How many sends worth `perSend` raw each `side` needs in `sectionId` to be handed it, and which other
 * sections change hands as a result. `sends` is null past `cap`, with no loses or gains.
 */
export function takeSection(sections: SectionRaw[], sectionId: string, side: string, perSend: number, cap = 5): TakeResult {
  const before = allocateSections(sections).holderOf;
  if (before.get(sectionId) === side) return { sends: 0, loses: [], gains: [] };
  for (let sends = 1; sends <= cap; sends++) {
    const boosted = sections.map((sec) => (sec.id === sectionId ? { ...sec, raw: new Map(sec.raw).set(side, (sec.raw.get(side) ?? 0) + sends * perSend) } : sec));
    const after = allocateSections(boosted).holderOf;
    if (after.get(sectionId) !== side) continue;
    const loses = [...before].filter(([id, holder]) => holder === side && after.get(id) !== side).map(([id]) => ({ section: id, to: after.get(id) ?? null }));
    const gains = [...after].filter(([id, holder]) => id !== sectionId && holder === side && before.get(id) !== side).map(([id]) => id);
    return { sends, loses, gains };
  }
  return { sends: null, loses: [], gains: [] };
}

export function crewMap(args: {
  sends: ScoredSend[];
  layers: Map<LayerKey, LayerState>;
  walls: Wall[];
  regions: Array<{ id: string; wallIds: string[] }>;
  sideOf: (userId: string) => string;
  prev: Map<string, string>;
  cfg: GymConfig;
  now: number;
  timeZone: string;
  month: string;
  monthEndsAt: number;
}): CrewMap {
  const { sends, layers, walls, regions, sideOf, prev, cfg, now, timeZone, month, monthEndsAt } = args;
  const regionOfWall = new Map(walls.filter((w) => w.regionId !== null).map((w) => [w.id, w.regionId!]));
  const repeats = repeatPoints(sends, layers, cfg, now, timeZone);

  // Raw scores per section: side -> totals, user -> points, and each side's latest send there.
  const perSection = regions.map((region) => {
    const inSection = (wallId: string) => regionOfWall.get(wallId) === region.id && region.wallIds.includes(wallId);
    const sides = new Map<string, SideTotals>();
    const users = new Map<string, { side: string; points: number }>();
    const lastSendAt = new Map<string, number>();
    const credit = (userId: string, field: 'live' | 'repeat', points: number, reachedAt: number) => {
      const side = sideOf(userId);
      const t = sides.get(side) ?? { live: 0, repeat: 0, reachedAt: Infinity };
      t[field] += points;
      t.reachedAt = Math.min(t.reachedAt, reachedAt);
      sides.set(side, t);
      const u = users.get(userId) ?? { side, points: 0 };
      u.points += points;
      users.set(userId, u);
    };
    for (const layer of layers.values()) {
      if (!inSection(layer.unit)) continue;
      for (const st of layer.standings) credit(st.userId, 'live', st.live, st.reachedAt);
    }
    for (const r of repeats) if (inSection(r.send.wallId)) credit(r.send.ascent.userId, 'repeat', r.points, r.send.at);
    for (const s of sends) {
      if (!inSection(s.wallId) || s.at > now) continue;
      const side = sideOf(s.ascent.userId);
      lastSendAt.set(side, Math.max(lastSendAt.get(side) ?? -Infinity, s.at));
    }
    const raw = new Map<string, number>();
    const reachedAt = new Map<string, number>();
    for (const [side, t] of sides) {
      if (t.live + t.repeat <= 0) continue;
      raw.set(side, t.live + t.repeat);
      reachedAt.set(side, t.reachedAt);
    }
    return { region, sides, users, lastSendAt, raw, reachedAt, prevHolder: prev.get(`crew:${region.id}`) };
  });

  // A stored prev holder may be a user id that has since joined a crew; it resolves to that crew.
  const prevSide = (sec: (typeof perSection)[number]) => (sec.prevHolder === undefined ? undefined : sec.raw.has(sec.prevHolder) ? sec.prevHolder : sideOf(sec.prevHolder));
  const { holderOf: holderById, held } = allocateSections(
    perSection.map((sec) => ({ id: sec.region.id, raw: sec.raw, prevHolder: prevSide(sec) })),
    (sectionId, side) => perSection.find((sec) => sec.region.id === sectionId)!.reachedAt.get(side) ?? Infinity,
  );
  const holderOf = new Map(perSection.flatMap((sec, i) => (holderById.has(sec.region.id) ? [[i, holderById.get(sec.region.id)!] as const] : [])));

  const ranked = perSection.map((sec, i) => {
    const holder = holderOf.get(i);
    const adjusted = new Map([...sec.raw].map(([side, r]) => [side, r / (side === holder ? held.get(side)! : (held.get(side) ?? 0) + 1)]));
    const rest = [...adjusted.keys()].filter((side) => side !== holder).sort((x, y) => adjusted.get(y)! - adjusted.get(x)! || (sec.reachedAt.get(x) ?? Infinity) - (sec.reachedAt.get(y) ?? Infinity) || byId(x, y));
    return { sec, adjusted, order: holder === undefined ? [] : [holder, ...rest] };
  });

  const sections: CrewSection[] = ranked.map(({ sec, adjusted, order }) => {
    const holder = order[0] ?? null;
    const challenger = order[1] ?? null;
    const contested =
      holder !== null &&
      challenger !== null &&
      adjusted.get(holder)! - adjusted.get(challenger)! <= cfg.contestedWithinPoints &&
      now - (sec.lastSendAt.get(challenger) ?? -Infinity) <= cfg.contestedWindowHours * HOUR_MS;
    return {
      regionId: sec.region.id,
      holder,
      contested,
      challenger: contested ? challenger : null,
      standings: order.map((side) => ({ side, raw: sec.raw.get(side)!, repeat: sec.sides.get(side)!.repeat, adjusted: adjusted.get(side)!, held: held.get(side) ?? 0 })),
      contributions: [...sec.users]
        .filter(([, u]) => u.points > 0)
        .map(([userId, u]) => ({ userId, side: u.side, points: u.points }))
        .sort((a, b) => b.points - a.points || byId(a.userId, b.userId)),
    };
  });

  // The gym: most sections; a tie keeps last recompute's holder, then the earliest reachedAt of the side's standings.
  const counts: Record<string, number> = Object.fromEntries(held);
  const earliest = new Map<string, number>();
  for (const layer of layers.values()) {
    if (!regionOfWall.has(layer.unit)) continue;
    for (const st of layer.standings) {
      const side = sideOf(st.userId);
      earliest.set(side, Math.min(earliest.get(side) ?? Infinity, st.reachedAt));
    }
  }
  const gymHolder = rankSides(held, earliest, prev.get(`crewgym:${month}`), sideOf)[0] ?? null;
  return { sections, gym: { holder: gymHolder, counts, endsAt: monthEndsAt } };
}
