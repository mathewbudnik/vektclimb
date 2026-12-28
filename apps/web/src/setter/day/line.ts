// The gym as one line of climbs, wall after wall: what "tap the first and the last" runs along, and where a new boulder
// goes. It is worked out from the climbs that were up when the day began (a climb that is down for a job still holds its
// place), so nothing shifts along the wall as climbs come down and go up.
import { isSpotSet, PER_SECTION, holderOf, type DownClimb, type GymPayload, type JobPlace, type JobSpot, type SetterJob } from '@vekt/shared';
import { facesOf, lineOf, type Face } from './tagRows';

type Pt = [number, number];
export type LineClimb = DownClimb;
export type GymLine = {
  /** Walls in the gym's own order: features by their first zone number, zones by number. */
  walls: { id: string; region: string }[];
  faces: Map<string, Face>;
  on(wallId: string): LineClimb[];
  at: Map<string, number>;
  all: LineClimb[];
  byId: Map<string, LineClimb>;
  /** Features you can walk all the way round (Hummingbird, Geo): the line's two ends meet. */
  loops: ReadonlySet<string>;
};
/** The first and last climb tapped. `round`: the way between them runs over the place where the line's ends meet. */
export type Marks = { a: string | null; b: string | null; round?: boolean };
export type Place = { wallId: string; u: number };
/** A stretch of a wall, 0..1 along its climbing side. */
export type Part = { wallId: string; from: number; to: number };

const num = (n: string) => Number(n.match(/\d+/)?.[0] ?? 1000);
const turned = (f: Face): Face => {
  let from = 0;
  return {
    length: f.length,
    segs: [...f.segs].reverse().map((s) => {
      const t = { ...s, a: s.b, b: s.a, from };
      from += s.len;
      return t;
    }),
  };
};

/** How near two walls' ends are when they touch, in plan units (a wall is 50 to 200 long; ends that touch are within 3). */
const MEET = 10;

export function gymLine(gym: GymPayload, climbs: LineClimb[], boulder: (wallId: string) => boolean): GymLine {
  const list = gym.walls.filter((w) => boulder(w.id) && w.polyline.length > 1);
  const on = new Map(list.map((w) => [w.id, climbs.filter((c) => c.wallId === w.id).sort((a, b) => a.index - b.index || (a.id < b.id ? -1 : 1))]));
  const faces = facesOf(list, (id) => on.get(id)!.map((c) => c.pin));
  const regionOf = (w: (typeof list)[number]) => w.regionId ?? w.id;
  const first = new Map<string, number>();
  for (const w of list) first.set(regionOf(w), Math.min(first.get(regionOf(w)) ?? Infinity, num(w.name)));
  const walls = [...list].sort((a, b) => first.get(regionOf(a))! - first.get(regionOf(b))! || (regionOf(a) < regionOf(b) ? -1 : regionOf(a) > regionOf(b) ? 1 : 0) || num(a.name) - num(b.name) || (a.id < b.id ? -1 : 1));

  // Climbs are numbered one way along some walls and the other way along others. Walls of one feature are turned so each
  // starts where the last one ended, and their climbs with them: the cheapest way through, wall by wall.
  const loops = new Set<string>();
  for (const region of new Set(walls.map(regionOf))) {
    const run = walls.filter((w) => regionOf(w) === region && faces.get(w.id)?.segs.length);
    if (run.length < 2) continue;
    const ends = run.map((w) => {
      const s = faces.get(w.id)!.segs;
      return [s[0]!.a, s[s.length - 1]!.b] as [Pt, Pt];
    });
    let best: { cost: number; turn: boolean[] }[] = [false, true].map((t) => ({ cost: 0, turn: [t] }));
    for (let i = 1; i < run.length; i++)
      best = [false, true].map((t) => {
        const start = ends[i]![t ? 1 : 0]!;
        const [p, q] = best.map((b, was) => {
          const end = ends[i - 1]![was ? 0 : 1]!;
          return { cost: b.cost + Math.hypot(end[0] - start[0], end[1] - start[1]), turn: [...b.turn, t] };
        });
        return q!.cost < p!.cost - 1e-6 ? q! : p!;
      });
    const turn = (best[1]!.cost < best[0]!.cost - 1e-6 ? best[1]! : best[0]!).turn;
    run.forEach((w, i) => {
      if (!turn[i]) return;
      faces.set(w.id, turned(faces.get(w.id)!));
      on.get(w.id)!.reverse();
    });
    const start = faces.get(run[0]!.id)!.segs[0]!.a;
    const end = faces.get(run[run.length - 1]!.id)!.segs.at(-1)!.b;
    if (run.length > 2 && Math.hypot(end[0] - start[0], end[1] - start[1]) < MEET) loops.add(region);
  }
  const all = walls.flatMap((w) => on.get(w.id)!);
  return { walls: walls.map((w) => ({ id: w.id, region: regionOf(w) })), faces, on: (id) => on.get(id) ?? [], at: new Map(all.map((c, i) => [c.id, i])), all, byId: new Map(all.map((c) => [c.id, c])), loops };
}

