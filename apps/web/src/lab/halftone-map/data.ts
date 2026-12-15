// Lab prototype data (2026-12-14). The gym, its walls and its climbs are real (the e2e Silver Street fixture, copied
// into lab/world). Everything else here is invented from a fixed seed, because none of it exists yet: how often each
// climb is climbed, the sends in the last hour, the viewer's own logbook, who holds each wall. Same numbers every load.
import { plasticName, structureOf, type GymClimb, type GymPayload, type GymWall } from '@vekt/shared';
import { climbsByWall, graded, shownGym } from '../../map/model';
import { pinSpot } from '../../map/viewWalls';
import fixture from '../world/sst-gym.json';

export const PAYLOAD = shownGym('sst', fixture as unknown as GymPayload);
export const BY_WALL = climbsByWall(PAYLOAD.climbs);
export const CLIMB = new Map(PAYLOAD.climbs.map((c) => [c.id, c]));
export const WALL = new Map(PAYLOAD.walls.map((w) => [w.id, w]));
export const STRUCTURE = new Map(PAYLOAD.walls.map((w) => [w.id, structureOf('sst', plasticName(w.name)).name]));

/** A number in [0, 1) from a string, the same every load. */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

export const gradeOf = (c: GymClimb) => (/^V\d+$/.test(c.grade) ? c.grade : `V${c.gradeNumeric ?? '?'}`);

/** A climb on the floor plan: where it is (plan units, at the foot of its wall) and its wall. */
export type Spot = { climb: GymClimb; wall: GymWall; x: number; y: number };
export const SPOTS: Spot[] = PAYLOAD.walls.flatMap((wall) =>
  (BY_WALL.get(wall.id) ?? []).flatMap((climb, i) => {
    const at = pinSpot(wall, i);
    return at && graded(climb) ? [{ climb, wall, x: at[0], y: at[1] }] : [];
  }),
);

// ----- popularity: how many times each climb was climbed this week -----

/** Some walls draw the crowd (the comp wall near the desk, the newest set), some are quiet. */
const STRUCTURE_PULL: Record<string, number> = {
  'Comp Wall': 1.25,
  Hummingbird: 1.0,
  Arch: 0.9,
  Pearl: 0.7,
  'Wave Wall': 0.45,
  Geo: 0.8,
};
/** The busy grades are the middle ones: V2 to V5 get most of the laps. */
const GRADE_PULL = [0.55, 0.75, 0.95, 1, 1, 0.9, 0.65, 0.5, 0.35, 0.25, 0.18, 0.12, 0.1];

const newest = Math.max(...PAYLOAD.walls.map((w) => w.setStartedAt ?? 0));
const weekOf = (w: GymWall) => (newest - (w.setStartedAt ?? newest)) / (7 * 864e5);

/** Climbs this week per climb: 0 to about 60. */
export const WEEK = new Map<string, number>(
  SPOTS.map(({ climb, wall }) => {
    const age = weekOf(wall);
    // A new set is mobbed for its first two weeks, then settles.
    const fresh = age < 2 ? 1.6 - age * 0.25 : Math.max(0.55, 1.1 - age * 0.06);
    const stretch = 0.55 + 0.9 * hash(`${wall.id}:${Math.floor((climb.spatialIndex ?? 0) / 4)}`);
    const one = 0.6 + 0.8 * hash(climb.id);
    const n = 30 * (STRUCTURE_PULL[STRUCTURE.get(wall.id)!] ?? 0.8) * (GRADE_PULL[climb.gradeNumeric ?? 4] ?? 0.1) * fresh * stretch * one;
    return [climb.id, Math.round(n)];
  }),
);
export const WEEK_MAX = Math.max(...WEEK.values());

// ----- right now: sends in the last hour, a few climbers each working one stretch -----

