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