const clamp01 = (u: number) => Math.max(0.002, Math.min(0.998, u));
/** How a wall's climb numbers run along it: the average step between two climbs, signed. */
const stepOf = (l: LineClimb[]) => (l.length < 2 ? 1 : (l[l.length - 1]!.index - l[0]!.index) / (l.length - 1) || 1);

/** Where a place in the climbs' order is along the wall, 0..1 (climb i of n stands at (i + 0.5) / n). */
export function uOf(line: GymLine, wallId: string, order: number): number {
  const l = line.on(wallId);
  const n = l.length;
  if (!n) return clamp01(order);
  const step = stepOf(l);
  const dir = Math.sign(step);
  const k = l.findIndex((c) => (c.index - order) * dir >= 0);
  const i = k < 0 ? n - 1 + (order - l[n - 1]!.index) / step : k === 0 ? (order - l[0]!.index) / step : k - 1 + (order - l[k - 1]!.index) / (l[k]!.index - l[k - 1]!.index || 1);
  return clamp01((i + 0.5) / n);
}
/** The other way round: the place in the climbs' order of a spot along the wall. */
export function orderAt(line: GymLine, wallId: string, u: number): number {
  const l = line.on(wallId);
  const n = l.length;
  if (!n) return u;
  const i = u * n - 0.5;
  const k = Math.floor(i);
  if (k < 0) return l[0]!.index + i * stepOf(l);
  if (k >= n - 1) return l[n - 1]!.index + (i - (n - 1)) * stepOf(l);
  return l[k]!.index + (l[k + 1]!.index - l[k]!.index) * (i - k);
}

/** A boulder's place as it is saved: its place in the order, and a point on the floor a step out from the wall. */
export function placeAt(line: GymLine, { wallId, u }: Place): JobPlace {
  const f = line.faces.get(wallId)!;
  const d = u * f.length;
  const s = f.segs.find((x) => d <= x.from + x.len) ?? f.segs[f.segs.length - 1]!;
  const t = s.len ? (d - s.from) / s.len : 0;
  const pin: Pt = [s.a[0] + (s.b[0] - s.a[0]) * t + s.n[0] * (s.rib ? 0 : 6), s.a[1] + (s.b[1] - s.a[1]) * t + s.n[1] * (s.rib ? 0 : 6)];
  return { wallId, order: Math.round(orderAt(line, wallId, u) * 1e4) / 1e4, pin: [Math.round(pin[0] * 10) / 10, Math.round(pin[1] * 10) / 10] };
}

/** Every climb from one mark to the other, in the line's order. Over the join, it runs from the later mark on to the earlier. */
function runOf(line: GymLine, a: string, b: string, round = false): LineClimb[] {
  const [i, j] = [line.at.get(a)!, line.at.get(b)!];
  const [lo, hi] = [Math.min(i, j), Math.max(i, j)];
  if (!round) return line.all.slice(lo, hi + 1);
  const region = regionIn(line, a);
  const ring = line.all.filter((c) => regionIn(line, c.id) === region);
  return [...ring.filter((c) => line.at.get(c.id)! >= hi), ...ring.filter((c) => line.at.get(c.id)! <= lo)];
}
const regionIn = (line: GymLine, id: string) => line.walls.find((w) => w.id === line.byId.get(id)!.wallId)!.region;
const canRound = (line: GymLine, a: string, b: string) => line.loops.has(regionIn(line, a)) && line.byId.get(a)!.wallId !== line.byId.get(b)!.wallId;

