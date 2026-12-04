import type { LeagueConfig } from './types';
import { localMidnight, partsIn } from './territory';

const HOUR = 3_600_000;

/**
 * The week holding `now`, for Divisions and territory alike: gym-local Thursday 00:00 to the next, so it
 * ends on Wednesday night, before the Thursday strip (owner, 2026-12-02). Weeks before the change ran
 * Monday to Monday and still do, so a stored Monday start reads back as the week it was. One bridge week
 * joins them: Monday 30 November 2026 to Thursday 10 December.
 */
export function weekOf(now: number, timeZone: string): { start: number; endsAt: number } {
  let zone = timeZone;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: zone });
  } catch {
    zone = 'UTC';
  }
  const bridge = { start: localMidnight(2026, 11, 30, zone), endsAt: localMidnight(2026, 12, 10, zone) };
  if (now >= bridge.start && now < bridge.endsAt) return bridge;
  const { y, m, d } = partsIn(now, zone);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  const firstDay = now < bridge.start ? 1 : 4; // Monday before the change, Thursday after
  const back = (dow + 7 - firstDay) % 7;
  return { start: localMidnight(y, m, d - back, zone), endsAt: localMidnight(y, m, d - back + 7, zone) };
}

/** How many of a group of n go up and down at the week's end on this floor. */
export function moves(n: number, floor: number, L: LeagueConfig): { up: number; down: number } {
  const top = floor >= L.floors.length - 1;
  if (n <= L.smallGroup) return { up: top ? 0 : Math.max(0, Math.min(1, n - 1)), down: 0 };
  const up = top ? 0 : Math.max(1, Math.floor(n * (L.upShare[floor] ?? 0)));
  const down = floor === 0 ? 0 : Math.floor(n * L.downShare);
  return { up, down };
}

export type LeagueStanding = { userId: string; veks: number; reachedAt: number };

/** Most veks first; ties go to whoever reached the total first; 0-vek rows last, by id. */
export function rank(rows: LeagueStanding[]): LeagueStanding[] {
  return [...rows].sort((a, b) => {
    if ((a.veks > 0) !== (b.veks > 0)) return a.veks > 0 ? -1 : 1;
    if (a.veks === 0) return a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0;
    return b.veks - a.veks || a.reachedAt - b.reachedAt || (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0);
  });
}

export type GroupResult = { userId: string; rank: number; veks: number; result: 'up' | 'stay' | 'down'; nextFloor: number };

/** Close one group: rank it, send the top up (never with 0 veks) and the bottom down. */
export function closeGroup(rows: LeagueStanding[], floor: number, L: LeagueConfig): GroupResult[] {
  const ranked = rank(rows);
  const n = ranked.length;
  const { up, down } = moves(n, floor, L);
  return ranked.map((r, i) => {
    const result: GroupResult['result'] = i < up && r.veks > 0 ? 'up' : i >= n - down ? 'down' : 'stay';
    const nextFloor = result === 'up' ? floor + 1 : result === 'down' ? floor - 1 : floor;
    return { userId: r.userId, rank: i + 1, veks: r.veks, result, nextFloor };
  });
}

function seeded(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Shuffle with a seed, then deal round-robin into ⌈n / groupSize⌉ groups. */
export function dealGroups(userIds: string[], groupSize: number, seed: string): string[][] {
  const ids = [...userIds].sort();
  const rnd = seeded(seed);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
  }
  const count = Math.max(1, Math.ceil(ids.length / groupSize));
  const groups: string[][] = Array.from({ length: count }, () => []);
  ids.forEach((id, i) => groups[i % count]!.push(id));
  return ids.length ? groups : [];
}

/** The time left in the week, as the board's header says it. */
export function countdown(msLeft: number): string {
  const h = msLeft / HOUR;
  if (h >= 48) return `${Math.floor(h / 24)} days left`;
  if (h >= 24) return '1 day left';
  if (h >= 6) return `${Math.ceil(h)} hours left`;
  return 'Ends tonight';
}
