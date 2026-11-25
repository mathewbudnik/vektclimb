/** Where a rank sits in its league group: the top `up` go up, the bottom `down` drop. */
export function zoneOf(rank: number, n: number, up: number, down: number): 'up' | 'safe' | 'down' {
  if (rank <= up) return 'up';
  if (rank > n - down) return 'down';
  return 'safe';
}