/** Whether the way over the join is the shorter one along the floor. */
function roundIsShorter(line: GymLine, a: string, b: string): boolean {
  if (!canRound(line, a, b)) return false;
  let total = 0;
  const pos = new Map<string, number>();
  for (const w of line.walls.filter((x) => x.region === regionIn(line, a))) {
    const l = line.on(w.id);
    const length = line.faces.get(w.id)?.length ?? 0;
    l.forEach((c, i) => pos.set(c.id, total + ((i + 0.5) / l.length) * length));
    total += length;
  }
  const direct = Math.abs(pos.get(a)! - pos.get(b)!);
  return total - direct < direct;
}

/** The marks after a tap on a climb. The second tap takes the shorter way round; a third grows or trims what is marked. */
export function nextMarks(line: GymLine, was: Marks, id: string): Marks {
  if (!was.a || !line.byId.has(was.a) || regionIn(line, id) !== regionIn(line, was.a)) return { a: id, b: null };
  if (!was.b || !line.byId.has(was.b)) return { a: was.a, b: id, round: roundIsShorter(line, was.a, id) };
  if (was.a === id && was.b === id) return { a: null, b: null };
  const old = new Set(runOf(line, was.a, was.b, was.round).map((c) => c.id));
  // Either end can move here, either way round: the smallest change that keeps to the stretch already marked.
  let best: { m: Marks; by: number } | null = null;
  for (const m of [{ a: id, b: was.b }, { a: was.a, b: id }])
    for (const round of canRound(line, m.a, m.b) ? [false, true] : [false]) {
      const run = runOf(line, m.a, m.b, round);
      const kept = run.filter((c) => old.has(c.id)).length;
      const by = Math.abs(run.length - old.size);
      if ((kept === old.size || kept === run.length) && (!best || by < best.by)) best = { m: { ...m, round }, by };
    }
  return best?.m ?? { a: was.a, b: id, round: roundIsShorter(line, was.a, id) };
}

/**
 * The marks with `count` climbs from the first one: the last mark moves along the feature, the first stays. With one
 * climb marked it runs `forward` in the line's order, or back; with two it keeps the way it already runs. It stops at
 * the end of the feature, or once round one you can walk round.
 */
export function resized(line: GymLine, marks: Marks, count: number, forward = true): Marks {
  const { a, b } = marks;
  if (!a || !line.byId.has(a)) return marks;
  const region = regionIn(line, a);
  const ring = line.all.filter((c) => regionIn(line, c.id) === region);
  const i = ring.findIndex((c) => c.id === a);
  const on = b && b !== a && line.byId.has(b) ? runOf(line, a, b, marks.round)[0]!.id === a : forward;
  const loops = line.loops.has(region);
  const room = loops ? ring.length : on ? ring.length - i : i + 1;
  const to = i + (on ? 1 : -1) * (Math.max(1, Math.min(room, Math.round(count))) - 1);
  return { a, b: ring[(to + ring.length) % ring.length]!.id, round: to < 0 || to >= ring.length };
}

/** The climbs between the two that were tapped, in wall order. It stops short of climbs already down for another job. */
export function stretchOf(line: GymLine, { a, b, round }: Marks, gone: ReadonlySet<string>): LineClimb[] {
  if (a === null || !line.at.has(a) || !line.at.has(b ?? a)) return [];
  const run = runOf(line, a, b ?? a, round);
  const back = run[0]!.id !== a;
  if (back) run.reverse();
  const stop = run.findIndex((c) => gone.has(c.id));
  const kept = stop < 0 ? run : run.slice(0, stop);
  return back ? kept.reverse() : kept;
}
/** Climbs as parts of walls, in the order the climbs run. */
export function partsOf(line: GymLine, climbs: LineClimb[]): Part[] {
  return [...new Set(climbs.map((c) => c.wallId))].flatMap((id) => {
    const all = line.on(id);
    const idx = climbs.filter((c) => c.wallId === id).map((c) => all.findIndex((x) => x.id === c.id)).filter((i) => i >= 0);
    return idx.length ? [{ wallId: id, from: Math.min(...idx) / all.length, to: (Math.max(...idx) + 1) / all.length }] : [];
  });
}
/** `n` new boulders spread evenly along the stretch: each wall's share goes by how much of it came down. */
export function layOut(line: GymLine, parts: Part[], n: number): Place[] {
  const len = parts.map((p) => (line.faces.get(p.wallId)?.length ?? 1) * (p.to - p.from));
  const total = len.reduce((a, b) => a + b, 0) || 1;
  const share = len.map((l) => Math.floor((l / total) * n));
  const rest = len.map((l, k) => [(l / total) * n - share[k]!, k] as const).sort((x, y) => y[0] - x[0]);
  for (let k = 0; share.reduce((a, b) => a + b, 0) < n; k++) share[rest[k % rest.length]![1]]!++;
  return parts.flatMap((p, k) => Array.from({ length: share[k]! }, (_, j) => ({ wallId: p.wallId, u: p.from + ((p.to - p.from) * (j + 0.5)) / share[k]! })));
}
export const emptySpots = (line: GymLine, places: Place[]): JobSpot[] => places.map((p) => ({ ...placeAt(line, p), id: crypto.randomUUID(), grade: null, colorId: null }));