export type LiveSend = { climbId: string; minutesAgo: number };
/** Four groups on four stretches, as a Tuesday evening looks: people sessioning one area, not spread evenly. */
export const NOW: LiveSend[] = (() => {
  const out: LiveSend[] = [];
  const centres = ['sst-w4509', 'sst-w4497', 'sst-w4503', 'sst-w4488'].filter((id) => WALL.has(id));
  const picked = centres.length >= 3 ? centres : PAYLOAD.walls.slice(0, 4).map((w) => w.id);
  picked.forEach((wallId, g) => {
    const list = (BY_WALL.get(wallId) ?? []).filter(graded);
    if (list.length === 0) return;
    const mid = Math.floor(hash(`now${g}`) * list.length);
    const n = [7, 5, 4, 3][g] ?? 2;
    for (let i = 0; i < n; i++) {
      const c = list[Math.min(list.length - 1, Math.max(0, mid + Math.round((hash(`now${g}:${i}`) - 0.5) * 5)))]!;
      out.push({
        climbId: c.id,
        minutesAgo: Math.round(hash(`m${g}:${i}`) * 55),
      });
    }
  });
  return out;
})();

// ----- mine: the viewer's own logbook at this gym -----

export type Mine = 'tried' | 'sent' | 'flashed';
/** About a quarter of the gym, patchy: the walls this climber likes, at their grades (V3 to V6). */
export const MINE = new Map<string, Mine>(
  SPOTS.flatMap(({ climb, wall }): [string, Mine][] => {
    const likes = hash(`likes:${STRUCTURE.get(wall.id)}`) * 0.6 + (hash(`wall:${wall.id}`) > 0.45 ? 0.4 : 0);
    const g = climb.gradeNumeric ?? 0;
    const fit = g >= 2 && g <= 6 ? 1 : g === 7 ? 0.4 : 0.15;
    const r = hash(`mine:${climb.id}`);
    if (r > likes * fit * 0.75) return [];
    return [[climb.id, r < 0.12 ? 'flashed' : r < 0.36 ? 'tried' : 'sent']];
  }),
);

// ----- territory: who holds each wall -----

export type Holder = { id: string; name: string; you?: boolean };
export const HOLDERS: Holder[] = [
  { id: 'you', name: 'Your crew', you: true },
  { id: 'dani', name: "Dani's crew" },
  { id: 'moss', name: "Moss's crew" },
];
/** Each wall: who holds it and how firmly (their share of its sends this week, 0.35 to 0.9), or nobody. */
export const HELD = new Map<string, { holder: Holder; share: number } | null>(
  PAYLOAD.walls.map((w) => {
    const r = hash(`hold:${w.id}`);
    if (r < 0.14) return [w.id, null];
    const holder = HOLDERS[r < 0.42 ? 0 : r < 0.72 ? 1 : 2]!;
    return [w.id, { holder, share: 0.35 + 0.55 * hash(`share:${w.id}`) }];
  }),
);

// ----- the viewer -----

export const ME = {
  name: 'Mathew',
  initial: 'M',
  sendsThisMonth: 41,
  hardest: 'V6',
  walls: 14,
  weeks: [6, 9, 4, 11, 7, 12, 9, 14],
};

// ----- round 3: what the layers and the crew sheet show -----

/** Walls set in the last week and a bit: what "New this week" lights. */
export const NEW_WALLS = new Set(PAYLOAD.walls.filter((w) => weekOf(w) < 1.2).map((w) => w.id));

/** The viewer's projects: four climbs they have tried and not sent, hardest first. */
export const PROJECTS: string[] = [...MINE]
  .filter(([, m]) => m === 'tried')
  .map(([id]) => CLIMB.get(id)!)
  .filter(Boolean)
  .sort((a, b) => (b.gradeNumeric ?? 0) - (a.gradeNumeric ?? 0))
  .slice(0, 4)
  .map((c) => c.id);

export type CrewSend = { climbId: string; minutesAgo: number; initials: string; name: string };
const CREW_PEOPLE = [
  { initials: 'DK', name: 'Dani' },
  { initials: 'JL', name: 'Jules' },
  { initials: 'AR', name: 'Ari' },
  { initials: 'SM', name: 'Sam' },
];
/** Friends' sends tonight: the live sends, one person per group, newest first, one per climb. */
export const CREW: CrewSend[] = (() => {
  const seen = new Set<string>();
  let g = 0;
  let left = [7, 5, 4, 3][0]!;
  const out: CrewSend[] = [];
  NOW.forEach((n) => {
    if (left === 0) left = [7, 5, 4, 3][++g] ?? 2;
    left--;
    if (seen.has(n.climbId)) return;
    seen.add(n.climbId);
    out.push({ ...n, minutesAgo: n.minutesAgo + 6 * g, ...CREW_PEOPLE[g % 4]! });
  });
  return out.sort((a, b) => a.minutesAgo - b.minutesAgo);
})();
