// Mock league boards for the Divisions e2e tests (shape: LeagueBoardSchema).
import type { LeagueBoard, LeagueRow } from '@vekt/shared';

export const FLOORS = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Spectre', 'Jade', 'Sleepwalker', 'Alphane'];
const NAMES = ['Ana', 'Sam', 'Lee', 'Kai', 'Bo', 'Mat', 'Ivy', 'Rex', 'Noa', 'Eli', 'Zoe', 'Jo'];

/** n rows on a floor; `me` (id 'me', named Mat) sits at rank `meAt`, or nowhere when null. */
export function rows(n: number, meAt: number | null, result: LeagueRow['result'] = null): LeagueRow[] {
  return Array.from({ length: n }, (_, i) => {
    const rank = i + 1;
    const me = rank === meAt;
    return {
      rank,
      userId: me ? 'me' : `p${rank}`,
      displayName: me ? 'Mat' : (NAMES[i % NAMES.length] === 'Mat' ? 'Max' : NAMES[i % NAMES.length]!) + (i >= NAMES.length ? ` ${Math.floor(i / NAMES.length) + 1}` : ''),
      grade: rank % 4 === 0 ? { consistent: null, hardest: 3 } : { consistent: 7 - (rank % 5), hardest: 8 - (rank % 4) },
      sends: Math.max(0, 12 - rank),
      veks: Math.max(0, 300 - rank * 20 - (me ? 5 : 0)),
      result,
    };
  });
}

export function board(o: Partial<LeagueBoard> = {}): LeagueBoard {
  return {
    gym: 'sst',
    week: 'this',
    floor: 2,
    floors: FLOORS,
    up: 4,
    down: 3,
    endsAt: Date.now() + 3 * 24 * 3_600_000 + 3_600_000,
    rows: rows(12, 6),
    me: { floor: 2, maxFloor: 2, rank: 6 },
    lastResult: null,
    ...o,
  };
}