export const partsFor = (line: GymLine, j: SetterJob): Part[] => (j.kind === 'fill' ? [] : partsOf(line, j.down.flatMap((id) => line.byId.get(id) ?? [])));
export const placesFor = (line: GymLine, j: SetterJob): Place[] => j.spots.map((s) => ({ wallId: s.wallId, u: uOf(line, s.wallId, s.order) }));
export const wallsFor = (j: SetterJob): string[] => [...new Set(j.spots.map((s) => s.wallId))];
export const doneOf = (j: SetterJob): number => j.spots.filter(isSpotSet).length;
/** The boulders that go together in someone's hands: their four, or five of a fill around this one. */
export function groupOf(j: SetterJob, i: number): number[] {
  const all = j.spots.map((_, k) => k);
  if (j.kind === 'strip') return all.filter((k) => Math.floor(k / PER_SECTION) === Math.floor(i / PER_SECTION));
  const from = Math.max(0, Math.min(i - 2, all.length - 5));
  return all.slice(from, from + 5);
}
export const heldBy = (j: SetterJob, i: number): string | null => holderOf(j, i);

/** Why a set can't go up yet, in plain words for the grey Publish: "Kai has 2 left to set, 2 boulders not claimed yet". */
export function whyNot(j: SetterJob, me: string, nameOf: (id: string) => string): string {
  const left = new Map<string, JobSpot[]>();
  j.spots.forEach((s, i) => { if (!isSpotSet(s)) { const w = heldBy(j, i) ?? ''; left.set(w, [...(left.get(w) ?? []), s]); } });
  const alone = left.size === 1;
  const parts = [...left].map(([w, l]) => {
    const n = l.length;
    if (!w) return `${n} ${n === 1 ? 'boulder' : 'boulders'} not claimed yet`;
    if (w !== me) return `${nameOf(w)} has ${n} left to set`;
    const lacks = l.every((s) => s.grade !== null) ? 'a color' : l.every((s) => s.colorId !== null) ? 'a grade' : null;
    if (!lacks) return `you have ${n} left to set`;
    return `${n} ${alone ? (n === 1 ? 'boulder needs' : 'boulders need') : n === 1 ? 'of yours needs' : 'of yours need'} ${lacks}`;
  });
  const said = parts.join(', ');
  return said.charAt(0).toUpperCase() + said.slice(1);
}

/** First names; the last initial only where two on the crew share one, the whole last name where they share that too. */
export function shortNames(names: Record<string, string>): (id: string) => string {
  const people = Object.entries(names).map(([id, full]) => {
    const [f = full, ...rest] = full.trim().split(/\s+/);
    return { id, f, last: rest.join(' ') };
  });
  return (id) => {
    const p = people.find((x) => x.id === id);
    if (!p) return 'Someone';
    const same = people.filter((x) => x.id !== id && x.f.toLowerCase() === p.f.toLowerCase());
    if (!same.length || !p.last) return p.f;
    return same.some((x) => x.last[0]?.toLowerCase() === p.last[0]!.toLowerCase()) ? `${p.f} ${p.last}` : `${p.f} ${p.last[0]}`;
  };
}
export { lineOf };
