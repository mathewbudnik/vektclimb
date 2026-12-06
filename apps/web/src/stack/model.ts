import type { LeagueBoard } from '@vekt/shared';
import { markerName } from '../map/areaMarker';
/** Where a rank sits in its league group: the top `up` go up, the bottom `down` drop. */
export function zoneOf(rank: number, n: number, up: number, down: number): 'up' | 'safe' | 'down' {
  if (rank <= up) return 'up';
  if (rank > n - down) return 'down';
  return 'safe';
}

const ORDINAL = { 1: '1st', 2: '2nd', 3: '3rd' } as const;

/** The result screen's podium lines: at most three, then "+N more". */
export function podiumLines(podiums: { place: 1 | 2 | 3; area: string; xp: number }[]): string[] {
  const lines = podiums.slice(0, 3).map((p) => `${ORDINAL[p.place]} at ${markerName(p.area)} +${p.xp}`);
  return podiums.length > 3 ? [...lines, `+${podiums.length - 3} more`] : lines;
}

/**
 * How far the viewer is from the next division this week, in XP: the real distance, not the next name.
 * `xp`: XP still to beat the last climber in the up zone (ties go to whoever got there first, so +1).
 * `in`: holding a promotion spot. `rule`: no number to give (no board, alone, nobody to beat yet).
 */
export type Reach =
  | { kind: 'top' }
  | { kind: 'xp'; next: string; xp: number }
  | { kind: 'in'; next: string; up: number }
  | { kind: 'rule'; next: string; up: number };

export function reachToNext(board: LeagueBoard | undefined, meId: string | null, floor: number, floors: readonly string[]): Reach {
  const next = floors[floor + 1];
  if (!next) return { kind: 'top' };
  if (!board || board.week !== 'this' || board.floor !== floor || board.up <= 0) return { kind: 'rule', next, up: board?.up ?? 0 };
  const { up, rows } = board;
  const mine = rows.find((r) => r.userId === meId);
  if (rows.length === 1 && mine) return { kind: 'rule', next, up };
  const others = rows.filter((r) => r !== mine);
  const mineXp = mine?.veks ?? 0;
  // Fewer climbers than up spots: any XP at all holds one.
  if (others.length < up) return mineXp > 0 ? { kind: 'in', next, up } : { kind: 'xp', next, xp: 1 };
  if (mine && mineXp > 0 && mine.rank <= up) return { kind: 'in', next, up };
  return { kind: 'xp', next, xp: others[up - 1]!.veks - mineXp + 1 };
}

/** The card's line for a reach: "12 XP to Silver". */
export function reachLine(r: Reach): string {
  switch (r.kind) {
    case 'top':
      return 'Top division reached';
    case 'xp':
      return `${r.xp} XP to ${r.next}`;
    case 'in':
      return `In the top ${r.up}: hold it to reach ${r.next}`;
    case 'rule':
      return r.up > 0 ? `Top ${r.up} go up to ${r.next}` : `${r.next} is next`;
  }
}

export type Goal = { lead: string; aside: string | null; bar: number | null };

/** The goal line under the stats: what to do next, the rule beside it, and how full the bar is (null = no bar). */
export function goalLine(r: Reach, up: number, mineXp: number): Goal {
  switch (r.kind) {
    case 'top':
      return { lead: 'Top division', aside: null, bar: null };
    case 'xp':
      return { lead: `${r.xp} XP to ${r.next}`, aside: up > 0 ? `Top ${up} move up` : null, bar: mineXp / (mineXp + r.xp) };
    case 'in':
      return { lead: `In the top ${r.up} · hold it to reach ${r.next}`, aside: null, bar: 1 };
    case 'rule':
      return { lead: r.up > 0 ? `Top ${r.up} move up to ${r.next}` : `${r.next} is next`, aside: null, bar: null };
  }
}

/** 1st, 2nd, 3rd, 4th, 11th, 21st. */
export function ordinal(n: number): string {
  const tail = n % 100;
  if (tail >= 11 && tail <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}
