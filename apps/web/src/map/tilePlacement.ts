import { holdName, type GymClimb } from '@vekt/shared';
import type { Box, Pt } from './model';

/** One row of the climb tile: a hold colour and how many of the wall's climbs on this tier use it. */
export type HoldGroup = { name: string; hex: string; count: number };

/** The wall's climbs grouped by hold colour name, most climbs first, then by name. */
export function holdGroups(climbs: GymClimb[]): HoldGroup[] {
  const byName = new Map<string, HoldGroup>();
  for (const c of climbs) {
    const name = holdName(c.holdColor) || 'Other';
    const g = byName.get(name);
    if (g) g.count++;
    else byName.set(name, { name, hex: c.holdColor, count: 1 });
  }
  return [...byName.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

export const TILE = { pad: 12, head: 30, row: 20, col: 84, gap: 12, foot: 8, line: 16, minW: 200 } as const;

/** The tile's size for a number of groups: up to 3 columns, and a line of text under the title when `line`. */
export function tileSize(groups: number, line = false): [number, number] {
  const cols = Math.max(1, Math.min(3, groups));
  const rows = Math.max(1, Math.ceil(groups / cols));
  return [Math.max(TILE.minW, TILE.pad * 2 + cols * TILE.col - 8), TILE.head + (line ? TILE.line : 0) + rows * TILE.row + TILE.foot];
}

/**
 * Where the tile goes, in screen px: centred over the wall, above it and above the wall's own label when that
 * label sits over the wall; below the wall when there's no room above; null when neither fits inside `free`.
 * `stem` runs from the tile's edge to the wall.
 */
export function placeTile(wall: Box, label: Box | null, size: [number, number], free: Box): { box: Box; stem: [Pt, Pt]; below: boolean } | null {
  const [w, h] = size;
  const cx = (wall[0] + wall[2]) / 2;
  const overLabel = label && label[0] < wall[2] && label[2] > wall[0] && label[1] < wall[1] + 20 ? label[1] : Infinity;
  const top = Math.min(wall[1], overLabel);
  let y = top - TILE.gap - h;
  const below = y < free[1];
  if (below) {
    y = wall[3] + TILE.gap;
    if (y + h > free[3]) return null; // no room above or below: the sheet's list is enough
  }
  const x = Math.min(free[2] - w - 8, Math.max(free[0] + 8, cx - w / 2));
  const sx = Math.min(x + w - 16, Math.max(x + 16, cx));
  const stem: [Pt, Pt] = below ? [[sx, y], [sx, wall[3]]] : [[sx, y + h], [sx, wall[1]]];
  return { box: [x, y, x + w, y + h], stem, below };
}

/**
 * Room to keep above a selected wall for its tile, or 0 when the free area is too short to share. A phone shares
 * the strip above its sheet once the map's controls step aside for the open wall (screens/Map).
 */
export function tileRoom(groups: number, free: Box): number {
  const room = tileSize(groups)[1] + TILE.gap * 2;
  return free[3] - free[1] - room >= 80 ? room : 0;
}
